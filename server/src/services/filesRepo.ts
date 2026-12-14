import path from 'node:path'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { saves, userFavorites, userFiles, users } from '../db/schema'
import { RqEx } from '../lib/errors'
import type { RequestCtx } from '../lib/context'
import { generateUniqueName16 } from '../lib/md5'
import { formatTime, nowText, toDate } from '../lib/time'
import { userFileService } from './files'
import { calculateForBool } from './authGrants'
import {
  AuthGrantOn, AuthGrantTypeOfUserFile, UserFavoriteType, UserFileType,
  type GroupWithStatus, type UserFileDto,
} from '../types'

// ---------------- UserFileRepo ----------------

const fileSizeLimitMB = 3
const fileSizeLimitKBOfSvg = 1024
const totalSizeLimitMB = 200
const extAllowed = ['.png', '.jpg', '.jpeg', '.svg', '.webp', '.json']

function checkFileModel(displayName: string | null | undefined, intro: string | null | undefined) {
  if (displayName == null) throw new RqEx('名称不能为空')
  if (displayName.length >= 64) throw new RqEx('名称过长')
  if (intro != null && intro.length >= 128) throw new RqEx('简介过长')
}

function checkFile(fileName: string, size: number) {
  const extLower = path.extname(fileName).toLowerCase()
  if (!extLower) throw new RqEx('文件必须有后缀名')
  if (!extAllowed.includes(extLower)) throw new RqEx('不支持这种后缀名')
  if (size > fileSizeLimitMB * 1024 * 1024) throw new RqEx(`文件不能大于 ${fileSizeLimitMB}MB\n请调低质量或尺寸`)
  if (extLower === '.svg' && size > fileSizeLimitKBOfSvg * 1024) {
    throw new RqEx(`svg文件不能大于 ${fileSizeLimitKBOfSvg}KB\n请勾选转换位图`)
  }
}

function checkTotalSizeLimit(ctx: RequestCtx, uid: number, excludingId = 0) {
  const rows = ctx.db.select({ id: userFiles.Id, size: userFiles.Size }).from(userFiles)
    .where(and(eq(userFiles.Deleted, false), eq(userFiles.OwnerUserId, uid))).all() as Array<{ id: number; size: number }>
  let total = 0
  for (const r of rows) if (r.id !== excludingId) total += r.size ?? 0
  if (total > totalSizeLimitMB * 1024 * 1024) throw new RqEx(`你已达到文件总尺寸上限（${totalSizeLimitMB}MB）`)
}

function userFileDto(row: any, ownerName: string | null): UserFileDto {
  const dto: UserFileDto = {
    id: row.Id,
    displayName: row.DisplayName,
    storeName: row.StoreName,
    uniqueName: row.UniqueName ?? null,
    urlThumb: userFileService.GetUrl(row.StoreName, true),
    urlOriginal: userFileService.GetUrl(row.StoreName, false),
    ownerUserId: row.OwnerUserId,
    ownerUserName: ownerName,
    intro: row.Intro ?? null,
    size: row.Size,
    lastActive: formatTime(row.LastActive),
    isFavorited: false,
    favoriteId: 0,
    type: row.Type ?? 0,
  }
  return dto
}

export function userFileAdd(
  ctx: RequestCtx,
  fileBytes: Uint8Array | null,
  fileName: string | null,
  thumbBytes: Uint8Array | null,
  displayName: string | null | undefined,
  intro: string | null | undefined,
  type: UserFileType = UserFileType.Icon,
): boolean {
  if (!fileBytes || !fileName) throw new RqEx('上传失败')
  checkFileModel(displayName, intro)
  const uid = ctx.requireUserId()
  checkFile(fileName, fileBytes.length)
  checkTotalSizeLimit(ctx, uid)
  const { storeName, size } = userFileService.Write(fileBytes, fileName, thumbBytes)
  const now = nowText()
  ctx.db.insert(userFiles).values({
    DisplayName: displayName ?? `${Math.random().toString(36).slice(2)}`,
    StoreName: storeName,
    UniqueName: generateUniqueName16(),
    Intro: intro ?? null,
    OwnerUserId: uid,
    Size: size,
    Type: type,
    Priority: 0,
    LastActive: now,
    Deleted: false,
  }).run()
  return true
}

