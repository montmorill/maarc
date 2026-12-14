import { CollabException } from '../lib/errors'

export interface CollabOptions {
  MaxOpsPerRoom: number
  OpRetentionMinutes: number
  MaxPatchLength: number
  MaxRoomMembers: number
  MaxIdPrefix: number
  SnapshotTtlSeconds: number
  MaxSnapshotPayloadLength: number
  RateLimitPerSecond: number
  RateLimitBurst: number
  OwnerOfflineGraceSeconds: number
}

export function defaultCollabOptions(): CollabOptions {
  return {
    MaxOpsPerRoom: 500,
    OpRetentionMinutes: 30,
    MaxPatchLength: 256 * 1024,
    MaxRoomMembers: 10,
    MaxIdPrefix: 2047,
    SnapshotTtlSeconds: 60,
    MaxSnapshotPayloadLength: 8 * 1024 * 1024,
    RateLimitPerSecond: 20,
    RateLimitBurst: 40,
    OwnerOfflineGraceSeconds: 30,
  }
}

export interface CollabOpDto {
  opId: string
  saveId: number
  seq: number
  userId: number
  userName: string
  patch: string
  baseSeq: number
  sentAt: string
}

export interface CollabMemberDto {
  userId: number
  userName: string
  joinedAt: string
}

export interface CollabLockDto {
  key: string
  holder: string
}

export interface JoinCollabRoomResult {
  latestSeq: number
  idPrefix: number
  ownerUserId: number
  members: CollabMemberDto[]
  locks: CollabLockDto[]
  ownerOffline: boolean
  ownerReconnected: boolean
  myConnectionCount: number
}

export interface SyncCollabOpsResult {
  ops: CollabOpDto[]
  latestSeq: number
  gap: boolean
}

export interface CollabSnapshotUpload {
  saveId: number
  seq: number
  payload: string
}

export interface CollabSnapshotResult {
  seq: number
  payload: string
  fromUserName: string
}

export interface CollabLeaveResult {
  releasedLocks: CollabLockDto[]
  leftMember: CollabMemberDto | null
  newOwner: CollabMemberDto | null
  roomDestroyed: boolean
  ownerOffline: boolean
  roomClosed: boolean
}

interface CollabRoom {
  latestSeq: number
  ops: CollabOpDto[]
  members: Map<number, CollabMemberDto & { joinedAtMs: number }>
  locks: Map<string, { holder: string; connectionId: string }>
  connectionUsers: Map<string, number>
  memberIdPrefixes: Map<number, number>
  lastActiveAt: number
  ownerOffline: boolean
  ownerOfflineTimer: ReturnType<typeof setTimeout> | null
}

interface CollabSnapshotEntry {
  seq: number
  payload: string
  fromUserName: string
  uploadedAt: number
}

export class CollabRoomManager {
  private rooms = new Map<number, CollabRoom>()
  private connectionRooms = new Map<string, Set<number>>()
  private snapshots = new Map<number, CollabSnapshotEntry>()
  private options: CollabOptions
  graceCloseNotifier?: (saveId: number) => void | Promise<void>

  constructor(options?: Partial<CollabOptions> | null) {
    this.options = { ...defaultCollabOptions(), ...(options ?? {}) }
  }

  get Options() {
    return this.options
  }

  HasRoom(saveId: number): boolean {
    return this.rooms.has(saveId)
  }

  private ownerOf(room: CollabRoom): (CollabMemberDto & { joinedAtMs: number }) | undefined {
    let best: (CollabMemberDto & { joinedAtMs: number }) | undefined
    for (const m of room.members.values()) {
      if (!best || m.joinedAtMs < best.joinedAtMs || (m.joinedAtMs === best.joinedAtMs && m.userId < best.userId)) {
        best = m
      }
    }
    return best
  }

  private memberDto(m: CollabMemberDto & { joinedAtMs?: number }): CollabMemberDto {
    return { userId: m.userId, userName: m.userName, joinedAt: m.joinedAt }
  }

