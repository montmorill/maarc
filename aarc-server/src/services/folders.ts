import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { saveComments, saveFolderRelations, saveFolders, saves, users } from '../db/schema'
import { RqEx } from '../lib/errors'
import type { RequestCtx } from '../lib/context'
import { formatTime, nowText, toDate } from '../lib/time'
import { saveFolderTreeCache } from './cache'
import { rowToDto } from './savesDtoHelper'
import {
  SaveCommentType,
  type SaveCommentDto, type SaveFolderDto, type SaveFolderPathItem, type SaveDto, type SaveWarnDto,
} from '../types'

function folderDto(row: any): SaveFolderDto {
  return {
    id: row.Id,
    parentFolderId: row.ParentFolderId,
    name: row.Name,
    intro: row.Intro ?? null,
    priority: row.Priority ?? 0,
    lastActive: formatTime(row.LastActive),
  }
}

function myFolders(ctx: RequestCtx): any[] {
  const uid = ctx.requireUserId()
  return ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.OwnerUserId, uid)))
    .all() as any[]
}

function getOwnedFolder(ctx: RequestCtx, id: number): any {
  const uid = ctx.requireUserId()
  const folder = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.OwnerUserId, uid), eq(saveFolders.Id, id))).get() as any
  if (!folder) throw new RqEx('找不到指定目录或无权访问')
  return folder
}

function validateFolderDto(dto: any) {
  if (!dto.name || !String(dto.name).trim()) throw new RqEx('名称不能为空')
  if (String(dto.name).length > 64) throw new RqEx('名称长度不能超过64字符')
  if (dto.intro != null && String(dto.intro).length > 128) throw new RqEx('简介长度不能超过128字符')
}

export function getMyFolders(ctx: RequestCtx, parentFolderId: number | null, orderBy = 'custom'): SaveFolderDto[] {
  const uid = ctx.requireUserId()
  const conditions: any[] = [eq(saveFolders.Deleted, false), eq(saveFolders.OwnerUserId, uid)]
  conditions.push(eq(saveFolders.ParentFolderId, parentFolderId ?? 0))
  let q = ctx.db.select().from(saveFolders).where(and(...conditions))
  if (orderBy === 'active') q = q.orderBy(desc(saveFolders.LastActive)) as any
  else if (orderBy === 'name') q = q.orderBy(asc(saveFolders.Name)) as any
  else q = q.orderBy(asc(saveFolders.Priority)) as any
  return (q.all() as any[]).map(folderDto)
}

export function getAllMyFolders(ctx: RequestCtx): SaveFolderDto[] {
  const uid = ctx.requireUserId()
  const rows = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.OwnerUserId, uid)))
    .orderBy(desc(saveFolders.LastActive)).all() as any[]
  return rows.map(folderDto)
}

function rearrangePriorities(rows: any[], order?: number[]) {
  if (order) {
    const orderMap = new Map<number, number>()
    order.forEach((v, idx) => orderMap.set(v, idx))
    rows.sort((a, b) => {
      const oa = orderMap.has(a.Id) ? orderMap.get(a.Id)! : Number.MAX_SAFE_INTEGER
      const ob = orderMap.has(b.Id) ? orderMap.get(b.Id)! : Number.MAX_SAFE_INTEGER
      return oa - ob
    })
  }
  let p = 1
  for (const r of rows) {
    r.Priority = p
    p++
  }
  return rows
}

export function createFolder(ctx: RequestCtx, dto: any): boolean {
  validateFolderDto(dto)
  const uid = ctx.requireUserId()
  saveFolderTreeCache.EnsureInitialized(ctx.db)
  const parentFolderId = Number(dto.parentFolderId ?? 0)
  const siblings = myFolders(ctx).filter(x => x.ParentFolderId === parentFolderId)
  const newFolder: any = {
    OwnerUserId: uid,
    ParentFolderId: parentFolderId,
    Name: String(dto.name),
    Intro: dto.intro ?? null,
    Priority: Number(dto.priority ?? 0),
    LastActive: nowText(),
    Deleted: false,
  }
  siblings.sort((a, b) => a.Priority - b.Priority)
  siblings.push(newFolder)
  rearrangePriorities(siblings)
  const inserted = ctx.db.insert(saveFolders).values(newFolder).returning().get() as any
  // 更新同级已有目录优先级
  for (const s of siblings) {
    if (s.Id != null) {
      ctx.db.update(saveFolders).set({ Priority: s.Priority }).where(eq(saveFolders.Id, s.Id)).run()
    }
  }
  saveFolderTreeCache.AddOrUpdate(inserted.Id, inserted.ParentFolderId, inserted.Name)
  return true
}

