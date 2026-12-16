import { and, eq } from 'drizzle-orm'
import { getDb } from '../db/client'
import { saves } from '../db/schema'
import { RqEx } from '../lib/errors'
import { verifyToken } from '../lib/jwt'
import { UserType } from '../types'
import {
  closeHubConnection, handleRpcMessage, parseTokenFromWsData, sendEvent, userRowById, type WsLike,
} from './rpc'

interface ChatMessageDto {
  messageId: string
  roomName: string
  userId: number
  userName: string
  content: string
  sentAt: string
  isSystem: boolean
}

const MaxHistoryPerRoom = 50

class ChatHubState {
  connections = new Map<string, WsLike>()
  connectionUser = new Map<string, number>()
  roomMessages = new Map<string, ChatMessageDto[]>()
  connectionRooms = new Map<string, Set<string>>()
  roomConnections = new Map<string, Set<string>>()
  editorJoinedAt = new Map<number, Date>()

  open(ws: WsLike) {
    const token = parseTokenFromWsData(ws.data)
    const info = verifyToken(token)
    if (!info) {
      ws.close(4401, 'Unauthorized')
      return
    }
    this.connections.set(ws.id, ws)
    this.connectionUser.set(ws.id, info.userId)
  }

  message(ws: WsLike, raw: any) {
    if (!this.connections.has(ws.id)) return
    handleRpcMessage(ws, raw, {
      JoinRoom: (roomName: string) => this.joinRoom(ws.id, roomName),
      LeaveRoom: (roomName: string) => this.leaveRoom(ws.id, roomName),
      SendMessage: (roomName: string, message: string) => this.sendMessage(ws.id, roomName, message),
      DisableChat: (roomName: string) => this.disableChat(ws.id, roomName),
      NotifyKickEditingUser: (roomName: string) => this.notifyKickEditingUser(ws.id, roomName),
      GetEditorJoinedAt: (saveId: number) => this.getEditorJoinedAt(ws.id, saveId),
      SyncHistory: (roomName: string) => this.syncHistory(ws.id, roomName),
    })
  }

  close(ws: WsLike) {
    closeHubConnection(ws)
    const connId = ws.id
    this.connections.delete(connId)
    const uid = this.connectionUser.get(connId) ?? 0
    this.connectionUser.delete(connId)
    const rooms = this.connectionRooms.get(connId)
    this.connectionRooms.delete(connId)
    if (!rooms) return
    const user = userRowById(uid)
    for (const roomName of rooms) {
      const set = this.roomConnections.get(roomName)
      set?.delete(connId)
      const leaveMsg: ChatMessageDto = {
        messageId: crypto.randomUUID(),
        roomName,
        userId: user?.Id ?? 0,
        userName: user?.Name ?? '?',
        content: `${user?.Name ?? '?'} 离开了房间`,
        sentAt: new Date().toISOString(),
        isSystem: true,
      }
      this.addMessageToHistory(roomName, leaveMsg)
      this.broadcastToRoom(roomName, 'UserLeft', [leaveMsg])
    }
  }

  private getCurrentUser(uid: number) {
    const user = userRowById(uid)
    if (!user) throw new RqEx('请登录后重试')
    return user
  }

  private addMessageToHistory(roomName: string, message: ChatMessageDto) {
    const arr = this.roomMessages.get(roomName) ?? []
    arr.push(message)
    while (arr.length > MaxHistoryPerRoom) arr.shift()
    this.roomMessages.set(roomName, arr)
  }

  private broadcastToRoom(roomName: string, event: string, args: any[], excludeConnId?: string) {
    const conns = this.roomConnections.get(roomName)
    if (!conns) return
    for (const connId of conns) {
      if (connId === excludeConnId) continue
      const ws = this.connections.get(connId)
      if (ws) sendEvent(ws, event, args)
    }
  }