  JoinRoom(
    saveId: number,
    userId: number,
    userName: string,
    connectionId: string,
    saveOwnerUserId: number,
  ): { result: JoinCollabRoomResult; newMember: CollabMemberDto | null } {
    let room = this.rooms.get(saveId)
    if (!room) {
      room = {
        latestSeq: 0,
        ops: [],
        members: new Map(),
        locks: new Map(),
        connectionUsers: new Map(),
        memberIdPrefixes: new Map(),
        lastActiveAt: Date.now(),
        ownerOffline: false,
        ownerOfflineTimer: null,
      }
      this.rooms.set(saveId, room)
    }
    if (room.members.size === 0 && userId !== saveOwnerUserId) {
      this.rooms.delete(saveId)
      throw new CollabException('仅存档所有者可开启协作')
    }
    let newMember: CollabMemberDto | null = null
    let prefix = room.memberIdPrefixes.get(userId)
    if (prefix === undefined) {
      if (room.members.size >= this.options.MaxRoomMembers) throw new CollabException('协作房间人数已满')
      prefix = this.allocFreePrefix(room)
      room.memberIdPrefixes.set(userId, prefix)
    }
    if (!room.members.has(userId)) {
      const now = new Date()
      const m = { userId, userName, joinedAt: now.toISOString(), joinedAtMs: now.getTime() }
      room.members.set(userId, m)
      newMember = this.memberDto(m)
    }
    room.connectionUsers.set(connectionId, userId)
    room.lastActiveAt = Date.now()

    let ownerReconnected = false
    if (room.ownerOffline && this.ownerOf(room)?.userId === userId) {
      room.ownerOffline = false
      if (room.ownerOfflineTimer) clearTimeout(room.ownerOfflineTimer)
      room.ownerOfflineTimer = null
      ownerReconnected = true
      for (const [key, lock] of [...room.locks.entries()]) {
        if (lock.connectionId !== connectionId
          && (room.connectionUsers.get(lock.connectionId) === userId || !room.connectionUsers.has(lock.connectionId))
          && lock.holder === userName) {
          room.locks.set(key, { holder: userName, connectionId })
        }
      }
    }
    const members = [...room.members.values()]
      .sort((a, b) => a.joinedAtMs - b.joinedAtMs || a.userId - b.userId)
      .map(m => this.memberDto(m))
    const result: JoinCollabRoomResult = {
      latestSeq: room.latestSeq,
      idPrefix: prefix,
      ownerUserId: this.ownerOf(room)?.userId ?? 0,
      members,
      locks: [...room.locks.entries()].map(([key, v]) => ({ key, holder: v.holder })),
      ownerOffline: room.ownerOffline,
      ownerReconnected,
      myConnectionCount: [...room.connectionUsers.values()].filter(v => v === userId).length,
    }
    let connRooms = this.connectionRooms.get(connectionId)
    if (!connRooms) {
      connRooms = new Set()
      this.connectionRooms.set(connectionId, connRooms)
    }
    connRooms.add(saveId)
    return { result, newMember }
  }

  CloseRoom(saveId: number, userId: number): boolean {
    const room = this.rooms.get(saveId)
    if (!room) return false
    if (this.ownerOf(room)?.userId !== userId) throw new CollabException('仅房主可关闭房间')
    this.destroyRoom(saveId, room)
    return true
  }

  LeaveRoom(saveId: number, connectionId: string): CollabLeaveResult | null {
    const room = this.rooms.get(saveId)
    if (!room) return null
    const res = this.leaveRoomCore(saveId, room, connectionId, false)
    if (res) {
      const set = this.connectionRooms.get(connectionId)
      set?.delete(saveId)
    }
    return res
  }

  LeaveAllRooms(connectionId: string): Array<[number, CollabLeaveResult]> {
    const res: Array<[number, CollabLeaveResult]> = []
    const roomsOfConn = this.connectionRooms.get(connectionId)
    if (!roomsOfConn) return res
    this.connectionRooms.delete(connectionId)
    for (const saveId of [...roomsOfConn]) {
      const room = this.rooms.get(saveId)
      if (!room) continue
      const r = this.leaveRoomCore(saveId, room, connectionId, true)
      if (r) res.push([saveId, r])
    }
    return res
  }