export function userFileOverwrite(
  ctx: RequestCtx,
  id: number,
  fileBytes: Uint8Array | null,
  fileName: string | null,
  thumbBytes: Uint8Array | null,
  intro: string | null | undefined,
): boolean {
  if (!fileBytes || !fileName) throw new RqEx('上传失败')
  const uid = ctx.requireUserId()
  const model = ctx.db.select().from(userFiles)
    .where(and(eq(userFiles.Deleted, false), eq(userFiles.Id, id))).get() as any
  if (!model) throw new RqEx('找不到指定数据')
  if (model.OwnerUserId !== uid) throw new RqEx('无权操作')
  if (intro != null && intro.length >= 128) throw new RqEx('简介过长')
  checkFile(fileName, fileBytes.length)
  checkTotalSizeLimit(ctx, uid, model.Id)
  const oldStoreName = model.StoreName
  const { storeName, size } = userFileService.Write(fileBytes, fileName, thumbBytes)
  if (oldStoreName !== storeName) {
    const other = ctx.db.select({ id: userFiles.Id }).from(userFiles)
      .where(and(eq(userFiles.Deleted, false), eq(userFiles.StoreName, oldStoreName))).all() as Array<{ id: number }>
    if (!other.some(x => x.id !== model.Id)) userFileService.DeletePhysical(oldStoreName)
  }
  const update: any = { StoreName: storeName, Size: size, LastActive: nowText() }
  if (intro != null) update.Intro = intro
  ctx.db.update(userFiles).set(update).where(eq(userFiles.Id, model.Id)).run()
  return true
}

export function userFileFindExisting(ctx: RequestCtx, displayName: string, type: UserFileType): UserFileDto | null {
  const uid = ctx.requireUserId()
  const rows = ctx.db.select().from(userFiles)
    .where(and(eq(userFiles.Deleted, false), eq(userFiles.OwnerUserId, uid), eq(userFiles.Type, type))).all() as any[]
  const lower = displayName.toLowerCase()
  const model = rows.find(x => String(x.DisplayName).toLowerCase() === lower)
  if (!model) return null
  return userFileDto(model, null)
}

export function userFileEdit(ctx: RequestCtx, id: number, displayName: string | null | undefined, intro: string | null | undefined): boolean {
  checkFileModel(displayName, intro)
  const uid = ctx.requireUserId()
  const model = ctx.db.select().from(userFiles)
    .where(and(eq(userFiles.Deleted, false), eq(userFiles.Id, id))).get() as any
  if (!model) throw new RqEx('找不到指定数据')
  if (model.OwnerUserId !== uid) throw new RqEx('无权操作')
  ctx.db.update(userFiles).set({
    DisplayName: displayName ?? `${Math.random().toString(36).slice(2)}`,
    Intro: intro ?? null,
    LastActive: nowText(),
  }).where(eq(userFiles.Id, id)).run()
  return true
}

export function userFileDelete(ctx: RequestCtx, id: number): boolean {
  const uid = ctx.requireUserId()
  const model = ctx.db.select().from(userFiles)
    .where(and(eq(userFiles.Deleted, false), eq(userFiles.Id, id))).get() as any
  if (!model) throw new RqEx('找不到指定数据')
  if (model.OwnerUserId !== uid) throw new RqEx('无权操作')
  ctx.db.update(userFiles).set({ Deleted: true, LastActive: nowText() }).where(eq(userFiles.Id, id)).run()
  return true
}

export function userFileGetContentInfo(ctx: RequestCtx, uniqueName: string): { storeName: string; lastActive: string } | null {
  const row = ctx.db.select({ storeName: userFiles.StoreName, lastActive: userFiles.LastActive })
    .from(userFiles).where(and(eq(userFiles.Deleted, false), eq(userFiles.UniqueName, uniqueName))).get() as any
  if (!row) return null
  return { storeName: row.storeName, lastActive: row.lastActive }
}