export function updateFolder(ctx: RequestCtx, dto: any): boolean {
  if (!dto?.id) throw new RqEx('数据异常')
  validateFolderDto(dto)
  const folder = getOwnedFolder(ctx, dto.id)
  const newParent = dto.parentFolderId !== undefined ? Number(dto.parentFolderId) : folder.ParentFolderId
  ctx.db.update(saveFolders).set({
    ParentFolderId: newParent,
    Name: String(dto.name),
    Intro: dto.intro ?? null,
    Priority: dto.priority !== undefined ? Number(dto.priority) : folder.Priority,
    LastActive: nowText(),
  }).where(eq(saveFolders.Id, folder.Id)).run()
  saveFolderTreeCache.EnsureInitialized(ctx.db)
  saveFolderTreeCache.AddOrUpdate(folder.Id, newParent, String(dto.name))
  return true
}

function isDescendantOf(ctx: RequestCtx, potentialAncestorId: number, targetId: number): boolean {
  const folders = myFolders(ctx)
  const childrenOf = (id: number) => folders.filter(x => x.ParentFolderId === id).map(x => x.Id)
  const children = childrenOf(potentialAncestorId)
  if (children.includes(targetId)) return true
  for (const childId of children) {
    if (isDescendantOf(ctx, childId, targetId)) return true
  }
  return false
}

export function moveFolder(ctx: RequestCtx, id: number, targetParentFolderId: number): boolean {
  const folder = getOwnedFolder(ctx, id)
  if (targetParentFolderId !== 0) {
    const folders = myFolders(ctx)
    const target = folders.find(x => x.Id === targetParentFolderId)
    if (!target) throw new RqEx('目标目录不存在')
    if (isDescendantOf(ctx, targetParentFolderId, id)) throw new RqEx('不能将目录移动到其子目录下')
  }
  const oldParentId = folder.ParentFolderId
  const folders = myFolders(ctx)
  const oldSiblings = folders.filter(x => x.ParentFolderId === oldParentId && x.Id !== id).sort((a, b) => a.Priority - b.Priority)
  rearrangePriorities(oldSiblings)
  for (const s of oldSiblings) {
    ctx.db.update(saveFolders).set({ Priority: s.Priority }).where(eq(saveFolders.Id, s.Id)).run()
  }
  const newSiblings = folders.filter(x => x.ParentFolderId === targetParentFolderId).sort((a, b) => a.Priority - b.Priority)
  folder.ParentFolderId = targetParentFolderId
  newSiblings.push(folder)
  rearrangePriorities(newSiblings)
  for (const s of newSiblings) {
    if (s.Id === folder.Id) {
      ctx.db.update(saveFolders).set({ ParentFolderId: targetParentFolderId, Priority: s.Priority, LastActive: nowText() })
        .where(eq(saveFolders.Id, folder.Id)).run()
    } else {
      ctx.db.update(saveFolders).set({ Priority: s.Priority }).where(eq(saveFolders.Id, s.Id)).run()
    }
  }
  saveFolderTreeCache.EnsureInitialized(ctx.db)
  saveFolderTreeCache.AddOrUpdate(folder.Id, targetParentFolderId, folder.Name)
  return true
}

export function rearrangeFolders(ctx: RequestCtx, order: number[]): boolean {
  if (order.length === 0) return true
  const folders = myFolders(ctx).filter(x => order.includes(x.Id))
  if (folders.length !== order.length) throw new RqEx('部分目录不存在或无权访问')
  const parentId = folders[0].ParentFolderId
  if (folders.some(x => x.ParentFolderId !== parentId)) throw new RqEx('只能对同一目录下的文件夹进行排序')
  rearrangePriorities(folders, order)
  for (const f of folders) {
    ctx.db.update(saveFolders).set({ Priority: f.Priority }).where(eq(saveFolders.Id, f.Id)).run()
  }
  return true
}

