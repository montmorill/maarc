import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { authGrants, saveComments, saveDiffs, saveFolderRelations, saves, userFavorites, users } from '../db/schema'
import { RqEx } from '../lib/errors'
import type { RequestCtx } from '../lib/context'
import { compressSaveData, decompressSaveData } from '../lib/compress'
import { formatTime, MIN_DATE_TEXT, nowText, toDate, unixMillis } from '../lib/time'
import { DiffGenerator, createSaveDiffOptions } from '../diff/diff'
import { saveMiniatureFileService } from './files'
import { newestSavesCache } from './cache'
import { anyAllowEntryFor, calculateForBool } from './authGrants'
import { collabRoomManager } from './collab'
import {
  AuthGrantOn, AuthGrantTypeOfSave, SaveCommentType, UserFavoriteType, UserType,
  type SaveDto, type SaveDiffDto, type SaveListPage,
} from '../types'

interface SaveDtoInternal extends SaveDto {
  _heartbeatAt: string
  _heartbeatUserId: number
}

function heartbeatValid(heartbeatAt: string | null | undefined): boolean {
  const d = toDate(heartbeatAt)
  if (!d) return false
  return Date.now() - d.getTime() < 10 * 60 * 1000
}

function rowToDto(row: any): SaveDtoInternal {
  const lastActive = formatTime(row.LastActive)
  return {
    id: row.Id,
    name: row.Name,
    miniUrl: null,
    version: row.Version ?? null,
    ownerUserId: row.OwnerUserId,
    ownerName: null,
    intro: row.Intro ?? null,
    staCount: row.StaCount ?? 0,
    lineCount: row.LineCount ?? 0,
    priority: row.Priority ?? 0,
    lastActive,
    lastActiveUnix: unixMillis(row.LastActive),
    allowRequesterView: false,
    allowRequesterEdit: false,
    allowRequesterFork: false,
    allowOthersEdit: false,
    editingByUserId: 0,
    editingByUserName: null,
    collabEnabled: false,
    commentCount: 0,
    latestWarnContent: null,
    latestWarnCreated: null,
    latestWarnBy: null,
    latestRuleCommentId: 0,
    latestRuleContent: null,
    latestRuleCreated: null,
    isFavorited: false,
    favoriteId: 0,
    _heartbeatAt: row.HeartbeatAt,
    _heartbeatUserId: row.HeartbeatUserId ?? 0,
  }
}

function enrichRuntimeStatus(list: SaveDtoInternal[]) {
  for (const d of list) {
    if (heartbeatValid(d._heartbeatAt)) d.editingByUserId = d._heartbeatUserId
    d.collabEnabled = collabRoomManager.HasRoom(d.id)
  }
}

function stripInternal(dto: SaveDtoInternal): SaveDto {
  const { _heartbeatAt, _heartbeatUserId, ...rest } = dto
  return rest
}

// ---------------- Viewable query ----------------

function viewableSaveConditions(ctx: RequestCtx): any[] {
  const conditions: any[] = [eq(saves.Deleted, false)]
  if (ctx.isAdmin) return conditions
  // 非管理员：所有者存在于 Users 且未删除，且（所有者非游客 或 请求者自己）
  conditions.push(eq(users.Deleted, false))
  const ownerCond = ctx.uid > 0
    ? sql`(${users.Type} > 0 OR ${saves.OwnerUserId} = ${ctx.uid})`
    : sql`${users.Type} > 0`
  conditions.push(ownerCond)
  return conditions
}

function queryViewableRows(ctx: RequestCtx, extra?: (q: any) => any): any[] {
  let q = ctx.db.select({ save: saves }).from(saves)
    .innerJoin(users, eq(saves.OwnerUserId, users.Id))
    .where(and(...viewableSaveConditions(ctx)))
  if (extra) q = extra(q)
  const rows = q.all() as Array<{ save: any }>
  return rows.map(r => r.save)
}

function isSaveViewable(ctx: RequestCtx, saveRow: any): boolean {
  if (!saveRow || saveRow.Deleted) return false
  if (ctx.isAdmin) return true
  const owner = ctx.db.select().from(users).where(eq(users.Id, saveRow.OwnerUserId)).get() as any
  if (owner && !owner.Deleted && owner.Type > UserType.Tourist) return true
  if (ctx.uid > 0 && saveRow.OwnerUserId === ctx.uid) return true
  return false
}

