/**
 * 轻量 WebSocket RPC 客户端，API 形状对齐原 @microsoft/signalr 的 HubConnectionBuilder/HubConnection，
 * 用于替代 SignalR 连接后端 /chat 与 /collab（服务端见 maarc-server/src/ws）。
 *
 * 协议（JSON 文本帧）：
 * - 客户端 → 服务端：{ type: 'invoke', id, method, args: [] }
 * - 服务端 → 客户端：{ type: 'result', id, value } / { type: 'error', id, message }
 * - 服务端事件推送：{ type: 'event', event, args: [] }
 */

export enum HubConnectionState {
  Disconnected = 'Disconnected',
  Connecting = 'Connecting',
  Connected = 'Connected',
  Disconnecting = 'Disconnecting',
  Reconnecting = 'Reconnecting',
}

export enum LogLevel {
  Trace = 0,
  Debug = 1,
  Information = 2,
  Warning = 3,
  Error = 4,
  Critical = 5,
  None = 6,
}

type EventHandler = (...args: any[]) => void

interface PendingInvoke {
  resolve: (value: any) => void
  reject: (err: Error) => void
  timer?: ReturnType<typeof setTimeout>
}

const RECONNECT_DELAYS = [0, 2000, 10000, 30000]

function buildWsUrl(rawUrl: string, token: string): string {
  const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
  const u = new URL(rawUrl, base)
  if (u.protocol === 'http:') u.protocol = 'ws:'
  else if (u.protocol === 'https:') u.protocol = 'wss:'
  if (token) u.searchParams.set('access_token', token)
  return u.toString()
}

export class HubConnection {
  private url: string
  private accessTokenFactory?: () => string
  private ws: WebSocket | null = null
  private handlers = new Map<string, Set<EventHandler>>()
  private pending = new Map<number, PendingInvoke>()
  private nextId = 1
  private stopped = false
  private started = false
  private reconnectAttempt = 0
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private closeCb?: (error?: Error) => void
  private reconnectingCb?: (error?: Error) => void
  private reconnectedCb?: (connectionId?: string) => void
  state: HubConnectionState = HubConnectionState.Disconnected
  connectionId: string | undefined

  constructor(url: string, options?: { accessTokenFactory?: () => string }) {
    this.url = url
    this.accessTokenFactory = options?.accessTokenFactory
  }

  on(event: string, cb: EventHandler): void {
    let set = this.handlers.get(event)
    if (!set) {
      set = new Set()
      this.handlers.set(event, set)
    }
    set.add(cb)
  }

  off(event: string, cb?: EventHandler): void {
    if (!cb) this.handlers.delete(event)
    else this.handlers.get(event)?.delete(cb)
  }

  onclose(cb: (error?: Error) => void): void { this.closeCb = cb }
  onreconnecting(cb: (error?: Error) => void): void { this.reconnectingCb = cb }
  onreconnected(cb: (connectionId?: string) => void): void { this.reconnectedCb = cb }

  start(): Promise<void> {
    if (this.state === HubConnectionState.Connected) return Promise.resolve()
    this.stopped = false
    this.state = HubConnectionState.Connecting
    return this.openSocket().then(() => {
      this.started = true
      this.state = HubConnectionState.Connected
    }).catch(err => {
      this.state = HubConnectionState.Disconnected
      throw err
    })
  }

