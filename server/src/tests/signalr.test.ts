import { describe, expect, it } from 'bun:test'
import {
  closeHubConnection, handleNegotiate, handleRpcMessage, sendEvent, type WsLike,
} from '../ws/rpc'
import { generateToken } from '../lib/jwt'

function createFakeWs(): WsLike & { sent: string[]; closed: boolean } {
  const fake = {
    id: 'test-conn',
    sent: [] as string[],
    closed: false,
    data: {},
    send(data: string) { fake.sent.push(data) },
    close() { fake.closed = true },
  }
  return fake
}

const RS = '\x1e'

describe('SignalR JSON Hub 协议', () => {
  it('完成握手后应答 invocation completion', async () => {
    const ws = createFakeWs()
    const handlers = { Echo: (x: number) => x + 1 }
    handleRpcMessage(ws, JSON.stringify({ protocol: 'json', version: 1 }) + RS, handlers)
    expect(ws.sent[0]).toBe('{}' + RS)

    handleRpcMessage(ws, JSON.stringify({
      type: 1, invocationId: '1', target: 'Echo', arguments: [41],
    }) + RS, handlers)
    await Promise.resolve()
    expect(ws.sent[1]).toBe(JSON.stringify({ type: 3, invocationId: '1', result: 42 }) + RS)
    closeHubConnection(ws)
  })

  it('支持分片到达的帧与大小写不敏感的方法名', () => {
    const ws = createFakeWs()
    const handlers = { JoinRoom: (room: string) => `joined:${room}` }
    const handshake = JSON.stringify({ protocol: 'json', version: 1 }) + RS
    handleRpcMessage(ws, handshake.slice(0, 5), handlers)
    handleRpcMessage(ws, handshake.slice(5), handlers)
    expect(ws.sent[0]).toBe('{}' + RS)

    const inv = JSON.stringify({
      type: 1, invocationId: '2', target: 'joinroom', arguments: ['123'],
    }) + RS
    handleRpcMessage(ws, inv.slice(0, 10), handlers)
    handleRpcMessage(ws, inv.slice(10), handlers)
    return Promise.resolve().then(() => {
      expect(ws.sent[1]).toBe(JSON.stringify({ type: 3, invocationId: '2', result: 'joined:123' }) + RS)
      closeHubConnection(ws)
    })
  })

  it('调用异常或未知方法时返回 completion error', async () => {
    const ws = createFakeWs()
    const handlers = {
      Fail: () => { throw new Error('boom') },
    }
    handleRpcMessage(ws, JSON.stringify({ protocol: 'json', version: 1 }) + RS, handlers)
    handleRpcMessage(ws, JSON.stringify({ type: 1, invocationId: '1', target: 'Fail', arguments: [] }) + RS, handlers)
    handleRpcMessage(ws, JSON.stringify({ type: 1, invocationId: '2', target: 'Nope', arguments: [] }) + RS, handlers)
    await Promise.resolve()
    expect(ws.sent[1]).toBe(JSON.stringify({ type: 3, invocationId: '1', error: 'boom' }) + RS)
    expect(ws.sent[2]).toBe(JSON.stringify({ type: 3, invocationId: '2', error: 'Unknown method: Nope' }) + RS)
    closeHubConnection(ws)
  })

  it('服务端事件推送使用 invocation 帧格式', () => {
    const ws = createFakeWs()
    sendEvent(ws, 'ReceiveMessage', [{ messageId: 'm1', content: 'hi' }])
    expect(ws.sent[0]).toBe(JSON.stringify({
      type: 1, target: 'ReceiveMessage', arguments: [{ messageId: 'm1', content: 'hi' }],
    }) + RS)
  })

  it('negotiate 需要有效 JWT 并返回 WebSocket 传输信息', async () => {
    const unauthorized = handleNegotiate(new Request('http://localhost/chat/negotiate?negotiateVersion=1', { method: 'POST' }))
    expect(unauthorized.status).toBe(401)

    const token = generateToken(1, 1)
    const authorized = handleNegotiate(new Request('http://localhost/chat/negotiate?negotiateVersion=1', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    }))
    expect(authorized.status).toBe(200)
    const body = await authorized.json() as any
    expect(body.negotiateVersion).toBe(1)
    expect(typeof body.connectionId).toBe('string')
    expect(typeof body.connectionToken).toBe('string')
    expect(body.availableTransports).toEqual([{ transport: 'WebSocket', transferFormats: ['Text'] }])
  })
})