function getOwnerTypedSaves(ctx: RequestCtx, isTourist: boolean): any[] {
  const rows = ctx.db.select({ save: saves }).from(saves)
    .innerJoin(users, eq(saves.OwnerUserId, users.Id))
    .where(and(
      eq(saves.Deleted, false),
      eq(users.Deleted, false),
      isTourist ? eq(users.Type, UserType.Tourist) : sql`${users.Type} > 0`,
    ))
    .all() as Array<{ save: any }>
  return rows.map(r => r.save)
}

// ---------------- Newest saves ----------------

export function getNewestSavesFromDb(ctx: RequestCtx, forAuditor: boolean): SaveDtoInternal[] {
  let rows = getOwnerTypedSaves(ctx, forAuditor)
  rows = rows
    .sort((a, b) => (toDate(b.LastActive)?.getTime() ?? 0) - (toDate(a.LastActive)?.getTime() ?? 0))
    .slice(0, newestSavesCache.Capacity)
  const res = rows.map(rowToDto)
  enrichRuntimeStatus(res)
  return res
}

export function getNewestSaves(ctx: RequestCtx, forAuditor: boolean, cachedIds?: number[] | null): SaveDtoInternal[] {
  const queryByCachedIds = (ids: number[]) => {
    if (ids.length === 0) return []
    const rows = ctx.db.select().from(saves)
      .where(and(eq(saves.Deleted, false), inArray(saves.Id, ids))).all() as any[]
    const map = new Map(rows.map(r => [r.Id, r]))
    const res: SaveDtoInternal[] = []
    for (const id of ids) {
      const row = map.get(id)
      if (row) res.push(rowToDto(row))
    }
    return res
  }
  let res: SaveDtoInternal[]
  if (cachedIds && cachedIds.length > 0) {
    res = queryByCachedIds(cachedIds)
  } else {
    const refreshed = newestSavesCache.GetNewestSaveIds(forAuditor)
    if (refreshed && refreshed.length > 0) {
      res = queryByCachedIds(refreshed)
    } else {
      res = getNewestSavesFromDb(ctx, forAuditor)
      newestSavesCache.Initialize(forAuditor, res.map(x => x.id))
    }
  }
  enrichRuntimeStatus(res)
  return res
}

// ---------------- My saves / search ----------------

export function getMySaves(ctx: RequestCtx, uidParam: number, skip: number, take: number): SaveListPage {
  let uid = uidParam
  let isSelf = false
  if (uid === 0) {
    uid = ctx.uid
    isSelf = true
  }
  if (uid === 0) throw new RqEx(null, 401)
  if (!ctx.isAdmin && !isSelf) {
    const owner = ctx.db.select({ type: users.Type }).from(users).where(eq(users.Id, uid)).get() as any
    if ((owner?.type ?? 0) === UserType.Tourist) throw new RqEx('无权查看')
  }
  const rows = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.OwnerUserId, uid)))
    .orderBy(desc(saves.LastActive))
    .all() as any[]
  const sliced = rows.slice(Math.max(0, skip), Math.max(0, skip) + take + 1)
  const res = sliced.map(rowToDto)
  const hasMore = res.length > take
  if (hasMore) res.pop()
  enrichRuntimeStatus(res)
  return { saves: res.map(stripInternal), hasMore }
}

export function getMyDeletedSaves(ctx: RequestCtx): SaveDtoInternal[] {
  const uid = ctx.requireUserId()
  const rows = ctx.db.select().from(saves)
    .where(and(eq(saves.OwnerUserId, uid), eq(saves.Deleted, true)))
    .orderBy(desc(saves.LastActive)).all() as any[]
  const res = rows.map(rowToDto)
  enrichRuntimeStatus(res)
  return res
}

export function getSavesByIds(ctx: RequestCtx, ids: number[]): SaveDtoInternal[] {
  if (ids.length === 0) return []
  const rows = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), inArray(saves.Id, ids))).all() as any[]
  const map = new Map(rows.map(r => [r.Id, r]))
  const res: SaveDtoInternal[] = []
  for (const id of ids) {
    const row = map.get(id)
    if (row) res.push(rowToDto(row))
  }
  enrichRuntimeStatus(res)
  return res
}

