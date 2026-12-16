import { and, eq } from 'drizzle-orm'
import { getDb } from '../db/client'
import { users } from '../db/schema'
import { verifyToken } from '../lib/jwt'

export type WsLike = {
  id: string
  send: (data: string) => any
  close: (code?: number, reason?: string) => any
  data?: any
}

/**
 * ASP.NET SignalR JSON Hub 协议（WebSocket 传输）实现。
 *
 * - 协商：POST/GET <hub>/negotiate?negotiateVersion=1
 * - WebSocket 握手帧：{"protocol":"json","version":1}\x1e，服务端回 {}\x1e
 * - 帧分隔符：\x1e（Record Separator）
 * - 客户端→服务端 invocation：{ type: 1, invocationId, target, arguments }
 * - 服务端→客户端 completion：{ type: 3, invocationId, result | error }
 * - 服务端→客户端事件推送：{ type: 1, target, arguments }（无 invocationId）
 * - 服务端 ping：{ type: 6 }（定期发送，避免客户端 30s 服务端超时断开）
 */
const RECORD_SEPARATOR = '\x1e'
const SERVER_PING_INTERVAL_MS = 10_000

interface HubConnState {
  handshakeDone: boolean
  buffer: string
  pingTimer?: ReturnType<typeof setInterval>
  handlers?: Record<string, (...args: any[]) => any>
}

const connStates = new Map<string, HubConnState>()

function getQueryParamFromWsData(data: any, name: string): string | null {
  const request: Request | undefined = data?.request
  if (request) {
    try {
      const url = new URL(request.url)
      const v = url.searchParams.get(name)
      if (v) return v
    } catch { /* ignore */ }
  }
  if (data?.url) {
    try {
      const url = new URL(String(data.url), 'http://localhost')
      const v = url.searchParams.get(name)
      if (v) return v
    } catch { /* ignore */ }
  }
  const q = data?.query?.[name]
  if (q != null) return String(q)
  return null
}

export function parseTokenFromWsData(data: any): string | null {
  const request: Request | undefined = data?.request
  if (request) {
    const auth = request.headers.get('authorization')
    if (auth) {
      const m = auth.match(/^Bearer\s+(.+)$/i)
      if (m) return m[1]
    }
  }
  return getQueryParamFromWsData(data, 'access_token')
}

function getRequestToken(request: Request): string | null {
  const auth = request.headers.get('authorization')
  if (auth) {
    const m = auth.match(/^Bearer\s+(.+)$/i)
    if (m) return m[1]
  }
  try {
    const url = new URL(request.url)
    const q = url.searchParams.get('access_token')
    if (q) return q
  } catch { /* ignore */ }
  return null
}

/** 处理 <hub>/negotiate 请求，返回仅支持 WebSocket 文本传输的协商响应 */
export function handleNegotiate(request: Request): Response {
  const info = verifyToken(getRequestToken(request))
  if (!info) return new Response('Unauthorized', { status: 401 })
  const connectionId = crypto.randomUUID().replace(/-/g, '')
  const connectionToken = crypto.randomUUID().replace(/-/g, '')
  return Response.json({
    negotiateVersion: 1,
    connectionId,
    connectionToken,
    availableTransports: [
      { transport: 'WebSocket', transferFormats: ['Text'] },
    ],
  })
}

function sendRaw(ws: WsLike, payload: any) {
  try {
    ws.send(JSON.stringify(payload) + RECORD_SEPARATOR)
  } catch { /* ignore */ }
}

export function sendEvent(ws: WsLike, event: string, args: any[]) {
  sendRaw(ws, { type: 1, target: event, arguments: args })
}

function sendCompletion(ws: WsLike, invocationId: string, result: any) {
  sendRaw(ws, { type: 3, invocationId, result: result === undefined ? null : result })
}

function sendCompletionError(ws: WsLike, invocationId: string, error: string) {
  sendRaw(ws, { type: 3, invocationId, error })
}

export function userRowById(uid: number) {
  if (uid <= 0) return null
  const db = getDb().db
  return (db.select().from(users).where(and(eq(users.Id, uid), eq(users.Deleted, false))).get() ?? null) as any
}

function decodeRaw(raw: any): string {
  if (typeof raw === 'string') return raw
  if (raw instanceof ArrayBuffer) return new TextDecoder().decode(new Uint8Array(raw))
  if (raw instanceof Uint8Array) return new TextDecoder().decode(raw)
  return String(raw ?? '')
}