export function removeFolder(ctx: RequestCtx, id: number): boolean {
  const folder = getOwnedFolder(ctx, id)
  const hasChildren = myFolders(ctx).some(x => x.ParentFolderId === id)
  if (hasChildren) throw new RqEx('请先删除子目录')
  const relation = ctx.db.select({ id: saveFolderRelations.Id }).from(saveFolderRelations)
    .innerJoin(saves, eq(saveFolderRelations.SaveId, saves.Id))
    .where(and(eq(saveFolderRelations.FolderId, id), eq(saves.Deleted, false))).get()
  if (relation) throw new RqEx('请先移出目录内的存档')
  ctx.db.update(saveFolders).set({ Deleted: true, LastActive: nowText() }).where(eq(saveFolders.Id, folder.Id)).run()
  saveFolderTreeCache.EnsureInitialized(ctx.db)
  saveFolderTreeCache.Remove(folder.Id)
  const siblings = myFolders(ctx).filter(x => x.ParentFolderId === folder.ParentFolderId).sort((a, b) => a.Priority - b.Priority)
  rearrangePriorities(siblings)
  for (const s of siblings) {
    ctx.db.update(saveFolders).set({ Priority: s.Priority }).where(eq(saveFolders.Id, s.Id)).run()
  }
  return true
}

export function getFolderPath(ctx: RequestCtx, folderId: number): SaveFolderPathItem[] {
  const uid = ctx.requireUserId()
  const path: SaveFolderPathItem[] = []
  if (folderId === 0) return path
  let currentId = folderId
  while (currentId !== 0) {
    const folder = ctx.db.select({ id: saveFolders.Id, name: saveFolders.Name, parent: saveFolders.ParentFolderId })
      .from(saveFolders)
      .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.OwnerUserId, uid), eq(saveFolders.Id, currentId)))
      .get() as any
    if (!folder) throw new RqEx('路径中包含无权访问或已删除的目录')
    path.unshift({ id: folder.id, name: folder.name })
    currentId = folder.parent
  }
  return path
}

export function getFolderInfo(ctx: RequestCtx, folderId: number): SaveFolderDto | null {
  if (folderId === 0) return null
  const uid = ctx.requireUserId()
  const folder = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.OwnerUserId, uid), eq(saveFolders.Id, folderId))).get() as any
  return folder ? folderDto(folder) : null
}

// ---------------- SaveFolderRelationRepo ----------------

function updateFolderLastActive(ctx: RequestCtx, folder: any) {
  if (folder) {
    ctx.db.update(saveFolders).set({ LastActive: nowText() }).where(eq(saveFolders.Id, folder.Id)).run()
  }
}

function rearrangeRelationPriorities(ctx: RequestCtx, folderId: number) {
  const rows = ctx.db.select().from(saveFolderRelations)
    .where(eq(saveFolderRelations.FolderId, folderId)).orderBy(asc(saveFolderRelations.Priority)).all() as any[]
  let p = 1
  for (const r of rows) {
    ctx.db.update(saveFolderRelations).set({ Priority: p }).where(eq(saveFolderRelations.Id, r.Id)).run()
    p++
  }
}

export function addSaveToFolder(ctx: RequestCtx, saveId: number, folderId: number): boolean {
  const uid = ctx.requireUserId()
  const folder = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.Id, folderId), eq(saveFolders.OwnerUserId, uid))).get() as any
  if (!folder) throw new RqEx('目录不存在或无权访问')
  const save = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.Id, saveId), eq(saves.OwnerUserId, uid))).get()
  if (!save) throw new RqEx('存档不存在或无权访问')
  const existing = ctx.db.select().from(saveFolderRelations)
    .where(and(eq(saveFolderRelations.SaveId, saveId), eq(saveFolderRelations.FolderId, folderId))).get()
  if (existing) throw new RqEx('该存档已在目录中')
  const rels = ctx.db.select({ priority: saveFolderRelations.Priority }).from(saveFolderRelations)
    .where(eq(saveFolderRelations.FolderId, folderId)).all() as Array<{ priority: number }>
  const maxPriority = rels.length ? Math.max(...rels.map(r => r.priority ?? 0)) : 0
  ctx.db.insert(saveFolderRelations).values({ SaveId: saveId, FolderId: folderId, Priority: maxPriority + 1 }).run()
  updateFolderLastActive(ctx, folder)
  return true
}