export function searchSaves(ctx: RequestCtx, search: string, orderBy: string, pageIdx: number): SaveDtoInternal[] {
  if (!search || !search.trim()) return []
  const idMatch = search.match(/^id\s*[:：]\s*(\d+)$/i)
  let rows: any[]
  if (idMatch) {
    const id = Number(idMatch[1])
    rows = ctx.db.select().from(saves)
      .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).all() as any[]
  } else {
    const extra: any[] = []
    if (search !== '所有作品') {
      extra.push(sql`lower(${saves.Name}) LIKE ${'%' + search.toLowerCase() + '%'}`)
    }
    rows = queryViewableRows(ctx, (q: any) => q.where(and(...viewableSaveConditions(ctx), ...extra)))
  }
  if (orderBy === 'sta') {
    rows.sort((a, b) => (b.StaCount - a.StaCount) || ((toDate(b.LastActive)?.getTime() ?? 0) - (toDate(a.LastActive)?.getTime() ?? 0)))
  } else if (orderBy === 'line') {
    rows.sort((a, b) => (b.LineCount - a.LineCount) || ((toDate(b.LastActive)?.getTime() ?? 0) - (toDate(a.LastActive)?.getTime() ?? 0)))
  } else {
    rows.sort((a, b) => (toDate(b.LastActive)?.getTime() ?? 0) - (toDate(a.LastActive)?.getTime() ?? 0))
  }
  const pageSize = 50
  const start = Math.max(0, pageIdx) * pageSize
  const res = rows.slice(start, start + pageSize).map(rowToDto)
  enrichRuntimeStatus(res)
  return res
}

// ---------------- CRUD ----------------

function validateSaveDto(dto: any) {
  if (!dto.name || !String(dto.name).trim()) throw new RqEx('名称不能为空')
  const name = String(dto.name)
  if (name.length <= 1 || name.length > 64) throw new RqEx('名称长度必须在2-64字符')
  if (dto.version != null && String(dto.version).length > 32) throw new RqEx('版本长度必须小于32字符')
  if (dto.intro != null && String(dto.intro).length > 256) throw new RqEx('简介长度必须小于256字符')
}

export function createSave(ctx: RequestCtx, dto: any): number {
  validateSaveDto(dto)
  const uid = ctx.requireUserId()
  const rows = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.OwnerUserId, uid))).all() as any[]
  const emptyCount = rows.filter(x =>
    (!x.Data || x.Data.length === 0) && (!x.DataCompressed || x.DataCompressed.length === 0)
  ).length
  if (emptyCount >= 5) throw new RqEx('空存档不得超过5个')
  const now = nowText()
  const inserted = ctx.db.insert(saves).values({
    Name: String(dto.name),
    Version: dto.version ?? null,
    OwnerUserId: uid,
    CcLicense: 0,
    Intro: dto.intro ?? null,
    Data: null,
    DataCompressed: null,
    StaCount: Number(dto.staCount ?? 0),
    LineCount: Number(dto.lineCount ?? 0),
    Priority: 0,
    HeartbeatAt: MIN_DATE_TEXT,
    HeartbeatUserId: 0,
    ForkedFromId: 0,
    LastActive: now,
    Deleted: false,
  } as any).returning().get() as any
  return inserted.Id
}

export function forkSave(ctx: RequestCtx, id: number): number {
  const data = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).get() as any
  if (!data) throw new RqEx('找不到指定存档')
  const uid = ctx.requireUserId()
  const inserted = ctx.db.insert(saves).values({
    Name: data.Name,
    Version: data.Version,
    OwnerUserId: uid,
    CcLicense: data.CcLicense,
    Intro: data.Intro,
    Data: data.Data,
    DataCompressed: data.DataCompressed,
    StaCount: data.StaCount,
    LineCount: data.LineCount,
    Priority: data.Priority,
    HeartbeatAt: MIN_DATE_TEXT,
    HeartbeatUserId: 0,
    ForkedFromId: id,
    LastActive: nowText(),
    Metadata0: data.Metadata0,
    Metadata1: data.Metadata1,
    Deleted: false,
  } as any).returning().get() as any
  return inserted.Id
}

