import { and, asc, eq, inArray } from 'drizzle-orm'
import { authGrants, saves, saveFolders, userFiles } from '../db/schema'
import { RqEx } from '../lib/errors'
import { nowText } from '../lib/time'
import type { RequestCtx } from '../lib/context'
import { AuthGrantOn, type AuthGrantDto } from '../types'

export enum AuthGrantCheckResult {
  Default = 0,
  Reject = 1,
  Allow = 2,
}

export function ensureIsOwnerOf(ctx: RequestCtx, on: AuthGrantOn, onId: number) {
  if (onId === 0) return
  const owner = getOwnerOf(ctx, on, [onId])[0] ?? 0
  const uid = ctx.requireUserId()
  if (owner !== uid) throw new RqEx('非所有者，无权操作')
}

export function getOwnerOf(ctx: RequestCtx, on: AuthGrantOn, onIds: number[]): number[] {
  if (onIds.some(x => x === 0)) throw new Error('onId在此处不能为0')
  let table: any
  switch (on) {
    case AuthGrantOn.Save:
      table = saves
      break
    case AuthGrantOn.SaveFolder:
      table = saveFolders
      break
    case AuthGrantOn.UserFile:
      table = userFiles
      break
    default:
      throw new Error('未知的AuthGrantOn类型')
  }
  const rows = ctx.db.select({ id: table.Id, owner: table.OwnerUserId }).from(table)
    .where(inArray(table.Id, onIds)).all() as Array<{ id: number; owner: number }>
  const map = new Map(rows.map(r => [r.id, r.owner]))
  return onIds.map(id => map.get(id) ?? 0)
}

export function anyAllowEntryFor(ctx: RequestCtx, on: AuthGrantOn, onIds: number[], type: number): boolean[] {
  if (onIds.length === 0) return []
  const owners = getOwnerOf(ctx, on, onIds)
  const all = ctx.db.select().from(authGrants)
    .where(and(eq(authGrants.On, on), eq(authGrants.Type, type), eq(authGrants.Flag, true), eq(authGrants.Deleted, false)))
    .all()
  const relevant = all.filter(x => owners.includes(x.UserId) || onIds.includes(x.OnId))
  return onIds.map((onId, i) => {
    const owner = owners[i]
    return relevant.some(x => x.UserId === owner || x.OnId === onId)
  })
}

export function calculateFor(
  ctx: RequestCtx,
  on: AuthGrantOn,
  onIds: number[],
  type: number,
  uid: number,
  isAdmin: boolean,
  isMember: boolean,
): AuthGrantCheckResult[] {
  if (onIds.length === 0) return []
  const isSaveEditing = on === AuthGrantOn.Save && type === 4 // AuthGrantTypeOfSave.Edit
  if (isAdmin && !isSaveEditing) {
    return onIds.map(() => AuthGrantCheckResult.Allow)
  }
  const owners = getOwnerOf(ctx, on, onIds)
  const allGrants = ctx.db.select().from(authGrants)
    .where(and(eq(authGrants.On, on), eq(authGrants.Type, type), eq(authGrants.Deleted, false)))
    .all()
    .filter(x => owners.includes(x.UserId) || onIds.includes(x.OnId))

  const res: AuthGrantCheckResult[] = []
  for (let i = 0; i < onIds.length; i++) {
    let result = AuthGrantCheckResult.Default
    const owner = owners[i]
    const onId = onIds[i]
    if (owner === uid && uid !== 0) {
      result = AuthGrantCheckResult.Allow
    } else if (owner === uid && uid === 0) {
      // C# 中 owner==uid 即使 uid 为 0 也可能成立（孤儿实体的 owner 0）；按 C# 字面保留
      result = AuthGrantCheckResult.Allow
    } else {
      const grants = orderByCascadingRule(
        allGrants.filter(x => x.UserId === owner || x.OnId === onId),
      )
      for (const ag of grants) {
        const match =
          ag.To === 10 // All
          || (ag.To === 11 && isMember) // AllMembers
          || (ag.To === 1 && uid === ag.ToId) // User
        if (match) result = ag.Flag ? AuthGrantCheckResult.Allow : AuthGrantCheckResult.Reject
      }
    }
    res.push(result)
  }
  return res
}