export function removeSaveFromFolder(ctx: RequestCtx, saveId: number, folderId: number): boolean {
  const uid = ctx.requireUserId()
  const folder = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.Id, folderId), eq(saveFolders.OwnerUserId, uid))).get() as any
  if (!folder) throw new RqEx('目录不存在或无权访问')
  const relation = ctx.db.select().from(saveFolderRelations)
    .where(and(eq(saveFolderRelations.SaveId, saveId), eq(saveFolderRelations.FolderId, folderId))).get() as any
  if (!relation) throw new RqEx('该存档不在此目录中')
  ctx.db.delete(saveFolderRelations).where(eq(saveFolderRelations.Id, relation.Id)).run()
  rearrangeRelationPriorities(ctx, folderId)
  updateFolderLastActive(ctx, folder)
  return true
}

export function removeFromAllFolders(ctx: RequestCtx, saveId: number) {
  const uid = ctx.requireUserId()
  const relations = ctx.db.select().from(saveFolderRelations).where(eq(saveFolderRelations.SaveId, saveId)).all() as any[]
  if (relations.length === 0) return
  const save = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.Id, saveId), eq(saves.OwnerUserId, uid))).get()
  if (!save) throw new RqEx('存档不存在或无权访问')
  const affected = [...new Set(relations.map(r => r.FolderId))]
  ctx.db.delete(saveFolderRelations).where(eq(saveFolderRelations.SaveId, saveId)).run()
  for (const folderId of affected) rearrangeRelationPriorities(ctx, folderId as number)
}

export function moveSaveToFolder(ctx: RequestCtx, saveId: number, fromFolderId: number, toFolderId: number): boolean {
  if (fromFolderId === toFolderId) throw new RqEx('目标目录与原目录相同')
  const uid = ctx.requireUserId()
  const toFolder = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.Id, toFolderId), eq(saveFolders.OwnerUserId, uid))).get() as any
  if (!toFolder) throw new RqEx('目标目录不存在或无权访问')
  const save = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.Id, saveId), eq(saves.OwnerUserId, uid))).get()
  if (!save) throw new RqEx('存档不存在或无权访问')
  const existingInTarget = ctx.db.select().from(saveFolderRelations)
    .where(and(eq(saveFolderRelations.SaveId, saveId), eq(saveFolderRelations.FolderId, toFolderId))).get()
  if (existingInTarget) throw new RqEx('该存档已在目标目录中')
  const fromRelation = ctx.db.select().from(saveFolderRelations)
    .where(and(eq(saveFolderRelations.SaveId, saveId), eq(saveFolderRelations.FolderId, fromFolderId))).get() as any
  if (fromRelation) {
    ctx.db.delete(saveFolderRelations).where(eq(saveFolderRelations.Id, fromRelation.Id)).run()
    rearrangeRelationPriorities(ctx, fromFolderId)
  }
  const rels = ctx.db.select({ priority: saveFolderRelations.Priority }).from(saveFolderRelations)
    .where(eq(saveFolderRelations.FolderId, toFolderId)).all() as Array<{ priority: number }>
  const maxPriority = rels.length ? Math.max(...rels.map(r => r.priority ?? 0)) : 0
  ctx.db.insert(saveFolderRelations).values({ SaveId: saveId, FolderId: toFolderId, Priority: maxPriority + 1 }).run()
  updateFolderLastActive(ctx, toFolder)
  return true
}

