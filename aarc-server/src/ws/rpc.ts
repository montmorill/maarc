import { and, eq } from 'drizzle-orm'
import { getDb } from '../db/client'
import { users } from '../db/schema'

export type WsLike = {
  id: string
  send: (data: string) => any
  close: (code?: number, reason?: string) => any
  data?: any
}

export function parseTokenFromWsData(data: any): string | null {
  try {
    const request: Request | undefined = data?.request
    if (request) {
      const url = new URL(request.url)
      const q = url.searchParams.get('access_token')
      if (q) return q
      const auth = request.headers.get('authorization')
      if (auth) {
        const m = auth.match(/^Bearer\s+(.+)$/i)
        if (m) return m[1]
      }
    }
  } catch { /* ignore */ }
  try {
    const url = new URL(String(data?.url ?? data?.query?.url ?? ''))
    return url.searchParams.get('access_token')
  } catch { /* ignore */ }
  const qToken = data?.query?.access_token
  if (qToken) return String(qToken)
  return null
}

export function sendRpcResult(ws: WsLike, id: string | number, value: any) {
  try {
    ws.send(JSON.stringify({ type: 'result', id, value: value === undefined ? null : value }))
  } catch { /* ignore */ }
}

export function sendRpcError(ws: WsLike, id: string | number, message: string) {
  try {
    ws.send(JSON.stringify({ type: 'error', id, message }))
  } catch { /* ignore */ }
}

export function sendEvent(ws: WsLike, event: string, args: any[]) {
  try {
    ws.send(JSON.stringify({ type: 'event', event, args }))
  } catch { /* ignore */ }
}

export function userRowById(uid: number) {
  if (uid <= 0) return null
  const db = getDb().db
  return (db.select().from(users).where(and(eq(users.Id, uid), eq(users.Deleted, false))).get() ?? null) as any
}

export function handleRpcMessage(
  ws: WsLike,
  raw: any,
  handlers: Record<string, (...args: any[]) => any>,
) {
  let msg: any
  try {
    if (raw && typeof raw === 'object' && !(raw instanceof Uint8Array) && !(raw instanceof ArrayBuffer)) {
      msg = raw
    } else {
      const text = typeof raw === 'string'
        ? raw
        : raw instanceof ArrayBuffer
          ? new TextDecoder().decode(new Uint8Array(raw))
          : raw instanceof Uint8Array
            ? new TextDecoder().decode(raw)
            : String(raw)
      msg = JSON.parse(text)
    }
  } catch {
    return
  }
  if (!msg || msg.type !== 'invoke' || typeof msg.method !== 'string') return
  const handler = handlers[msg.method]
  if (!handler) {
    sendRpcError(ws, msg.id, `Unknown method: ${msg.method}`)
    return
  }
  try {
    const args = Array.isArray(msg.args) ? msg.args : []
    const result = handler(...args)
    Promise.resolve(result).then(
      value => sendRpcResult(ws, msg.id, value),
      err => sendRpcError(ws, msg.id, err instanceof Error ? err.message : String(err)),
    )
  } catch (err: any) {
    sendRpcError(ws, msg.id, err instanceof Error ? err.message : String(err))
  }
}
