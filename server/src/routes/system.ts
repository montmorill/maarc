// 注意：本文件中的 /api/*、/sudo/*、/dev/*、/collab/snapshot、/proxy/* 等路由属于上游 AARC 兼容接口，
// 路径、HTTP 方法与响应结构已冻结（清单见 src/compat/upstreamRoutes.ts，由 tests/upstreamCompat.test.ts 校验）。
// 本项目新增接口请使用 /maarc/* 等独立前缀，不要挂到冻结路径下。
import { Elysia } from 'elysia'
import { and, eq, sql } from 'drizzle-orm'
import { authGrants, saves, users } from '../db/schema'
import { getConfig } from '../config'
import { getRequestCtx, type RequestCtx } from '../lib/context'
import { jsonText } from '../lib/http'
import { RqEx } from '../lib/errors'
import { generateToken } from '../lib/jwt'
import { encryptPassword } from '../lib/md5'
import { bodyToPlainObject, getInt, getStr } from '../lib/query'
import { nowText } from '../lib/time'
import { getPublicSiteConfig, type PublicSiteConfig } from '../siteConfig'
import { saveBackupFileService } from '../services/files'
import { collabRoomManager } from '../services/collab'
import { newestSavesCache } from '../services/cache'
import {
  createUser, matchUser, recordLogin, recordRegister,
} from '../services/users'
import {
  UserType, type CollabSnapshotUploadDto, type HttpUserInfo, type LoginResponse,
} from '../types'

function mergeParams(body: any, query: any) {
  const b = bodyToPlainObject(body)
  return { ...(query && typeof query === 'object' ? query : {}), ...(b && typeof b === 'object' && !Array.isArray(b) ? b : {}) }
}

function checkMasterKey(key: string | null | undefined) {
  if (!key || !key.trim()) throw new RqEx('缺少MasterKey')
  const cfgKey = getConfig().MasterKey
  if (!cfgKey || !cfgKey.trim()) {
    // C#: 配置为空时用随机文件名，等价于任何 key 都不匹配
    throw new RqEx('MasterKey错误')
  }
  if (key !== cfgKey) throw new RqEx('MasterKey错误')
}

function userInfoDto(ctx: RequestCtx): HttpUserInfo {
  let name = ''
  let type = UserType.Tourist
  let leftHours = 0
  if (ctx.uid > 0) {
    if (ctx.user) {
      name = ctx.user.Name ?? '??'
      type = ctx.user.Type
    }
    if (ctx.tokenExp > 0) {
      const leftSeconds = ctx.tokenExp - Math.floor(Date.now() / 1000)
      leftHours = Math.trunc(leftSeconds / 3600)
    }
  }
  return {
    id: ctx.uid,
    name,
    leftHours,
    type,
    isAdmin: type >= UserType.Admin,
    isMember: type >= UserType.Member,
    isTourist: type <= UserType.Tourist,
  }
}