function orderByCascadingRule(grants: any[]): any[] {
  const onUser: any[] = []
  const onEntity: any[] = []
  for (const ag of grants) {
    if (ag.UserId > 0) onUser.push(ag)
    else onEntity.push(ag)
  }
  onUser.sort((a, b) => a.Priority - b.Priority)
  onEntity.sort((a, b) => a.Priority - b.Priority)
  return [...onUser, ...onEntity]
}

export function calculateForCtx(ctx: RequestCtx, on: AuthGrantOn, onIds: number[], type: number): AuthGrantCheckResult[] {
  let uid = ctx.uid
  let isAdmin = false
  let isMember = false
  if (uid > 0) {
    isAdmin = ctx.isAdmin
    isMember = ctx.isMember
  }
  return calculateFor(ctx, on, onIds, type, uid, isAdmin, isMember)
}

export function calculateForBool(ctx: RequestCtx, on: AuthGrantOn, onIds: number[], type: number, defaultAllow: boolean): boolean[] {
  return calculateForCtx(ctx, on, onIds, type).map(x => {
    if (x === AuthGrantCheckResult.Allow) return true
    if (x === AuthGrantCheckResult.Reject) return false
    return defaultAllow
  })
}

export function checkFor(ctx: RequestCtx, on: AuthGrantOn, onId: number, type: number, defaultAllow: boolean) {
  const res = calculateForCtx(ctx, on, [onId], type)[0] ?? AuthGrantCheckResult.Default
  if (res === AuthGrantCheckResult.Reject || (!defaultAllow && res === AuthGrantCheckResult.Default)) {
    throw new RqEx('拒绝访问')
  }
}

export function checkForExplicit(
  ctx: RequestCtx,
  on: AuthGrantOn,
  onId: number,
  type: number,
  defaultAllow: boolean,
  uid: number,
  isAdmin: boolean,
  isMember: boolean,
) {
  const res = calculateFor(ctx, on, [onId], type, uid, isAdmin, isMember)[0] ?? AuthGrantCheckResult.Default
  if (res === AuthGrantCheckResult.Reject || (!defaultAllow && res === AuthGrantCheckResult.Default)) {
    throw new RqEx('拒绝访问')
  }
}

// -------- AuthGrantRepo --------

function existingFiltered(ctx: RequestCtx, on: AuthGrantOn, onId: number, type: number): any[] {
  const conditions: any[] = [eq(authGrants.On, on), eq(authGrants.Type, type), eq(authGrants.Deleted, false)]
  if (onId > 0) conditions.push(eq(authGrants.OnId, onId))
  else {
    const uid = ctx.requireUserId()
    conditions.push(eq(authGrants.UserId, uid))
  }
  return ctx.db.select().from(authGrants).where(and(...conditions)).orderBy(asc(authGrants.Priority)).all()
}

function authGrantDto(row: any): AuthGrantDto {
  return {
    id: row.Id,
    on: row.On,
    onId: row.OnId,
    to: row.To,
    toId: row.ToId,
    type: row.Type,
    flag: !!row.Flag,
    userId: row.UserId,
    priority: row.Priority,
    lastActive: row.LastActive,
    deleted: !!row.Deleted,
  }
}

export function loadAuthGrants(ctx: RequestCtx, on: AuthGrantOn, onId: number, type: number): AuthGrantDto[] {
  ensureIsOwnerOf(ctx, on, onId)
  return existingFiltered(ctx, on, onId, type).map(authGrantDto)
}