function attachFavoriteStatus(ctx: RequestCtx, dtos: UserFileDto[]) {
  const uid = ctx.uid
  if (uid <= 0 || dtos.length === 0) return
  const ids = dtos.map(d => d.id)
  const favs = ctx.db.select().from(userFavorites)
    .where(and(
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, UserFavoriteType.UserFile),
      eq(userFavorites.Deleted, false),
      inArray(userFavorites.ObjectId, ids),
    )).all() as any[]
  const favMap = new Map<number, number>()
  for (const f of favs) if (!favMap.has(f.ObjectId)) favMap.set(f.ObjectId, f.Id)
  for (const dto of dtos) {
    const favId = favMap.get(dto.id)
    if (favId && favId > 0) {
      dto.isFavorited = true
      dto.favoriteId = favId
    }
  }
}

export function userFileGetUserFiles(
  ctx: RequestCtx,
  skip: number,
  take: number,
  nameSearch: string | null | undefined,
  orderby?: string | null,
): UserFileDto[] {
  const uid = ctx.requireUserId()
  const rows = ctx.db.select({ file: userFiles, ownerName: users.Name }).from(userFiles)
    .innerJoin(users, eq(userFiles.OwnerUserId, users.Id))
    .where(and(eq(userFiles.Deleted, false), eq(userFiles.OwnerUserId, uid)))
    .all() as Array<{ file: any; ownerName: string }>
  let list = rows.map(r => ({ file: r.file, ownerName: r.ownerName }))
  if (nameSearch && nameSearch.trim()) {
    const lower = nameSearch.toLowerCase()
    list = list.filter(x => String(x.file.DisplayName).toLowerCase().includes(lower))
  }
  const ob = orderby?.toLowerCase()
  if (ob === 'time') {
    list.sort((a, b) => (toDate(b.file.LastActive)?.getTime() ?? 0) - (toDate(a.file.LastActive)?.getTime() ?? 0))
  } else if (ob === 'name') {
    list.sort((a, b) => String(a.file.DisplayName).localeCompare(String(b.file.DisplayName)))
  }
  const start = Math.max(0, skip)
  take = Math.max(1, Math.min(50, take))
  const sliced = list.slice(start, start + take)
  const res = sliced.map(x => userFileDto(x.file, x.ownerName))
  attachFavoriteStatus(ctx, res)
  return res
}

export function userFileGetPrefixes(ctx: RequestCtx): string[] {
  const uid = ctx.requireUserId()
  const rows = ctx.db.select({ displayName: userFiles.DisplayName }).from(userFiles)
    .where(and(eq(userFiles.Deleted, false), eq(userFiles.OwnerUserId, uid))).all() as Array<{ displayName: string }>
  const prefixes = new Set<string>()
  for (const r of rows) {
    const name = r.displayName
    if (!name || !name.trim() || !name.includes('-')) continue
    const parts = name.split('-')
    if (parts.length >= 2 && parts[0].trim()) prefixes.add(parts[0])
  }
  return [...prefixes].sort((a, b) => a.localeCompare(b))
}

export function userFileGetUserFileDtosByIds(ctx: RequestCtx, ids: number[]): UserFileDto[] {
  if (ids.length === 0) return []
  const rows = ctx.db.select({ file: userFiles, ownerName: users.Name }).from(userFiles)
    .innerJoin(users, eq(userFiles.OwnerUserId, users.Id))
    .where(and(eq(userFiles.Deleted, false), inArray(userFiles.Id, ids))).all() as Array<{ file: any; ownerName: string }>
  const map = new Map<number, UserFileDto>()
  for (const r of rows) map.set(r.file.Id, userFileDto(r.file, r.ownerName))
  const res: UserFileDto[] = []
  for (const id of ids) {
    const dto = map.get(id)
    if (dto) res.push(dto)
  }
  attachFavoriteStatus(ctx, res)
  return res
}

