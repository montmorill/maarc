import fs from 'node:fs'
import path from 'node:path'
import { Elysia } from 'elysia'
import { cors } from '@elysiajs/cors'
import { swagger } from '@elysiajs/swagger'
import { getConfig, dataPath, contentRoot } from './config'
import { isHttpError } from './lib/errors'
import { getUserIdFromAuthHeader } from './lib/jwt'
import { safeJoin, serveFile } from './lib/fileResponse'
import { systemRoutes, incrementRequestCount, decrementRequestCount } from './routes/system'
import { userRoutes } from './routes/user'
import { saveRoutes } from './routes/save'
import { fileRoutes } from './routes/files'
import { chatHub } from './ws/chat'
import { collabHub } from './ws/collab'
import { handleNegotiate } from './ws/rpc'

// ---------------- 限流（对应 C# RateLimitMiddleware） ----------------
interface RateBucket {
  times: number[]
}
const rateBuckets = new Map<string, RateBucket>()

function getRateLimit(method: string, pathLower: string): { seconds: number; max: number } | null {
  if (pathLower.startsWith('/proxy/')) return null
  if (pathLower.startsWith('/collab/')) return { seconds: 20, max: 20 }
  if (pathLower === '/api/clientapp/download' || pathLower === '/api/clientapp/latest') return { seconds: 60, max: 60 }
  if (pathLower === '/api/save/add' && method === 'POST') return { seconds: 600, max: 3 }
  if (pathLower === '/api/save/loadinfo' && method === 'POST') return { seconds: 20, max: 10 }
  if (pathLower === '/api/save/loadstatus' && method === 'POST') return { seconds: 5, max: 10 }
  if (pathLower === '/api/user/getpasswordresetquestion') return { seconds: 60, max: 10 }
  if (pathLower === '/api/user/requestpasswordreset' && method === 'POST') return { seconds: 60, max: 3 }
  if (pathLower === '/api/user/confirmpasswordreset' && method === 'POST') return { seconds: 60, max: 10 }
  if (pathLower.startsWith('/api/savefolder/')) return { seconds: 20, max: 40 }
  if (pathLower.startsWith('/api/userfavorite/')) return { seconds: 20, max: 60 }
  if (pathLower === '/dev/currentrequestcount') return { seconds: 120, max: 120 }
  if (pathLower.startsWith('/api/') || pathLower.startsWith('/maarc/') || pathLower.startsWith('/sudo/') || pathLower.startsWith('/dev/')) {
    return { seconds: 20, max: 20 }
  }
  return null
}

function checkRateLimit(request: Request, set: any): boolean {
  const url = new URL(request.url)
  const pathLower = url.pathname.toLowerCase()
  const limit = getRateLimit(request.method.toUpperCase(), pathLower)
  if (!limit) return true
  let subject: string
  const uid = getUserIdFromAuthHeader(request.headers.get('authorization'))
  if (uid > 0) {
    subject = `uid:${uid}`
  } else {
    const xff = request.headers.get('x-forwarded-for')
    let ip = 'unknown'
    if (xff) ip = xff.split(',')[0].trim()
    else {
      ip = (set as any)?.serverIp ?? 'unknown'
    }
    subject = `ip:${ip}`
  }
  const key = `${subject}|${request.method.toUpperCase()} ${pathLower}`
  const now = Date.now()
  let bucket = rateBuckets.get(key)
  if (!bucket) {
    bucket = { times: [] }
    rateBuckets.set(key, bucket)
  }
  const span = limit.seconds * 1000
  while (bucket.times.length > 0 && now - bucket.times[0] > span) bucket.times.shift()
  if (bucket.times.length >= limit.max) {
    set.status = 429
    return false
  }
  bucket.times.push(now)
  // 简单清理，防止 Map 无限增长
  if (rateBuckets.size > 10000) {
    for (const [k, b] of rateBuckets) {
      if (b.times.length === 0 || now - b.times[b.times.length - 1] > 3600_000) rateBuckets.delete(k)
    }
  }
  return true
}

const cfg = getConfig()
const allowedOrigins = (cfg.Cors?.Origins ?? []).map(x => x.replace(/\/$/, ''))