export const systemRoutes = new Elysia()
  // ---------------- 站点配置 ----------------
  .get('/maarc/config', (): PublicSiteConfig => getPublicSiteConfig())

  // ---------------- AuthController ----------------
  .post('/api/auth/login', ({ request, body, query }): LoginResponse => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    const username = getStr(p, 'username')
    const password = getStr(p, 'password')
    const expireHrs = getInt(p, 'expireHrs', 0)
    if (username == null || password == null) throw new RqEx('请填写用户名和密码')
    console.log(`[auth] 登录请求：${username}`)
    const u = matchUser(ctx, username, password)
    if (!u) throw new RqEx('用户名或密码错误')
    const token = generateToken(u.Id, expireHrs)
    console.log(`[auth] [${u.Id}]${username}登录成功`)
    recordLogin(ctx.db, u.Id)
    return { token }
  })
  .get('/api/auth/info', ({ request }): HttpUserInfo => {
    const ctx = getRequestCtx(request)
    return userInfoDto(ctx)
  })

  // ---------------- SudoController ----------------
  .post('/sudo/initAdmin', ({ request, body, query }): Response => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    checkMasterKey(getStr(p, 'masterKey'))
    const initialPwd = String(Math.floor(100000 + Math.random() * 899999))
    const res = createUser(ctx, getStr(p, 'userName'), initialPwd, true)
    if (res.success) return jsonText(`创建成功，密码为 ${initialPwd} ，立即登录并更改`)
    return jsonText(res.errmsg ?? '未知错误')
  })
  .post('/sudo/initUsersFromCsv', ({ request, body, query }): Response => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    checkMasterKey(getStr(p, 'masterKey'))
    const csv = getStr(p, 'csv')
    if (!csv || !csv.trim()) return jsonText('csv 内容为空')
    const rows: Array<{ name: string; password: string; type: UserType }> = []
    const lines = csv.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line.trim()) continue
      const cols = line.split(',').map(s => s.trim())
      if (cols.length !== 3) return jsonText(`行格式错误（需要恰好三列）：${line}`)
      const name = cols[0]
      const password = cols[1]
      let type: UserType
      if (/^\d+$/.test(cols[2])) {
        const tv = Number(cols[2])
        if (![0, 1, 8].includes(tv)) return jsonText(`用户类型数值错误：${cols[2]}`)
        type = tv as UserType
      } else {
        const lower = cols[2].toLowerCase()
        const mapping: Record<string, UserType> = { tourist: UserType.Tourist, member: UserType.Member, admin: UserType.Admin }
        if (!(lower in mapping)) return jsonText(`用户类型错误：${cols[2]}`)
        type = mapping[lower]
      }
      if (name.length < 1 || name.length > 16) return jsonText(`用户名长度错误：${name}`)
      if (password.length < 6 || password.length > 20) return jsonText(`密码长度错误：${name}`)
      rows.push({ name, password, type })
    }
    if (rows.length === 0) return jsonText('没有有效数据')
    const seen = new Set<string>()
    const dup = new Set<string>()
    for (const r of rows) {
      if (seen.has(r.name)) dup.add(r.name)
      seen.add(r.name)
    }
    if (dup.size > 0) return jsonText(`csv 内用户名重复：${[...dup].join(', ')}`)
    const existing = ctx.db.select({ name: users.Name }).from(users)
      .where(eq(users.Deleted, false)).all() as Array<{ name: string }>
    const existingNames = existing.filter(x => seen.has(x.name)).map(x => x.name)
    if (existingNames.length > 0) return jsonText(`以下用户名已存在：${existingNames.join(', ')}`)
    ctx.db.transaction((tx: any) => {
      for (const row of rows) {
        const inserted = tx.insert(users).values({
          Name: row.name,
          Password: encryptPassword(row.password),
          Type: row.type,
          LastActive: nowText(),
          Deleted: false,
        }).returning().get() as any
        recordRegister(tx, inserted.Id)
      }
    })
    return jsonText(`成功初始化 ${rows.length} 个用户`)
  })
  .post('/sudo/runBackupCleanup', ({ body, query }): Response => {
    const p = mergeParams(body, query)
    checkMasterKey(getStr(p, 'masterKey'))
    const deleteCount = saveBackupFileService.CleanupForAll()
    return jsonText(`已清理 ${deleteCount} 个文件`)
  })
  .post('/sudo/migrateDb', ({ body, query }): Response => {
    const p = mergeParams(body, query)
    checkMasterKey(getStr(p, 'masterKey'))
    return jsonText('已更新数据库到最新迁移')
  })
  .post('/sudo/removeAllPublicSaveEditAuthGrants', ({ request, body, query }): Response => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    checkMasterKey(getStr(p, 'masterKey'))
    const res: any = ctx.db.delete(authGrants).where(and(
      eq(authGrants.On, 1), // Save
      eq(authGrants.Type, 4), // Edit
      eq(authGrants.Flag, true),
      eq(authGrants.To, 10), // All
    )).run()
    return jsonText(`已删除 ${res?.changes ?? 0} 条“允许所有人编辑”授权`)
  })
  .post('/sudo/unbindEmail', ({ request, body, query }): Response => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    checkMasterKey(getStr(p, 'masterKey'))
    const email = getStr(p, 'email')
    const user = ctx.db.select().from(users)
      .where(and(eq(users.Deleted, false), eq(users.Email, email as any))).get() as any
    if (!user) return jsonText('未找到绑定该邮箱的账号')
    ctx.db.update(users).set({ Email: null, LastActive: nowText() }).where(eq(users.Id, user.Id)).run()
    return jsonText('解绑成功')
  })
  .post('/sudo/getMaxSaveId', ({ request, body, query }): Response => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    checkMasterKey(getStr(p, 'masterKey'))
    const row = ctx.db.select({ maxId: sql<number | null>`max(${saves.Id})` }).from(saves).get() as any
    return jsonText(`当前最大存档 Id：${row?.maxId ?? 0}`)
  })
  .post('/sudo/setUserAsAdmin', ({ request, body, query }): Response => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    checkMasterKey(getStr(p, 'masterKey'))
    const userId = getInt(p, 'userId')
    const user = ctx.db.select().from(users)
      .where(and(eq(users.Deleted, false), eq(users.Id, userId))).get() as any
    if (!user) return jsonText('找不到指定用户')
    const oldType = user.Type as UserType
    ctx.db.update(users).set({ Type: UserType.Admin, LastActive: nowText() }).where(eq(users.Id, userId)).run()
    newestSavesCache.MigrateForUser(userId, oldType, UserType.Admin)
    return jsonText(`已将用户 ${user.Name}（${user.Id}）设置为管理员`)
  })

  // ---------------- DevController ----------------
  .all('/dev/genApiTsClient', (): Response => {
    return jsonText('已迁移到 Eden Treaty，不再需要生成 TS 客户端')
  })
  .all('/dev/currentRequestCount', (): number => currentRequestCount)

  // ---------------- CollabController ----------------
  .post('/collab/snapshot', ({ request, body }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const uid = ctx.requireUserId()
    const b: any = body ?? {}
    const upload: CollabSnapshotUploadDto = {
      saveId: Number(b.saveId ?? b.SaveId ?? 0),
      seq: Number(b.seq ?? b.Seq ?? 0),
      payload: String(b.payload ?? b.Payload ?? ''),
    }
    collabRoomManager.UploadSnapshot(uid, upload)
    return true
  })
  .get('/collab/snapshot', ({ request, query }) => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const uid = ctx.requireUserId()
    const saveId = getInt(query, 'saveId', 0)
    const snap = collabRoomManager.GetSnapshot(saveId, uid)
    if (!snap) throw new RqEx('快照尚未就绪', 404)
    return snap
  })

  // ---------------- ProxyController ----------------
  .get('/proxy/icon/*', ({ request, params, set }) => proxyForward(request, params['*'] ?? '', 'icon', set))
  .get('/proxy/json/*', ({ request, params, set }) => proxyForward(request, params['*'] ?? '', 'json', set))