export function updateSaveInfo(ctx: RequestCtx, dto: any) {
  validateSaveDto(dto)
  const id = Number(dto.id ?? 0)
  const res: any = ctx.db.update(saves).set({
    Name: String(dto.name),
    Version: dto.version ?? null,
    Intro: dto.intro ?? null,
  }).where(and(eq(saves.Deleted, false), eq(saves.Id, id))).run()
  if ((res?.changes ?? 0) === 0) throw new RqEx('找不到该存档')
}

export function updateSaveData(ctx: RequestCtx, id: number, data: string, staCount: number, lineCount: number, enforce: boolean) {
  if (enforce) heartbeat(ctx, id, 'Initialization', true)
  else heartbeat(ctx, id, 'Renewal')
  const compressed = compressSaveData(data)
  const res: any = ctx.db.update(saves).set({
    LastActive: nowText(),
    Data: null,
    DataCompressed: compressed,
    StaCount: staCount,
    LineCount: lineCount,
  }).where(and(eq(saves.Deleted, false), eq(saves.Id, id))).run()
  if ((res?.changes ?? 0) === 0) throw new RqEx('找不到该存档')
}

export function updateSaveDataAndDiff(ctx: RequestCtx, id: number, data: string, newDataObj: any, staCount: number, lineCount: number) {
  const uid = ctx.requireUserId()
  heartbeat(ctx, id, 'Renewal')
  try {
    ctx.db.transaction((tx: any) => {
      const model = tx.select().from(saves)
        .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).get() as any
      if (!model) throw new RqEx('找不到指定存档')
      const original = safeDecompress(model.DataCompressed) ?? model.Data ?? '{}'
      createDiff(tx, original, newDataObj, id, uid)
      tx.update(saves).set({
        Data: null,
        DataCompressed: compressSaveData(data),
        StaCount: staCount,
        LineCount: lineCount,
        LastActive: nowText(),
      }).where(eq(saves.Id, id)).run()
    })
  } catch {
    throw new RqEx('保存失败')
  }
}

function safeDecompress(compressed: Uint8Array | Buffer | null | undefined): string | null {
  if (!compressed || compressed.length === 0) return null
  try {
    const res = decompressSaveData(compressed)
    return res === '' ? null : res
  } catch {
    return null
  }
}

export function loadSaveInfo(ctx: RequestCtx, id: number): SaveDtoInternal {
  const row = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).get() as any
  if (!row || !isSaveViewable(ctx, row)) throw new RqEx('无法加载存档信息')
  return rowToDto(row)
}

export function loadSaveStatus(ctx: RequestCtx, id: number): SaveDtoInternal {
  const row = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).get() as any
  if (!row || !isSaveViewable(ctx, row)) throw new RqEx('无法加载存档信息')
  const res: SaveDtoInternal = {
    id: row.Id,
    name: null,
    miniUrl: null,
    version: null,
    ownerUserId: 0,
    ownerName: null,
    intro: null,
    staCount: 0,
    lineCount: 0,
    priority: 0,
    lastActive: null,
    lastActiveUnix: 0,
    allowRequesterView: false,
    allowRequesterEdit: false,
    allowRequesterFork: false,
    allowOthersEdit: false,
    editingByUserId: 0,
    editingByUserName: null,
    collabEnabled: false,
    commentCount: 0,
    latestWarnContent: null,
    latestWarnCreated: null,
    latestWarnBy: null,
    latestRuleCommentId: 0,
    latestRuleContent: null,
    latestRuleCreated: null,
    isFavorited: false,
    favoriteId: 0,
    _heartbeatAt: row.HeartbeatAt,
    _heartbeatUserId: row.HeartbeatUserId ?? 0,
  }
  enrichRuntimeStatus([res])
  return res
}

export function loadSaveData(ctx: RequestCtx, id: number, forEdit: boolean): string | null {
  if (forEdit) heartbeat(ctx, id, 'Initialization')
  const row = ctx.db.select({ id: saves.Id, data: saves.Data, dataCompressed: saves.DataCompressed })
    .from(saves).where(and(eq(saves.Deleted, false), eq(saves.Id, id))).get() as any
  if (!row) throw new RqEx('无法加载存档数据')
  const full = ctx.db.select().from(saves).where(eq(saves.Id, id)).get() as any
  if (!full || !isSaveViewable(ctx, full)) throw new RqEx('无法加载存档数据')
  return safeDecompress(row.dataCompressed) ?? row.data ?? null
}