export function userFileSearchAccessible(
  ctx: RequestCtx,
  search: string | null | undefined,
  orderby: string | null | undefined,
  skip: number,
  take: number,
): UserFileDto[] {
  take = Math.max(1, Math.min(50, take))
  const rows = ctx.db.select().from(userFiles).where(eq(userFiles.Deleted, false)).all() as any[]
  let list = rows.slice()
  if (search && search.trim()) {
    const lower = search.toLowerCase()
    list = list.filter(x => String(x.DisplayName).toLowerCase().includes(lower))
  }
  const ob = orderby?.toLowerCase()
  if (ob === 'name') list.sort((a, b) => String(a.DisplayName).localeCompare(String(b.DisplayName)))
  else list.sort((a, b) => (toDate(b.LastActive)?.getTime() ?? 0) - (toDate(a.LastActive)?.getTime() ?? 0))
  const candidates = list.slice(0, 300)
  if (candidates.length === 0) return []
  const candidateIds = candidates.map(x => x.Id)
  const accessible = calculateForBool(ctx, AuthGrantOn.UserFile, candidateIds, AuthGrantTypeOfUserFile.View, false)
  const accessibleOrderedIds = candidates
    .filter((_, i) => accessible[i])
    .map(x => x.Id)
    .slice(Math.max(0, skip), Math.max(0, skip) + take)
  return userFileGetUserFileDtosByIds(ctx, accessibleOrderedIds)
}

// ---------------- UserFavoriteRepo ----------------

function allFavorites(ctx: RequestCtx): any[] {
  return ctx.db.select().from(userFavorites).all() as any[]
}

function ensureGroupMarker(ctx: RequestCtx, type: UserFavoriteType, group: string, uid: number, now: string) {
  const marker = ctx.db.select().from(userFavorites)
    .where(and(
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, type),
      eq(userFavorites.ObjectId, 0),
      eq(userFavorites.Group, group),
    )).get() as any
  if (!marker) {
    ctx.db.insert(userFavorites).values({
      OwnerUserId: uid,
      Type: type,
      ObjectId: 0,
      Group: group,
      LastActive: now,
      Deleted: false,
    }).run()
  } else if (marker.Deleted) {
    ctx.db.update(userFavorites).set({ Deleted: false, LastActive: now }).where(eq(userFavorites.Id, marker.Id)).run()
  }
}

export function favoriteAdd(ctx: RequestCtx, type: UserFavoriteType, objectId: number, group?: string | null): number {
  let g = group ?? null
  if (g != null && g.length > 16) g = g.slice(0, 16)
  const uid = ctx.requireUserId()
  const existing = ctx.db.select().from(userFavorites)
    .where(and(
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, type),
      eq(userFavorites.ObjectId, objectId),
      g == null ? sql`${userFavorites.Group} IS NULL` : eq(userFavorites.Group, g),
    )).get() as any
  if (existing) {
    if (existing.Deleted) {
      ctx.db.update(userFavorites).set({ Deleted: false, Group: g, LastActive: nowText() }).where(eq(userFavorites.Id, existing.Id)).run()
    }
    return existing.Id
  }
  const now = nowText()
  const inserted = ctx.db.insert(userFavorites).values({
    OwnerUserId: uid,
    Type: type,
    ObjectId: objectId,
    Group: g,
    LastActive: now,
    Deleted: false,
  }).returning().get() as any
  if (g != null) ensureGroupMarker(ctx, type, g, uid, now)
  return inserted.Id
}

export function favoriteRemove(ctx: RequestCtx, id: number): boolean {
  const uid = ctx.requireUserId()
  const model = ctx.db.select().from(userFavorites)
    .where(and(eq(userFavorites.Deleted, false), eq(userFavorites.Id, id))).get() as any
  if (!model) throw new RqEx('找不到指定数据')
  if (model.OwnerUserId !== uid) throw new RqEx('无权操作')
  ctx.db.update(userFavorites).set({ Deleted: true, LastActive: nowText() }).where(eq(userFavorites.Id, id)).run()
  return true
}