  private leaveRoomCore(saveId: number, room: CollabRoom, connectionId: string, disconnected: boolean): CollabLeaveResult | null {
    const userId = room.connectionUsers.get(connectionId)
    if (userId === undefined) return null
    room.connectionUsers.delete(connectionId)
    const res: CollabLeaveResult = {
      releasedLocks: [],
      leftMember: null,
      newOwner: null,
      roomDestroyed: false,
      ownerOffline: false,
      roomClosed: false,
    }
    const ownerLeaving = this.ownerOf(room)?.userId === userId
      && ![...room.connectionUsers.values()].includes(userId)
    if (ownerLeaving) {
      if (!disconnected) {
        this.destroyRoom(saveId, room)
        res.roomClosed = true
        return res
      }
      this.startOwnerGrace(saveId, room)
      res.ownerOffline = true
      return res
    }
    for (const [key, lock] of [...room.locks.entries()]) {
      if (lock.connectionId === connectionId) {
        room.locks.delete(key)
        res.releasedLocks.push({ key, holder: lock.holder })
      }
    }
    if ([...room.connectionUsers.values()].includes(userId)) return res
    const ownerBeforeId = this.ownerOf(room)?.userId
    const member = room.members.get(userId)
    if (!member) return res
    room.members.delete(userId)
    room.memberIdPrefixes.delete(userId)
    res.leftMember = this.memberDto(member)
    if (room.members.size === 0) {
      this.destroyRoom(saveId, room)
      res.roomDestroyed = true
    } else if (ownerBeforeId === userId) {
      const newOwner = this.ownerOf(room)
      res.newOwner = newOwner ? this.memberDto(newOwner) : null
    }
    return res
  }

  private destroyRoom(saveId: number, room: CollabRoom) {
    if (room.ownerOfflineTimer) clearTimeout(room.ownerOfflineTimer)
    room.ownerOfflineTimer = null
    room.ownerOffline = false
    if (this.rooms.get(saveId) === room) this.rooms.delete(saveId)
    this.snapshots.delete(saveId)
  }

  private startOwnerGrace(saveId: number, room: CollabRoom) {
    room.ownerOffline = true
    const graceMs = Math.max(0, this.options.OwnerOfflineGraceSeconds) * 1000
    if (room.ownerOfflineTimer) clearTimeout(room.ownerOfflineTimer)
    room.ownerOfflineTimer = setTimeout(() => {
      room.ownerOfflineTimer = null
      this.closeRoomOnGraceTimeout(saveId, room)
    }, graceMs)
  }

  private closeRoomOnGraceTimeout(saveId: number, room: CollabRoom) {
    if (!room.ownerOffline) return
    if (this.rooms.get(saveId) !== room) return
    const remainingConnections = [...room.connectionUsers.keys()]
    this.destroyRoom(saveId, room)
    for (const connId of remainingConnections) {
      this.connectionRooms.get(connId)?.delete(saveId)
    }
    try {
      const p = this.graceCloseNotifier?.(saveId)
      if (p && typeof (p as Promise<void>).catch === 'function') (p as Promise<void>).catch(() => {})
    } catch { /* ignore */ }
  }

  AppendOp(saveId: number, userId: number, userName: string, opId: string, patch: string, baseSeq: number): CollabOpDto {
    const room = this.rooms.get(saveId)
    if (!room) throw new CollabException('协作房间不存在')
    if (!room.members.has(userId)) throw new CollabException('尚未加入协作房间')
    const now = new Date()
    const op: CollabOpDto = {
      opId,
      saveId,
      seq: ++room.latestSeq,
      userId,
      userName,
      patch,
      baseSeq,
      sentAt: now.toISOString(),
    }
    room.ops.push(op)
    room.lastActiveAt = now.getTime()
    this.trimOps(room)
    return op
  }

  SyncOps(saveId: number, afterSeq: number): SyncCollabOpsResult {
    const room = this.rooms.get(saveId)
    if (!room) {
      return { ops: [], latestSeq: 0, gap: afterSeq > 0 }
    }
    const gap = afterSeq < room.latestSeq
      && (room.ops.length === 0 || room.ops[0].seq > afterSeq + 1)
    return {
      ops: room.ops.filter(x => x.seq > afterSeq),
      latestSeq: room.latestSeq,
      gap,
    }
  }