export function removeSave(ctx: RequestCtx, id: number) {
  const save = ctx.db.select().from(saves).where(eq(saves.Id, id)).get() as any
  ctx.db.update(saves).set({ Deleted: true, LastActive: nowText() })
    .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).run()
  if (!save) return
  const owner = ctx.db.select({ type: users.Type }).from(users).where(eq(users.Id, save.OwnerUserId)).get() as any
  newestSavesCache.Remove(id, (owner?.type ?? 0) === UserType.Tourist)
}

export function restoreSave(ctx: RequestCtx, id: number) {
  const uid = ctx.requireUserId()
  const res: any = ctx.db.update(saves).set({ Deleted: false, LastActive: nowText() })
    .where(and(eq(saves.Id, id), eq(saves.OwnerUserId, uid), eq(saves.Deleted, true))).run()
  if ((res?.changes ?? 0) === 0) throw new RqEx('找不到指定存档或无权恢复')
}

export function permanentRemoveSave(ctx: RequestCtx, id: number) {
  const uid = ctx.requireUserId()
  const save = ctx.db.select().from(saves)
    .where(and(eq(saves.Id, id), eq(saves.OwnerUserId, uid), eq(saves.Deleted, true))).get()
  if (!save) throw new RqEx('找不到指定存档或无权删除')
  ctx.db.delete(saveFolderRelations).where(eq(saveFolderRelations.SaveId, id)).run()
  ctx.db.delete(saveDiffs).where(eq(saveDiffs.SaveId, id)).run()
  ctx.db.delete(saveComments).where(eq(saveComments.SaveId, id)).run()
  ctx.db.delete(userFavorites).where(and(eq(userFavorites.Type, UserFavoriteType.Save), eq(userFavorites.ObjectId, id))).run()
  ctx.db.delete(authGrants).where(and(eq(authGrants.On, AuthGrantOn.Save), eq(authGrants.OnId, id))).run()
  ctx.db.delete(saves).where(eq(saves.Id, id)).run()
}

// ---------------- Heartbeat ----------------

export function heartbeat(ctx: RequestCtx, id: number, type: 'Initialization' | 'Renewal', checkOnly = false) {
  const lastBeat = ctx.db.select({ heartbeatAt: saves.HeartbeatAt, heartbeatUserId: saves.HeartbeatUserId })
    .from(saves).where(and(eq(saves.Deleted, false), eq(saves.Id, id))).get() as any
  if (!lastBeat) throw new RqEx('找不到当前存档')
  const uid = ctx.requireUserId()
  if (uid !== lastBeat.heartbeatUserId) {
    if (type === 'Initialization') {
      const at = toDate(lastBeat.heartbeatAt)
      const passed = at ? Date.now() - at.getTime() : Number.MAX_SAFE_INTEGER
      if (passed < 10 * 60 * 1000) {
        const editor = ctx.db.select({ name: users.Name }).from(users).where(eq(users.Id, lastBeat.heartbeatUserId)).get() as any
        const editingUserName = editor?.name ?? '???'
        throw new RqEx(`该画布正在被人编辑：\n${editingUserName}`)
      }
    } else if (type === 'Renewal') {
      throw new RqEx('您离开时，画布已被他人编辑，请重新进入')
    }
  }
  if (checkOnly) return
  ctx.db.update(saves).set({ HeartbeatAt: nowText(), HeartbeatUserId: uid })
    .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).run()
}

export function heartbeatRelease(ctx: RequestCtx, id: number) {
  const lastBeat = ctx.db.select({ heartbeatUserId: saves.HeartbeatUserId }).from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).get() as any
  const lastBeatUser = lastBeat?.heartbeatUserId ?? 0
  const uid = ctx.requireUserId()
  if (uid === lastBeatUser) {
    ctx.db.update(saves).set({ HeartbeatAt: MIN_DATE_TEXT })
      .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).run()
  }
}

export function kickSave(ctx: RequestCtx, id: number) {
  const save = ctx.db.select({ ownerUserId: saves.OwnerUserId, heartbeatUserId: saves.HeartbeatUserId })
    .from(saves).where(and(eq(saves.Deleted, false), eq(saves.Id, id))).get() as any
  if (!save) throw new RqEx('找不到当前存档')
  const uid = ctx.requireUserId()
  if (save.ownerUserId !== uid) throw new RqEx('非本存档所有者')
  if (save.heartbeatUserId === uid) throw new RqEx('你已经是当前编辑者')
  ctx.db.update(saves).set({ HeartbeatAt: nowText(), HeartbeatUserId: uid })
    .where(and(eq(saves.Deleted, false), eq(saves.Id, id))).run()
}