  joinRoom(connId: string, roomName: string) {
    if (!roomName || !roomName.trim()) throw new RqEx('房间名不能为空')
    const uid = this.connectionUser.get(connId) ?? 0
    const user = this.getCurrentUser(uid)
    let conns = this.roomConnections.get(roomName)
    if (!conns) {
      conns = new Set()
      this.roomConnections.set(roomName, conns)
    }
    conns.add(connId)
    let rooms = this.connectionRooms.get(connId)
    if (!rooms) {
      rooms = new Set()
      this.connectionRooms.set(connId, rooms)
    }
    rooms.add(roomName)
    const saveId = Number.parseInt(roomName, 10)
    if (String(saveId) === roomName || Number.isInteger(saveId) && roomName.trim() === String(saveId)) {
      const db = getDb().db
      const isCurrentEditor = !!db.select({ id: saves.Id }).from(saves)
        .where(and(eq(saves.Id, saveId), eq(saves.Deleted, false), eq(saves.HeartbeatUserId, user.Id))).get()
      if (isCurrentEditor) this.editorJoinedAt.set(saveId, new Date())
    }
    const joinMsg: ChatMessageDto = {
      messageId: crypto.randomUUID(),
      roomName,
      userId: user.Id,
      userName: user.Name,
      content: `${user.Name} 加入了房间`,
      sentAt: new Date().toISOString(),
      isSystem: true,
    }
    this.addMessageToHistory(roomName, joinMsg)
    this.broadcastToRoom(roomName, 'UserJoined', [joinMsg])
    return null
  }

  leaveRoom(connId: string, roomName: string) {
    if (!roomName || !roomName.trim()) throw new RqEx('房间名不能为空')
    const uid = this.connectionUser.get(connId) ?? 0
    const user = this.getCurrentUser(uid)
    const set = this.roomConnections.get(roomName)
    set?.delete(connId)
    this.connectionRooms.get(connId)?.delete(roomName)
    const leaveMsg: ChatMessageDto = {
      messageId: crypto.randomUUID(),
      roomName,
      userId: user.Id,
      userName: user.Name,
      content: `${user.Name} 离开了房间`,
      sentAt: new Date().toISOString(),
      isSystem: true,
    }
    this.addMessageToHistory(roomName, leaveMsg)
    this.broadcastToRoom(roomName, 'UserLeft', [leaveMsg])
    return null
  }

  sendMessage(connId: string, roomName: string, message: string) {
    if (!roomName || !roomName.trim()) throw new RqEx('房间名不能为空')
    if (!message || !message.trim()) throw new RqEx('消息内容不能为空')
    if (message.length > 1000) throw new RqEx('消息内容过长')
    const uid = this.connectionUser.get(connId) ?? 0
    const user = this.getCurrentUser(uid)
    if (user.Type < UserType.Member) throw new RqEx('仅正式用户可发送消息')
    const msgDto: ChatMessageDto = {
      messageId: crypto.randomUUID(),
      roomName,
      userId: user.Id,
      userName: user.Name,
      content: message,
      sentAt: new Date().toISOString(),
      isSystem: false,
    }
    this.addMessageToHistory(roomName, msgDto)
    this.broadcastToRoom(roomName, 'ReceiveMessage', [msgDto])
    return null
  }

  disableChat(connId: string, roomName: string) {
    if (!roomName || !roomName.trim()) throw new RqEx('房间名不能为空')
    const uid = this.connectionUser.get(connId) ?? 0
    this.getCurrentUser(uid)
    this.broadcastToRoom(roomName, 'ChatDisabled', [roomName])
    return null
  }

  notifyKickEditingUser(connId: string, roomName: string) {
    if (!roomName || !roomName.trim()) throw new RqEx('房间名不能为空')
    const uid = this.connectionUser.get(connId) ?? 0
    this.getCurrentUser(uid)
    this.broadcastToRoom(roomName, 'KickEditingUser', [roomName])
    return null
  }

  getEditorJoinedAt(connId: string, saveId: number) {
    this.getCurrentUser(this.connectionUser.get(connId) ?? 0)
    const dt = this.editorJoinedAt.get(Number(saveId))
    return dt ? dt.getTime() : null
  }

  syncHistory(connId: string, roomName: string) {
    if (!roomName || !roomName.trim()) throw new RqEx('房间名不能为空')
    const messages = this.roomMessages.get(roomName)
    const ws = this.connections.get(connId)
    if (!messages || messages.length === 0 || !ws) return null
    sendEvent(ws, 'LoadHistory', [[...messages]])
    return null
  }
}

export const chatHub = new ChatHubState()