  TryAcquireLock(saveId: number, userId: number, userName: string, connectionId: string, key: string): boolean {
    const room = this.rooms.get(saveId)
    if (!room) throw new CollabException('协作房间不存在')
    if (!room.members.has(userId)) throw new CollabException('尚未加入协作房间')
    const existing = room.locks.get(key)
    if (existing) return existing.connectionId === connectionId
    room.locks.set(key, { holder: userName, connectionId })
    return true
  }

  ReleaseLock(saveId: number, connectionId: string, key: string): boolean {
    const room = this.rooms.get(saveId)
    if (!room) return false
    const existing = room.locks.get(key)
    if (existing && existing.connectionId === connectionId) {
      room.locks.delete(key)
      return true
    }
    return false
  }

  GetOwnerConnectionIds(saveId: number, userId: number): string[] {
    const room = this.rooms.get(saveId)
    if (!room) throw new CollabException('协作房间不存在')
    if (!room.members.has(userId)) throw new CollabException('尚未加入协作房间')
    const owner = this.ownerOf(room)
    if (!owner) return []
    const res: string[] = []
    for (const [connId, uid] of room.connectionUsers) {
      if (uid === owner.userId) res.push(connId)
    }
    return res
  }

  GetSnapshotProviderConnectionIds(saveId: number, userId: number, requesterConnectionId: string): string[] {
    const room = this.rooms.get(saveId)
    if (!room) throw new CollabException('协作房间不存在')
    if (!room.members.has(userId)) throw new CollabException('尚未加入协作房间')
    const owner = this.ownerOf(room)
    if (owner) {
      const ownerConns: string[] = []
      for (const [connId, uid] of room.connectionUsers) {
        if (uid === owner.userId && connId !== requesterConnectionId) ownerConns.push(connId)
      }
      if (ownerConns.length > 0) return ownerConns
    }
    const res: string[] = []
    for (const connId of room.connectionUsers.keys()) {
      if (connId !== requesterConnectionId) res.push(connId)
    }
    return res
  }

  UploadSnapshot(userId: number, upload: CollabSnapshotUpload) {
    if (upload.payload == null || upload.payload.length > this.options.MaxSnapshotPayloadLength) {
      throw new CollabException('快照过大')
    }
    const room = this.rooms.get(upload.saveId)
    if (!room) throw new CollabException('协作房间不存在')
    const member = room.members.get(userId)
    if (!member) throw new CollabException('尚未加入协作房间')
    this.snapshots.set(upload.saveId, {
      seq: upload.seq,
      payload: upload.payload,
      fromUserName: member.userName,
      uploadedAt: Date.now(),
    })
  }

  GetSnapshot(saveId: number, userId: number): CollabSnapshotResult | null {
    const room = this.rooms.get(saveId)
    if (!room) throw new CollabException('协作房间不存在')
    if (!room.members.has(userId)) throw new CollabException('仅房间成员可获取快照')
    const snap = this.snapshots.get(saveId)
    if (!snap) return null
    if (Date.now() - snap.uploadedAt > this.options.SnapshotTtlSeconds * 1000) {
      this.snapshots.delete(saveId)
      return null
    }
    return { seq: snap.seq, payload: snap.payload, fromUserName: snap.fromUserName }
  }

  private allocFreePrefix(room: CollabRoom): number {
    for (let p = 1; p <= this.options.MaxIdPrefix; p++) {
      let used = false
      for (const v of room.memberIdPrefixes.values()) {
        if (v === p) {
          used = true
          break
        }
      }
      if (!used) return p
    }
    throw new CollabException('协作房间 id 前缀已耗尽，请稍后重试')
  }

  private trimOps(room: CollabRoom) {
    while (room.ops.length > this.options.MaxOpsPerRoom) room.ops.shift()
    const oldest = Date.now() - this.options.OpRetentionMinutes * 60 * 1000
    while (room.ops.length > 0 && new Date(room.ops[0].sentAt).getTime() < oldest) room.ops.shift()
  }
}