export function notifyCacheUpdated(ctx: RequestCtx, saveId: number) {
  const row = ctx.db.select({ userType: users.Type }).from(saves)
    .innerJoin(users, eq(saves.OwnerUserId, users.Id))
    .where(and(eq(saves.Deleted, false), eq(users.Deleted, false), eq(saves.Id, saveId))).get() as any
  if (row) newestSavesCache.Touch(saveId, row.userType === UserType.Tourist)
}

// ---------------- Diff service ----------------

function createDiff(db: any, oldJson: string | object, newJson: string | object, saveId: number, userId: number) {
  const options = createSaveDiffOptions()
  const diffNode = DiffGenerator.Diff(oldJson as any, newJson as any, options)
  const diffJson = JSON.stringify(diffNode)
  const bytes = compressSaveData(diffJson)
  db.insert(saveDiffs).values({
    SaveId: saveId,
    UserId: userId,
    Data: bytes,
    Length: diffJson.length,
    AddedCount: 0,
    RemovedCount: 0,
    ModifiedCount: 0,
    Time: nowText(),
  }).run()
}

export function getSaveDiffs(ctx: RequestCtx, saveId: number, userId: number, skip: number, take: number): SaveDiffDto[] {
  if (saveId === 0 && userId === 0) throw new RqEx('saveId和UserId不能同时为0')
  take = Math.max(1, Math.min(20, take))
  const conditions: any[] = []
  if (saveId > 0) conditions.push(eq(saveDiffs.SaveId, saveId))
  if (userId > 0) conditions.push(eq(saveDiffs.UserId, userId))
  const q: any = ctx.db.select().from(saveDiffs)
  const baseQ = conditions.length ? q.where(and(...conditions)) : q
  const rows = baseQ.orderBy(desc(saveDiffs.Id)).limit(take).offset(Math.max(0, skip)).all() as any[]
  const userIds = [...new Set(rows.map(r => r.UserId))]
  const nameMap = new Map<number, string>()
  if (userIds.length > 0) {
    const userRows = ctx.db.select({ id: users.Id, name: users.Name }).from(users)
      .where(inArray(users.Id, userIds)).all() as Array<{ id: number; name: string }>
    for (const u of userRows) nameMap.set(u.id, u.name)
  }
  return rows.map(r => ({
    id: r.Id,
    saveId: r.SaveId,
    userId: r.UserId,
    userName: nameMap.get(r.UserId) ?? null,
    lzJsonDataBase64: Buffer.from(r.Data).toString('base64'),
    length: r.Length,
    addedCount: r.AddedCount,
    removedCount: r.RemovedCount,
    modifiedCount: r.ModifiedCount,
    time: formatTime(r.Time),
  }))
}

// ---------------- Enrich ----------------

export function enrichSaveMini(savesList: Array<SaveDto | SaveDtoInternal>) {
  for (const s of savesList) s.miniUrl = saveMiniatureFileService.GetUrl(s.id)
}

export function enrichUserName(ctx: RequestCtx, savesList: Array<SaveDto | SaveDtoInternal>, isForMySaves = false) {
  const userIds = new Set<number>()
  for (const s of savesList) {
    userIds.add(s.ownerUserId)
    userIds.add(s.editingByUserId)
  }
  userIds.delete(0)
  if (isForMySaves) userIds.delete(ctx.user?.Id ?? ctx.uid)
  if (userIds.size === 0) return
  const rows = ctx.db.select({ id: users.Id, name: users.Name }).from(users)
    .where(and(eq(users.Deleted, false), inArray(users.Id, [...userIds]))).all() as Array<{ id: number; name: string }>
  const map = new Map(rows.map(r => [r.id, r.name]))
  for (const s of savesList) {
    s.ownerName = map.get(s.ownerUserId) ?? null
    if (s.editingByUserId > 0) s.editingByUserName = map.get(s.editingByUserId) ?? null
  }
}

