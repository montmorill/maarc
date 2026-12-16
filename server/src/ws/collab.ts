import { and, eq } from 'drizzle-orm'
import { getDb } from '../db/client'
import { saves } from '../db/schema'
import { CollabException, RqEx } from '../lib/errors'
import { verifyToken } from '../lib/jwt'
import { checkForExplicit } from '../services/authGrants'
import { collabRoomManager, setCollabRoomManagerNotifier } from '../services/collab'
import { getDrizzle } from '../db/client'
import { createCtx } from '../lib/context'
import { AuthGrantOn, AuthGrantTypeOfSave, UserType } from '../types'
import {
  closeHubConnection, handleRpcMessage, parseTokenFromWsData, sendEvent, userRowById, type WsLike,
} from './rpc'
import type { CollabLeaveResult, CollabOpDto } from '../collab/roomManager'

interface TokenBucket {
  tokens: number
  lastRefill: number
  ratePerSecond: number
  burst: number
}

class CollabHubState {
  connections = new Map<string, WsLike>()
  connectionUser = new Map<string, number>()
  connectionGroups = new Map<string, Set<number>>()
  saveGroups = new Map<number, Set<string>>()
  buckets = new Map<string, TokenBucket>()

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
      JoinRoom: (saveId: number) => this.joinRoom(ws.id, Number(saveId)),
      LeaveRoom: (saveId: number) => this.leaveRoom(ws.id, Number(saveId)),
      CloseRoom: (saveId: number) => this.closeRoom(ws.id, Number(saveId)),
      SubmitOp: (saveId: number, opId: string, patch: string, baseSeq: number) =>
        this.submitOp(ws.id, Number(saveId), opId, patch, Number(baseSeq)),
      SyncOps: (saveId: number, afterSeq: number) => this.syncOps(ws.id, Number(saveId), Number(afterSeq)),
      AcquireLock: (saveId: number, key: string) => this.acquireLock(ws.id, Number(saveId), key),
      ReleaseLock: (saveId: number, key: string) => this.releaseLock(ws.id, Number(saveId), key),
      RequestSnapshot: (saveId: number) => this.requestSnapshot(ws.id, Number(saveId)),
      NotifySaved: (saveId: number) => this.notifySaved(ws.id, Number(saveId)),
    })
  }

  close(ws: WsLike) {
    closeHubConnection(ws)
    const connId = ws.id
    this.connections.delete(connId)
    this.connectionUser.delete(connId)
    this.buckets.delete(connId)
    const groups = this.connectionGroups.get(connId)
    this.connectionGroups.delete(connId)
    if (groups) {
      for (const saveId of groups) this.saveGroups.get(saveId)?.delete(connId)
    }
    const leaves = collabRoomManager.LeaveAllRooms(connId)
    for (const [saveId, res] of leaves) {
      this.broadcastLeave(saveId, res)
    }
  }

  private getCurrentUser(connId: string) {
    const uid = this.connectionUser.get(connId) ?? 0
    const user = userRowById(uid)
    if (!user) throw new RqEx('请登录后重试')
    return user
  }

  private addToGroup(connId: string, saveId: number) {
    let groups = this.connectionGroups.get(connId)
    if (!groups) {
      groups = new Set()
      this.connectionGroups.set(connId, groups)
    }
    groups.add(saveId)
    let conns = this.saveGroups.get(saveId)
    if (!conns) {
      conns = new Set()
      this.saveGroups.set(saveId, conns)
    }
    conns.add(connId)
  }

  private removeFromGroup(connId: string, saveId: number) {
    this.connectionGroups.get(connId)?.delete(saveId)
    this.saveGroups.get(saveId)?.delete(connId)
  }

  private sendToGroup(saveId: number, event: string, args: any[], excludeConnId?: string) {
    const conns = this.saveGroups.get(saveId)
    if (!conns) return
    for (const connId of conns) {
      if (connId === excludeConnId) continue
      const ws = this.connections.get(connId)
      if (ws) sendEvent(ws, event, args)
    }
  }

  private sendToOthersInGroup(saveId: number, connId: string, event: string, args: any[]) {
    this.sendToGroup(saveId, event, args, connId)
  }

  private throttle(connId: string) {
    let bucket = this.buckets.get(connId)
    if (!bucket) {
      bucket = {
        tokens: collabRoomManager.Options.RateLimitBurst,
        lastRefill: Date.now(),
        ratePerSecond: collabRoomManager.Options.RateLimitPerSecond,
        burst: collabRoomManager.Options.RateLimitBurst,
      }
      this.buckets.set(connId, bucket)
    }
    const now = Date.now()
    bucket.tokens = Math.min(bucket.burst, bucket.tokens + ((now - bucket.lastRefill) / 1000) * bucket.ratePerSecond)
    bucket.lastRefill = now
    if (bucket.tokens < 1) throw new RqEx('操作过于频繁，请稍后再试')
    bucket.tokens -= 1
  }

  joinRoom(connId: string, saveId: number) {
    const user = this.getCurrentUser(connId)
    checkForExplicit(
      this.wsCtx(),
      AuthGrantOn.Save, saveId, AuthGrantTypeOfSave.Edit, false,
      user.Id, user.Type >= UserType.Admin, user.Type >= UserType.Member,
    )
    const db = getDb().db
    const ownerRow = db.select({ ownerUserId: saves.OwnerUserId }).from(saves)
      .where(and(eq(saves.Id, saveId), eq(saves.Deleted, false))).get() as any
    const saveOwnerId = ownerRow?.ownerUserId ?? 0
    let result
    let newMember
    try {
      const r = collabRoomManager.JoinRoom(saveId, user.Id, user.Name, connId, saveOwnerId)
      result = r.result
      newMember = r.newMember
    } catch (e: any) {
      if (e instanceof CollabException) throw new RqEx(e.message, 403)
      throw e
    }
    this.addToGroup(connId, saveId)
    if (newMember) this.sendToOthersInGroup(saveId, connId, 'UserJoined', [newMember])
    if (result.ownerReconnected) this.sendToOthersInGroup(saveId, connId, 'OwnerReconnected', [saveId])
    return result
  }

  leaveRoom(connId: string, saveId: number) {
    const res = collabRoomManager.LeaveRoom(saveId, connId)
    this.removeFromGroup(connId, saveId)
    if (res) this.broadcastLeave(saveId, res)
    return null
  }

  closeRoom(connId: string, saveId: number) {
    const user = this.getCurrentUser(connId)
    let closed = false
    try {
      closed = collabRoomManager.CloseRoom(saveId, user.Id)
    } catch (e: any) {
      if (e instanceof CollabException) throw new RqEx(e.message, 403)
      throw e
    }
    if (closed) this.sendToGroup(saveId, 'RoomClosed', [saveId])
    return null
  }

  submitOp(connId: string, saveId: number, opId: string, patch: string, baseSeq: number) {
    const user = this.getCurrentUser(connId)
    if (user.Type < UserType.Member) throw new RqEx('仅正式用户可提交协作操作')
    this.throttle(connId)
    if (!patch) throw new RqEx('patch 不能为空')
    if (patch.length > collabRoomManager.Options.MaxPatchLength) throw new RqEx('patch 过大')
    const op: CollabOpDto = collabRoomManager.AppendOp(saveId, user.Id, user.Name, opId, patch, baseSeq)
    this.sendToOthersInGroup(saveId, connId, 'ReceiveOp', [op])
    return op.seq
  }

  syncOps(connId: string, saveId: number, afterSeq: number) {
    this.getCurrentUser(connId)
    return collabRoomManager.SyncOps(saveId, afterSeq)
  }

  acquireLock(connId: string, saveId: number, key: string) {
    const user = this.getCurrentUser(connId)
    this.throttle(connId)
    if (!key || !key.trim()) throw new RqEx('锁键不能为空')
    const acquired = collabRoomManager.TryAcquireLock(saveId, user.Id, user.Name, connId, key)
    if (acquired) {
      this.sendToOthersInGroup(saveId, connId, 'LockAcquired', [{ key, holder: user.Name }])
    }
    return acquired
  }

  releaseLock(connId: string, saveId: number, key: string) {
    this.getCurrentUser(connId)
    this.throttle(connId)
    if (!key || !key.trim()) return null
    if (collabRoomManager.ReleaseLock(saveId, connId, key)) {
      this.sendToOthersInGroup(saveId, connId, 'LockReleased', [key])
    }
    return null
  }

  requestSnapshot(connId: string, saveId: number) {
    const user = this.getCurrentUser(connId)
    const providerConnections = collabRoomManager.GetSnapshotProviderConnectionIds(saveId, user.Id, connId)
    if (providerConnections.length === 0) throw new RqEx('暂无可提供快照的成员，请稍后重试')
    for (const providerConnId of providerConnections) {
      const ws = this.connections.get(providerConnId)
      if (ws) sendEvent(ws, 'SnapshotRequested', [saveId])
    }
    return null
  }

  notifySaved(connId: string, saveId: number) {
    const user = this.getCurrentUser(connId)
    if (collabRoomManager.GetOwnerConnectionIds(saveId, user.Id).length === 0) {
      throw new RqEx('仅房主可宣布保存')
    }
    this.sendToOthersInGroup(saveId, connId, 'Saved', [user.Name])
    return null
  }

  private broadcastLeave(saveId: number, res: CollabLeaveResult) {
    if (res.roomClosed) {
      this.sendToGroup(saveId, 'RoomClosed', [saveId])
      return
    }
    if (res.ownerOffline) {
      this.sendToGroup(saveId, 'OwnerOffline', [saveId])
      return
    }
    for (const l of res.releasedLocks) this.sendToGroup(saveId, 'LockReleased', [l.key])
    if (res.leftMember) this.sendToGroup(saveId, 'UserLeft', [res.leftMember])
    if (res.newOwner) this.sendToGroup(saveId, 'OwnerChanged', [res.newOwner])
  }

  broadcastRoomClosed(saveId: number) {
    this.sendToGroup(saveId, 'RoomClosed', [saveId])
  }

  private wsCtx() {
    return createCtx(getDrizzle(), null)
  }
}

export const collabHub = new CollabHubState()
setCollabRoomManagerNotifier(saveId => collabHub.broadcastRoomClosed(saveId))