  private openSocket(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const token = this.accessTokenFactory?.() ?? ''
      let ws: WebSocket
      try {
        ws = new WebSocket(buildWsUrl(this.url, token))
      } catch (e: any) {
        reject(e instanceof Error ? e : new Error(String(e)))
        return
      }
      this.ws = ws
      let settled = false
      const settleResolve = () => {
        if (settled) return
        settled = true
        resolve()
      }
      const settleReject = (err: Error) => {
        if (settled) return
        settled = true
        reject(err)
      }
      ws.onopen = () => {
        if (this.ws !== ws) {
          try { ws.close() } catch { /* ignore */ }
          return
        }
        this.connectionId = Math.random().toString(36).slice(2, 12)
        settleResolve()
      }
      ws.onmessage = ev => {
        if (this.ws !== ws) return
        this.handleMessage(ev.data)
      }
      ws.onerror = () => {
        // onclose 会随后触发并处理重连；初始连接阶段给出拒绝
        if (!settled) settleReject(new Error('WebSocket 连接失败'))
      }
      ws.onclose = ev => {
        if (this.ws !== ws) return
        this.ws = null
        if (!settled) {
          settleReject(new Error(ev.reason || 'WebSocket 连接已关闭'))
          return
        }
        this.handleSocketClosed(ev.code, ev.reason)
      }
    })
  }

  private handleMessage(raw: any) {
    let msg: any
    try {
      const text = typeof raw === 'string' ? raw : String(raw)
      msg = JSON.parse(text)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    if (msg.type === 'event') {
      const set = this.handlers.get(msg.event)
      if (set) {
        const args = Array.isArray(msg.args) ? msg.args : []
        for (const cb of [...set]) {
          try { cb(...args) } catch (e) { console.error('[wsHub]事件处理异常', msg.event, e) }
        }
      }
      return
    }
    if (msg.type === 'result' || msg.type === 'error') {
      const pending = this.pending.get(msg.id)
      if (!pending) return
      this.pending.delete(msg.id)
      if (pending.timer) clearTimeout(pending.timer)
      if (msg.type === 'result') pending.resolve(msg.value)
      else pending.reject(new Error(msg.message ?? '调用失败'))
    }
  }

  private rejectAllPending(reason: string) {
    for (const [, p] of this.pending) {
      if (p.timer) clearTimeout(p.timer)
      p.reject(new Error(reason))
    }
    this.pending.clear()
  }

  private handleSocketClosed(code: number, reason: string) {
    this.rejectAllPending('连接已断开')
    if (this.stopped) {
      this.state = HubConnectionState.Disconnected
      return
    }
    if (!this.started) {
      this.state = HubConnectionState.Disconnected
      return
    }
    // 自动重连
    this.reconnectAttempt = 0
    this.state = HubConnectionState.Reconnecting
    try { this.reconnectingCb?.(new Error(reason || `连接已关闭(${code})`)) } catch { /* ignore */ }
    this.scheduleReconnect()
  }

  private scheduleReconnect() {
    if (this.stopped) return
    const delay = RECONNECT_DELAYS[Math.min(this.reconnectAttempt, RECONNECT_DELAYS.length - 1)]
    const attempt = this.reconnectAttempt
    this.reconnectAttempt++
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null
      if (this.stopped) return
      try {
        await this.openSocket()
        if (this.stopped) {
          try { this.ws?.close() } catch { /* ignore */ }
          return
        }
        this.state = HubConnectionState.Connected
        this.reconnectAttempt = 0
        try { this.reconnectedCb?.(this.connectionId) } catch { /* ignore */ }
      } catch {
        if (attempt + 1 >= RECONNECT_DELAYS.length) {
          // 重试耗尽
          this.state = HubConnectionState.Disconnected
          this.started = false
          try { this.closeCb?.(new Error('重连失败')) } catch { /* ignore */ }
        } else {
          this.scheduleReconnect()
        }
      }
    }, delay)
  }

  invoke<T = any>(method: string, ...args: any[]): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.state !== HubConnectionState.Connected) {
      return Promise.reject(new Error('连接尚未建立或已断开'))
    }
    const id = this.nextId++
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          reject(new Error(`调用 ${method} 超时`))
        }
      }, 30000)
      this.pending.set(id, { resolve, reject, timer })
      try {
        this.ws!.send(JSON.stringify({ type: 'invoke', id, method, args }))
      } catch (e: any) {
        this.pending.delete(id)
        clearTimeout(timer)
        reject(e instanceof Error ? e : new Error(String(e)))
      }
    })
  }

  stop(): Promise<void> {
    this.stopped = true
    this.started = false
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.rejectAllPending('连接已停止')
    const ws = this.ws
    this.ws = null
    this.state = HubConnectionState.Disconnected
    if (ws) {
      try { ws.close() } catch { /* ignore */ }
    }
    return Promise.resolve()
  }
}

export class HubConnectionBuilder {
  private url = ''
  private options: { accessTokenFactory?: () => string } = {}

  withUrl(url: string, options?: { accessTokenFactory?: () => string }): this {
    this.url = url
    this.options = options ?? {}
    return this
  }
  withAutomaticReconnect(): this {
    return this
  }
  configureLogging(_level: LogLevel): this {
    return this
  }
  build(): HubConnection {
    return new HubConnection(this.url, this.options)
  }
}