export function enrichPrivilege(ctx: RequestCtx, savesList: Array<SaveDto | SaveDtoInternal>, needFork = false) {
  const ids = savesList.map(x => x.id)
  const allowEdit = calculateForBool(ctx, AuthGrantOn.Save, ids, AuthGrantTypeOfSave.Edit, false)
  const allowView = calculateForBool(ctx, AuthGrantOn.Save, ids, AuthGrantTypeOfSave.View, true)
  const allowFork = needFork ? calculateForBool(ctx, AuthGrantOn.Save, ids, AuthGrantTypeOfSave.Fork, false) : []
  const allowOthersEdit = anyAllowEntryFor(ctx, AuthGrantOn.Save, ids, AuthGrantTypeOfSave.Edit)
  for (let i = 0; i < savesList.length; i++) {
    savesList[i].allowRequesterEdit = !!allowEdit[i]
    savesList[i].allowRequesterView = !!allowView[i]
    savesList[i].allowRequesterFork = !!allowFork[i]
    savesList[i].allowOthersEdit = !!allowOthersEdit[i]
  }
}

export function enrichComment(ctx: RequestCtx, savesList: Array<SaveDto | SaveDtoInternal>) {
  const ids = savesList.map(x => x.id)
  if (ids.length === 0) return
  const comments = ctx.db.select().from(saveComments)
    .where(and(eq(saveComments.Deleted, false), eq(saveComments.Deprecated, false), inArray(saveComments.SaveId, ids)))
    .all() as any[]
  const userIds = new Set<number>()
  for (const c of comments) if (c.OwnerUserId) userIds.add(c.OwnerUserId)
  userIds.delete(0)
  const userRows = userIds.size > 0
    ? ctx.db.select({ id: users.Id, name: users.Name }).from(users)
      .where(and(eq(users.Deleted, false), inArray(users.Id, [...userIds]))).all() as Array<{ id: number; name: string }>
    : []
  const userMap = new Map(userRows.map(u => [u.id, u.name]))
  const bySave = new Map<number, any[]>()
  for (const c of comments) {
    const arr = bySave.get(c.SaveId) ?? []
    arr.push(c)
    bySave.set(c.SaveId, arr)
  }
  for (const s of savesList) {
    const arr = bySave.get(s.id)
    if (!arr) continue
    s.commentCount = arr.filter(c => c.Type === SaveCommentType.Regular).length
    const warns = arr.filter(c => c.Type === SaveCommentType.Warn)
      .sort((a, b) => (toDate(b.Created)?.getTime() ?? 0) - (toDate(a.Created)?.getTime() ?? 0))
    if (warns.length > 0) {
      s.latestWarnContent = warns[0].Content
      s.latestWarnCreated = formatTime(warns[0].Created)
      s.latestWarnBy = userMap.get(warns[0].OwnerUserId) ?? null
    }
    const rules = arr.filter(c => c.Type === SaveCommentType.Rule)
      .sort((a, b) => (toDate(b.Created)?.getTime() ?? 0) - (toDate(a.Created)?.getTime() ?? 0))
    if (rules.length > 0) {
      s.latestRuleCommentId = rules[0].Id
      s.latestRuleContent = rules[0].Content
      s.latestRuleCreated = formatTime(rules[0].Created)
    }
  }
}

export function enrichFavStatus(ctx: RequestCtx, savesList: Array<SaveDto | SaveDtoInternal>) {
  const uid = ctx.uid
  if (uid <= 0) return
  const ids = savesList.map(x => x.id)
  if (ids.length === 0) return
  const favs = ctx.db.select().from(userFavorites)
    .where(and(
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, UserFavoriteType.Save),
      eq(userFavorites.Deleted, false),
      inArray(userFavorites.ObjectId, ids),
    )).all() as any[]
  const favMap = new Map<number, number>()
  for (const f of favs) {
    if (!favMap.has(f.ObjectId)) favMap.set(f.ObjectId, f.Id)
  }
  for (const s of savesList) {
    const favId = favMap.get(s.id)
    if (favId && favId > 0) {
      s.isFavorited = true
      s.favoriteId = favId
    }
  }
}

export function toPublicSaveDto(s: SaveDtoInternal): SaveDto {
  return stripInternal(s)
}

export function publicSaveList(list: SaveDtoInternal[]): SaveDto[] {
  return list.map(stripInternal)
}