const app = new Elysia()
  .use(swagger({
    path: '/swagger',
    specPath: '/swagger/v1/swagger.json',
    provider: 'swagger-ui',
    exclude: [/^\/dev\//],
    documentation: {
      info: {
        title: 'MAARC',
        description: 'MAARC 后端 API（Bun + Elysia + Drizzle）',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: '输入 JWT token',
          },
        },
      },
      security: [{ bearerAuth: [] }],
    },
  }))
  .use(cors({
    origin: (request: Request) => {
      const origin = request.headers.get('origin')
      if (!origin) return false
      const url = new URL(request.url)
      const pathLower = url.pathname.toLowerCase()
      // 公开配置（本项目新增接口，置于 /maarc 独立前缀，不占用上游冻结的 /api 命名空间）与客户端下载接口允许任意来源（tauri webview 等非站点源需要）
      if (pathLower.startsWith('/api/clientapp/') || pathLower === '/maarc/config') return true
      return allowedOrigins.includes(origin.replace(/\/$/, ''))
    },
    credentials: true,
    methods: '*',
    allowedHeaders: '*',
  }))
  // HTTPS 重定向（可选配置）
  .onRequest(({ request, set }) => {
    const cfgNow = getConfig()
    const url = new URL(request.url)
    if (cfgNow.HttpsRedirection?.Enabled) {
      const proto = request.headers.get('x-forwarded-proto')
      if (url.protocol === 'http:' && proto !== 'https') {
        const port = cfgNow.HttpsRedirection.Port ?? 443
        const hostname = url.hostname
        const target = `https://${hostname}${port === 443 ? '' : ':' + port}${url.pathname}${url.search}`
        const status = cfgNow.HttpsRedirection.Permanent ? 308 : 307
        set.status = status
        set.headers['location'] = target
        return new Response(null, { status, headers: { location: target } })
      }
    }
    const pathLower = url.pathname.toLowerCase()
    if (!pathLower.startsWith('/dev/currentrequestcount')) {
      incrementRequestCount()
    }
    return undefined
  })
  .onAfterResponse(({ request }) => {
    const pathLower = new URL(request.url).pathname.toLowerCase()
    if (!pathLower.startsWith('/dev/currentrequestcount')) {
      decrementRequestCount()
    }
  })
  .onError(({ code, error, set, request }) => {
    if (isHttpError(error)) {
      set.status = error.status
      set.headers['content-type'] = 'text/plain; charset=utf-8'
      return error.message
    }
    if (code === 'NOT_FOUND') {
      set.status = 404
      set.headers['content-type'] = 'text/plain; charset=utf-8'
      return 'Not Found'
    }
    const url = new URL(request.url)
    console.error(`[error] ${request.method} ${url.pathname}`, error)
    set.status = 500
    set.headers['content-type'] = 'text/plain; charset=utf-8'
    if (process.env.NODE_ENV !== 'production') {
      return error instanceof Error ? error.message : String(error)
    }
    return ''
  })
  .onBeforeHandle(({ request, set }) => {
    if (request.method === 'OPTIONS') return undefined
    if (!checkRateLimit(request, set)) {
      return ''
    }
    return undefined
  })
  .use(systemRoutes)
  .use(userRoutes)
  .use(saveRoutes)
  .use(fileRoutes)
  // WebSocket hubs（ASP.NET SignalR JSON Hub 协议兼容，见 src/ws/rpc.ts）
  .post('/chat/negotiate', ({ request }) => handleNegotiate(request))
  .get('/chat/negotiate', ({ request }) => handleNegotiate(request))
  .post('/collab/negotiate', ({ request }) => handleNegotiate(request))
  .get('/collab/negotiate', ({ request }) => handleNegotiate(request))
  .ws('/chat', {
    open(ws) { chatHub.open(ws as any) },
    message(ws, message) { chatHub.message(ws as any, message) },
    close(ws) { chatHub.close(ws as any) },
  })
  .ws('/collab', {
    open(ws) { collabHub.open(ws as any) },
    message(ws, message) { collabHub.message(ws as any, message) },
    close(ws) { collabHub.close(ws as any) },
  })
  // 静态文件：缩略图
  .get('/mini/*', ({ request, params }) => {
    const rel = params['*'] ?? ''
    const base = dataPath('data', 'Miniatures')
    const target = safeJoin(base, rel)
    if (!target) return new Response('Not Found', { status: 404 })
    return serveFile(request, target)
  })
  // 静态文件：存档 SVG
  .get('/save-svg/*', ({ request, params }) => {
    const rel = params['*'] ?? ''
    const base = dataPath('data', 'Svgs')
    const target = safeJoin(base, rel)
    if (!target) return new Response('Not Found', { status: 404 })
    const resp = serveFile(request, target, {
      contentType: rel.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : undefined,
      cacheControl: 'no-cache, no-store, must-revalidate',
    })
    resp.headers.set('pragma', 'no-cache')
    resp.headers.set('expires', '0')
    return resp
  })
  // 静态文件：用户资源
  .get('/userfile/*', ({ request, params }) => {
    const rel = params['*'] ?? ''
    const base = dataPath('data', 'UserFiles')
    const target = safeJoin(base, rel)
    if (!target) return new Response('Not Found', { status: 404 })
    return serveFile(request, target)
  })
  // 静态文件：前端站点（dist）
  .get('/*', ({ request, params }) => {
    const rel = params['*'] ?? ''
    const base = path.join(contentRoot, 'dist')
    const target = safeJoin(base, rel === '' ? 'index.html' : rel)
    if (!target || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      return new Response('Not Found', { status: 404 })
    }
    return serveFile(request, target)
  })

export type App = typeof app
export type { PublicSiteConfig } from './siteConfig'

if (import.meta.main) {
  const port = Number(process.env.PORT ?? process.env.ASPNETCORE_HTTP_PORTS ?? 5250)
  app.listen({ port, hostname: process.env.HOST ?? '0.0.0.0' })
  console.log(`MAARC(Bun+Elysia)启动成功 http://localhost:${port}`)
}

export { app }