export function rearrangeSavesInFolder(ctx: RequestCtx, folderId: number, saveOrder: number[]): boolean {
  if (saveOrder.length === 0) return true
  const uid = ctx.requireUserId()
  const folder = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.Id, folderId), eq(saveFolders.OwnerUserId, uid))).get() as any
  if (!folder) throw new RqEx('目录不存在或无权访问')
  const relations = ctx.db.select().from(saveFolderRelations)
    .where(and(eq(saveFolderRelations.FolderId, folderId), inArray(saveFolderRelations.SaveId, saveOrder))).all() as any[]
  if (relations.length !== saveOrder.length) throw new RqEx('部分存档不在该目录中')
  const orderMap = new Map<number, number>()
  saveOrder.forEach((v, idx) => orderMap.set(v, idx))
  relations.sort((a, b) => (orderMap.get(a.SaveId) ?? Number.MAX_SAFE_INTEGER) - (orderMap.get(b.SaveId) ?? Number.MAX_SAFE_INTEGER))
  let p = 1
  for (const r of relations) {
    ctx.db.update(saveFolderRelations).set({ Priority: p }).where(eq(saveFolderRelations.Id, r.Id)).run()
    p++
  }
  updateFolderLastActive(ctx, folder)
  return true
}

export function getSaveIdsInFolder(ctx: RequestCtx, folderId: number): number[] {
  const uid = ctx.requireUserId()
  const folder = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.Id, folderId), eq(saveFolders.OwnerUserId, uid))).get()
  if (!folder) throw new RqEx('目录不存在或无权访问')
  const rows = ctx.db.select({ saveId: saveFolderRelations.SaveId }).from(saveFolderRelations)
    .where(eq(saveFolderRelations.FolderId, folderId)).orderBy(asc(saveFolderRelations.Priority)).all() as Array<{ saveId: number }>
  return rows.map(r => r.saveId)
}

export function getSavesInFolder(ctx: RequestCtx, folderId: number, orderBy = 'custom'): SaveDto[] {
  const uid = ctx.requireUserId()
  const folder = ctx.db.select().from(saveFolders)
    .where(and(eq(saveFolders.Deleted, false), eq(saveFolders.Id, folderId), eq(saveFolders.OwnerUserId, uid))).get()
  if (!folder) throw new RqEx('目录不存在或无权访问')
  const ids = (ctx.db.select({ saveId: saveFolderRelations.SaveId }).from(saveFolderRelations)
    .where(eq(saveFolderRelations.FolderId, folderId)).orderBy(asc(saveFolderRelations.Priority)).all() as Array<{ saveId: number }>)
    .map(r => r.saveId)
  if (ids.length === 0) return []
  const rows = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), inArray(saves.Id, ids))).all() as any[]
  let res = rows.map(rowToDto)
  if (orderBy === 'active') {
    res.sort((a, b) => (toDate(b.lastActive)?.getTime() ?? 0) - (toDate(a.lastActive)?.getTime() ?? 0))
  } else if (orderBy === 'name') {
    res.sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'accent' }))
  } else {
    const orderMap = new Map<number, number>()
    ids.forEach((id, idx) => orderMap.set(id, idx))
    res.sort((a, b) => (orderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (orderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER))
  }
  return res.map(({ _heartbeatAt, _heartbeatUserId, ...rest }: any) => rest)
}

export function getFolderIdsOfSave(ctx: RequestCtx, saveId: number): number[] {
  const uid = ctx.requireUserId()
  const save = ctx.db.select().from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.Id, saveId), eq(saves.OwnerUserId, uid))).get()
  if (!save) throw new RqEx('存档不存在或无权访问')
  const rows = ctx.db.select({ folderId: saveFolderRelations.FolderId }).from(saveFolderRelations)
    .where(eq(saveFolderRelations.SaveId, saveId)).all() as Array<{ folderId: number }>
  return rows.map(r => r.folderId)
}

// ---------------- SaveCommentRepo ----------------

function checkCommentContent(content: string) {
  if (!content || !content.trim()) throw new RqEx('内容不能为空')
  if (content.length > 255) throw new RqEx('内容过长')
}

export function addComment(ctx: RequestCtx, saveId: number, content: string, type: SaveCommentType) {
  checkCommentContent(content)
  const uid = ctx.requireUserId()
  const now = nowText()
  if (type === SaveCommentType.Rule) {
    ctx.db.update(saveComments).set({ Deprecated: true, LastActive: now })
      .where(and(
        eq(saveComments.SaveId, saveId),
        eq(saveComments.Type, SaveCommentType.Rule),
        eq(saveComments.Deleted, false),
        eq(saveComments.Deprecated, false),
      )).run()
  }
  ctx.db.insert(saveComments).values({
    SaveId: saveId,
    OwnerUserId: uid,
    Created: now,
    Content: content,
    Type: type,
    LastActive: now,
    Deleted: false,
    Deprecated: false,
  }).run()
}