function getState(ws: WsLike): HubConnState {
  let st = connStates.get(ws.id)
  if (!st) {
    st = { handshakeDone: false, buffer: '' }
    connStates.set(ws.id, st)
  }
  return st
}

function startPing(ws: WsLike, st: HubConnState) {
  if (st.pingTimer) return
  const timer = setInterval(() => {
    try { ws.send(JSON.stringify({ type: 6 }) + RECORD_SEPARATOR) } catch { /* ignore */ }
  }, SERVER_PING_INTERVAL_MS)
  // 不阻止进程退出
  ;(timer as any).unref?.()
  st.pingTimer = timer
}

/** 连接关闭时清理握手缓冲与心跳定时器 */
export function closeHubConnection(ws: WsLike) {
  const st = connStates.get(ws.id)
  if (!st) return
  if (st.pingTimer) clearInterval(st.pingTimer)
  connStates.delete(ws.id)
}

function resolveHandler(handlers: Record<string, (...args: any[]) => any>, target: string) {
  if (Object.prototype.hasOwnProperty.call(handlers, target)) return handlers[target]
  const lower = target.toLowerCase()
  for (const key of Object.keys(handlers)) {
    if (key.toLowerCase() === lower) return handlers[key]
  }
  return undefined
}

function handleInvocation(ws: WsLike, st: HubConnState, msg: any) {
  const target = typeof msg.target === 'string' ? msg.target : ''
  const invocationId: string | undefined = typeof msg.invocationId === 'string' ? msg.invocationId : undefined
  const args = Array.isArray(msg.arguments) ? msg.arguments : []
  const handlers = st.handlers ?? {}
  const handler = resolveHandler(handlers, target)
  if (!handler) {
    if (invocationId !== undefined) sendCompletionError(ws, invocationId, `Unknown method: ${target}`)
    return
  }
  let result: any
  try {
    result = handler(...args)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (invocationId !== undefined) sendCompletionError(ws, invocationId, message)
    else console.error(`[signalr] ${target} 调用异常`, message)
    return
  }
  Promise.resolve(result).then(
    value => {
      if (invocationId !== undefined) sendCompletion(ws, invocationId, value)
    },
    err => {
      const message = err instanceof Error ? err.message : String(err)
      if (invocationId !== undefined) sendCompletionError(ws, invocationId, message)
      else console.error(`[signalr] ${target} 调用异常`, message)
    },
  )
}

function handleFrame(ws: WsLike, st: HubConnState, frame: string) {
  if (!frame) return
  let msg: any
  try {
    msg = JSON.parse(frame)
  } catch {
    return
  }
  if (!msg || typeof msg !== 'object') return

  if (!st.handshakeDone) {
    if (msg.protocol !== 'json') {
      try { ws.send(JSON.stringify({ error: `Unsupported protocol: ${msg.protocol ?? '(unknown)'}` }) + RECORD_SEPARATOR) } catch { /* ignore */ }
      try { ws.close(1002, 'Unsupported protocol') } catch { /* ignore */ }
      return
    }
    st.handshakeDone = true
    try { ws.send('{}' + RECORD_SEPARATOR) } catch { /* ignore */ }
    startPing(ws, st)
    return
  }

  switch (msg.type) {
    case 1: // Invocation
      handleInvocation(ws, st, msg)
      break
    case 4: // StreamInvocation（不支持流式调用）
      if (typeof msg.invocationId === 'string')
        sendCompletionError(ws, msg.invocationId, 'Streaming invocation is not supported')
      break
    case 5: // CancelInvocation
    case 6: // Ping
    case 2: // StreamItem
      break
    case 7: // Close
      try { ws.close(1000, '') } catch { /* ignore */ }
      break
    default:
      break
  }
}

export function handleRpcMessage(
  ws: WsLike,
  raw: any,
  handlers: Record<string, (...args: any[]) => any>,
) {
  const st = getState(ws)
  st.handlers = handlers
  st.buffer += decodeRaw(raw)
  let idx: number
  while ((idx = st.buffer.indexOf(RECORD_SEPARATOR)) >= 0) {
    const frame = st.buffer.slice(0, idx)
    st.buffer = st.buffer.slice(idx + 1)
    handleFrame(ws, st, frame)
  }
}