function accessCheck(ctx: RequestCtx, item: any) {
  const uid = ctx.requireUserId()
  const itemUserId = Number(item.userId ?? item.UserId ?? 0)
  const itemOnId = Number(item.onId ?? item.OnId ?? 0)
  if (itemUserId !== 0) {
    if (itemOnId !== 0) throw new RqEx('AuthGrant异常（UserId与OnId不能同时有值）')
    if (itemUserId !== uid) throw new RqEx('非所有者，无权操作')
    return
  }
  if (itemOnId === 0) throw new RqEx('AuthGrant异常（UserId与OnId不能同时无值）')
  const on = Number(item.on ?? item.On)
  ensureIsOwnerOf(ctx, on, itemOnId)
}

export function createAuthGrant(ctx: RequestCtx, item: any): boolean {
  const body = {
    on: Number(item.on ?? item.On ?? 0),
    onId: Number(item.onId ?? item.OnId ?? 0),
    to: Number(item.to ?? item.To ?? 0),
    toId: Number(item.toId ?? item.ToId ?? 0),
    type: Number(item.type ?? item.Type ?? 0),
    flag: Boolean(item.flag ?? item.Flag ?? false),
    userId: Number(item.userId ?? item.UserId ?? 0),
    priority: Number(item.priority ?? item.Priority ?? 0),
    lastActive: nowText(),
    deleted: Boolean(item.deleted ?? item.Deleted ?? false),
  }
  accessCheck(ctx, body)
  const inserted = ctx.db.insert(authGrants).values({
    On: body.on,
    OnId: body.onId,
    To: body.to,
    ToId: body.toId,
    Type: body.type,
    Flag: body.flag,
    UserId: body.userId,
    Priority: body.priority,
    LastActive: body.lastActive,
    Deleted: body.deleted,
  }).returning().get() as any
  const list = existingFiltered(ctx, body.on, body.onId, body.type)
  list.push(inserted)
  // 模拟 C# RearrangePriority：同一实体出现两次时后一次赋值生效
  const priorities = new Map<number, number>()
  let p = 1
  for (const row of list) {
    priorities.set(row.Id, p)
    p++
  }
  for (const [id, priority] of priorities) {
    ctx.db.update(authGrants).set({ Priority: priority }).where(eq(authGrants.Id, id)).run()
  }
  return true
}

export function setAuthGrantPriorities(ctx: RequestCtx, on: AuthGrantOn, onId: number, type: number, ids: number[]): boolean {
  const list = existingFiltered(ctx, on, onId, type)
  const orderMap = new Map<number, number>()
  ids.forEach((id, idx) => orderMap.set(id, idx))
  list.sort((a, b) => {
    const oa = orderMap.has(a.Id) ? orderMap.get(a.Id)! : Number.MAX_SAFE_INTEGER
    const ob = orderMap.has(b.Id) ? orderMap.get(b.Id)! : Number.MAX_SAFE_INTEGER
    return oa - ob
  })
  let p = 1
  for (const row of list) {
    ctx.db.update(authGrants).set({ Priority: p }).where(eq(authGrants.Id, row.Id)).run()
    p++
  }
  return true
}

export function removeAuthGrant(ctx: RequestCtx, item: any): boolean {
  const body = {
    on: Number(item.on ?? item.On ?? 0),
    onId: Number(item.onId ?? item.OnId ?? 0),
    to: Number(item.to ?? item.To ?? 0),
    toId: Number(item.toId ?? item.ToId ?? 0),
    type: Number(item.type ?? item.Type ?? 0),
    flag: Boolean(item.flag ?? item.Flag ?? false),
    userId: Number(item.userId ?? item.UserId ?? 0),
    priority: Number(item.priority ?? item.Priority ?? 0),
    deleted: Boolean(item.deleted ?? item.Deleted ?? false),
  }
  accessCheck(ctx, body)
  const id = Number(item.id ?? item.Id ?? 0)
  ctx.db.delete(authGrants).where(eq(authGrants.Id, id)).run()
  return true
}