export let currentRequestCount = 0
export function incrementRequestCount() { currentRequestCount++ }
export function decrementRequestCount() { currentRequestCount = Math.max(0, currentRequestCount - 1) }

async function proxyForward(request: Request, rawUrl: string, type: 'icon' | 'json', set: any) {
  let url = rawUrl
  try { url = decodeURIComponent(url) } catch { /* ignore */ }
  if (!(await isUrlAllowed(url))) {
    set.headers['content-type'] = 'text/plain; charset=utf-8'
    return '不允许代理该url'
  }
  try {
    const headers = new Headers()
    const ct = request.headers.get('content-type')
    if (ct) headers.set('content-type', ct)
    const resp = await fetch(url, { method: request.method === 'HEAD' ? 'HEAD' : 'GET', headers, redirect: 'follow' })
    const contentType = resp.headers.get('content-type') ?? ''
    const mediaType = contentType.split(';')[0].trim().toLowerCase()
    if (type === 'icon') {
      if (!mediaType.startsWith('image/')) {
        set.status = 403
        return ''
      }
    } else {
      if (mediaType !== 'application/json') {
        set.status = 403
        return ''
      }
    }
    const body = await resp.arrayBuffer()
    set.headers['content-type'] = contentType || 'application/octet-stream'
    return new Response(body, { status: resp.status, headers: { 'content-type': contentType || 'application/octet-stream' } })
  } catch {
    set.status = 403
    return ''
  }
}

function isProtocolAllowed(scheme: string) {
  return scheme === 'http:' || scheme === 'https:'
}
function isPortAllowed(port: number) {
  return port === 80 || port === 443
}
function isPrivateIPv4(bytes: number[]) {
  return bytes[0] === 10
    || (bytes[0] === 172 && bytes[1] >= 16 && bytes[1] <= 31)
    || (bytes[0] === 192 && bytes[1] === 168)
}
function isPrivateIp(ip: string): boolean {
  if (ip === '::1' || ip === '127.0.0.1' || ip.startsWith('127.')) return true
  if (ip.startsWith('::ffff:')) return isPrivateIp(ip.slice(7))
  if (ip.includes(':')) {
    const lower = ip.toLowerCase()
    if (lower.startsWith('fe80:') || lower.startsWith('fec0:')) return true
    return false
  }
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(x => !Number.isFinite(x))) return false
  return isPrivateIPv4(parts)
}
async function isUrlAllowed(url: string): Promise<boolean> {
  let u: URL
  try { u = new URL(url) } catch { return false }
  if (!isProtocolAllowed(u.protocol)) return false
  const port = u.port ? Number(u.port) : (u.protocol === 'https:' ? 443 : 80)
  if (!isPortAllowed(port)) return false
  const host = u.hostname.replace(/^\[|\]$/g, '')
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) return !isPrivateIp(host)
  try {
    const { lookup } = await import('node:dns/promises')
    const addrs = await lookup(host, { all: true })
    if (addrs.length === 0) return false
    return !addrs.some(a => isPrivateIp(a.address))
  } catch {
    return false
  }
}