export function favoriteGetByTypeAndObjectId(ctx: RequestCtx, type: UserFavoriteType, objectId: number): any | null {
  const uid = ctx.requireUserId()
  const row = ctx.db.select().from(userFavorites)
    .where(and(
      eq(userFavorites.Deleted, false),
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, type),
      eq(userFavorites.ObjectId, objectId),
    )).get()
  return row ?? null
}

export function favoriteGetIdMap(ctx: RequestCtx, type: UserFavoriteType, objectIds: number[]): Map<number, number> {
  const uid = ctx.uid
  const res = new Map<number, number>()
  if (uid <= 0 || objectIds.length === 0) return res
  const rows = ctx.db.select().from(userFavorites)
    .where(and(
      eq(userFavorites.Deleted, false),
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, type),
      inArray(userFavorites.ObjectId, objectIds),
    )).all() as any[]
  const map = new Map<number, number>()
  for (const r of rows) if (!map.has(r.ObjectId)) map.set(r.ObjectId, r.Id)
  for (const id of objectIds) res.set(id, map.get(id) ?? 0)
  return res
}

export function favoriteGetSaveIds(ctx: RequestCtx, type: UserFavoriteType, group: string | null | undefined, skip: number, take: number): { ids: number[]; hasMore: boolean } {
  const uid = ctx.requireUserId()
  const favRows = allFavorites(ctx).filter(x =>
    !x.Deleted && x.OwnerUserId === uid && x.Type === type && x.ObjectId > 0
    && (!group ? true : x.Group === group)
  )
  const objectIds = [...new Set(favRows.map(x => x.ObjectId))]
  if (objectIds.length === 0) return { ids: [], hasMore: false }
  const saveRows = ctx.db.select({ id: saves.Id, lastActive: saves.LastActive }).from(saves)
    .where(and(eq(saves.Deleted, false), inArray(saves.Id, objectIds))).all() as Array<{ id: number; lastActive: string }>
  const saveMap = new Map(saveRows.map(s => [s.id, s]))
  const joined = objectIds
    .filter(id => saveMap.has(id))
    .sort((a, b) => (toDate(saveMap.get(b)!.lastActive)?.getTime() ?? 0) - (toDate(saveMap.get(a)!.lastActive)?.getTime() ?? 0))
  const sliced = joined.slice(Math.max(0, skip), Math.max(0, skip) + take + 1)
  const hasMore = sliced.length > take
  if (hasMore) sliced.pop()
  return { ids: sliced, hasMore }
}

export function favoriteGetUserFileFavoriteIds(
  ctx: RequestCtx,
  type: UserFavoriteType,
  search: string | null | undefined,
  skip: number,
  take: number,
  fileType?: UserFileType | null,
): number[] {
  const uid = ctx.requireUserId()
  let favRows = allFavorites(ctx).filter(x => !x.Deleted && x.OwnerUserId === uid && x.Type === type && x.ObjectId > 0)
  const fileRows = ctx.db.select().from(userFiles).where(eq(userFiles.Deleted, false)).all() as any[]
  const fileMap = new Map(fileRows.map(f => [f.Id, f]))
  if (fileType != null) {
    favRows = favRows.filter(x => fileMap.get(x.ObjectId)?.Type === fileType)
  }
  if (search && search.trim()) {
    const lower = search.toLowerCase()
    favRows = favRows.filter(x => {
      const f = fileMap.get(x.ObjectId)
      return f && String(f.DisplayName).toLowerCase().includes(lower)
    })
  }
  const grouped = new Map<number, number>()
  for (const r of favRows) {
    const t = toDate(r.LastActive)?.getTime() ?? 0
    const prev = grouped.get(r.ObjectId)
    if (prev === undefined || t > prev) grouped.set(r.ObjectId, t)
  }
  return [...grouped.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(Math.max(0, skip), Math.max(0, skip) + take)
    .map(x => x[0])
}

export function favoriteSetGroups(ctx: RequestCtx, type: UserFavoriteType, objectId: number, groups: string[]): boolean {
  const uid = ctx.requireUserId()
  const normalized = [...new Set(groups.map(g => g.length > 16 ? g.slice(0, 16) : g))]
  const targetGroups = new Set(normalized)
  const now = nowText()
  const allExistingWithGroup = (ctx.db.select().from(userFavorites)
    .where(and(
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, type),
      eq(userFavorites.ObjectId, objectId),
    )).all() as any[]).filter(x => x.Group != null)
  const activeFavorites = allExistingWithGroup.filter(x => !x.Deleted)
  const activeGroups = new Set(activeFavorites.map(x => x.Group))
  for (const group of normalized) {
    if (activeGroups.has(group)) continue
    const deleted = allExistingWithGroup.find(x => x.Deleted && x.Group === group)
    if (deleted) {
      ctx.db.update(userFavorites).set({ Deleted: false, LastActive: now }).where(eq(userFavorites.Id, deleted.Id)).run()
    } else {
      ctx.db.insert(userFavorites).values({
        OwnerUserId: uid,
        Type: type,
        ObjectId: objectId,
        Group: group,
        LastActive: now,
        Deleted: false,
      }).run()
    }
    ensureGroupMarker(ctx, type, group, uid, now)
  }
  for (const fav of activeFavorites) {
    if (targetGroups.has(fav.Group)) continue
    ctx.db.update(userFavorites).set({ Deleted: true, LastActive: now }).where(eq(userFavorites.Id, fav.Id)).run()
  }
  const remaining = ctx.db.select({ id: userFavorites.Id }).from(userFavorites)
    .where(and(
      eq(userFavorites.Deleted, false),
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, type),
      eq(userFavorites.ObjectId, objectId),
    )).get()
  return !!remaining
}