export function deleteComment(ctx: RequestCtx, id: number) {
  const uid = ctx.requireUserId()
  const model = ctx.db.select().from(saveComments)
    .where(and(eq(saveComments.Deleted, false), eq(saveComments.Id, id))).get() as any
  if (!model) throw new RqEx('找不到指定数据')
  if (model.OwnerUserId !== uid) throw new RqEx('无权操作')
  ctx.db.update(saveComments).set({ Deleted: true, LastActive: nowText() }).where(eq(saveComments.Id, id)).run()
}

export function setCommentDeprecated(ctx: RequestCtx, id: number) {
  const uid = ctx.requireUserId()
  const model = ctx.db.select().from(saveComments)
    .where(and(eq(saveComments.Deleted, false), eq(saveComments.Id, id))).get() as any
  if (!model) throw new RqEx('找不到指定数据')
  if (model.OwnerUserId !== uid) throw new RqEx('无权操作')
  ctx.db.update(saveComments).set({ Deprecated: true, LastActive: nowText() }).where(eq(saveComments.Id, id)).run()
}

export function getAllWarns(ctx: RequestCtx, mineOnly: boolean): SaveWarnDto[] {
  const uid = mineOnly ? ctx.requireUserId() : 0
  const allSaves = ctx.db.select({
    c: saveComments,
    saveName: saves.Name,
    saveOwnerUserId: saves.OwnerUserId,
    saveLastActive: saves.LastActive,
    commentAuthorName: users.Name,
  }).from(saveComments)
    .innerJoin(saves, eq(saveComments.SaveId, saves.Id))
    .innerJoin(users, eq(saveComments.OwnerUserId, users.Id))
    .where(and(
      eq(saveComments.Deleted, false),
      eq(saveComments.Deprecated, false),
      eq(saveComments.Type, SaveCommentType.Warn),
      eq(saves.Deleted, false),
    )).all() as any[]
  const userIds = new Set(allSaves.map((r: any) => r.saveOwnerUserId))
  const saveOwnerNameMap = new Map<number, string>()
  if (userIds.size > 0) {
    const rows2 = ctx.db.select({ id: users.Id, name: users.Name }).from(users)
      .where(and(eq(users.Deleted, false), inArray(users.Id, [...userIds]))).all() as Array<{ id: number; name: string }>
    for (const u of rows2) saveOwnerNameMap.set(u.id, u.name)
  }
  const result: SaveWarnDto[] = []
  for (const r of allSaves) {
    if (mineOnly && r.saveOwnerUserId !== uid) continue
    result.push({
      id: r.c.Id,
      saveId: r.c.SaveId,
      ownerUserId: r.c.OwnerUserId,
      commentAuthorName: r.commentAuthorName ?? null,
      content: r.c.Content,
      type: r.c.Type,
      created: formatTime(r.c.Created),
      deprecated: !!r.c.Deprecated,
      saveName: r.saveName,
      saveOwnerName: saveOwnerNameMap.get(r.saveOwnerUserId) ?? null,
      saveLastActive: formatTime(r.saveLastActive),
    })
  }
  return result
}

export function getCommentsBySaveId(ctx: RequestCtx, saveId: number, skip: number, take: number): SaveCommentDto[] {
  const rows = ctx.db.select({
    c: saveComments,
    authorName: users.Name,
  }).from(saveComments)
    .innerJoin(users, eq(saveComments.OwnerUserId, users.Id))
    .where(and(eq(saveComments.Deleted, false), eq(saveComments.SaveId, saveId)))
    .orderBy(desc(saveComments.Created))
    .all() as any[]
  take = Math.max(1, Math.min(50, take))
  const sliced = rows.slice(Math.max(0, skip), Math.max(0, skip) + take)
  return sliced.map((r: any) => ({
    id: r.c.Id,
    saveId: r.c.SaveId,
    ownerUserId: r.c.OwnerUserId,
    authorUserName: r.authorName ?? null,
    content: r.c.Content,
    type: r.c.Type,
    created: formatTime(r.c.Created),
    deprecated: !!r.c.Deprecated,
  }))
}