export function favoriteGetGroups(ctx: RequestCtx, type: UserFavoriteType, objectId: number): GroupWithStatus[] {
  const uid = ctx.requireUserId()
  const rows = (ctx.db.select().from(userFavorites)
    .where(and(
      eq(userFavorites.Deleted, false),
      eq(userFavorites.OwnerUserId, uid),
      eq(userFavorites.Type, type),
    )).all() as any[]).filter(x => x.Group != null)
  const allGroups = [...new Set(rows.map(x => x.Group as string))]
  const objectGroups = new Set(rows.filter(x => x.ObjectId === objectId).map(x => x.Group as string))
  return allGroups.map(g => ({ name: g, checked: objectGroups.has(g) }))
}

export function favoriteRenameGroup(ctx: RequestCtx, type: UserFavoriteType, oldName: string, newName: string) {
  if (oldName.length > 16) oldName = oldName.slice(0, 16)
  if (newName.length > 16) newName = newName.slice(0, 16)
  const uid = ctx.requireUserId()
  const oldGroupFavorites = allFavorites(ctx).filter(x =>
    x.OwnerUserId === uid && x.Type === type && x.Group === oldName)
  if (oldGroupFavorites.length === 0) return
  const targetHasMarker = allFavorites(ctx).some(x =>
    x.OwnerUserId === uid && x.Type === type && x.Group === newName && x.ObjectId === 0 && !x.Deleted)
  const now = nowText()
  for (const fav of oldGroupFavorites) {
    if (fav.ObjectId === 0 && targetHasMarker) {
      ctx.db.update(userFavorites).set({ Deleted: true, LastActive: now }).where(eq(userFavorites.Id, fav.Id)).run()
    } else {
      ctx.db.update(userFavorites).set({ Group: newName, LastActive: now }).where(eq(userFavorites.Id, fav.Id)).run()
    }
  }
}

export function favoriteDeleteGroup(ctx: RequestCtx, type: UserFavoriteType, groupName: string) {
  if (groupName.length > 16) groupName = groupName.slice(0, 16)
  const uid = ctx.requireUserId()
  const favorites = allFavorites(ctx).filter(x => x.OwnerUserId === uid && x.Type === type && x.Group === groupName)
  const now = nowText()
  for (const fav of favorites) {
    ctx.db.update(userFavorites).set({ Deleted: true, LastActive: now }).where(eq(userFavorites.Id, fav.Id)).run()
  }
}
