// 注意：本文件中的 /api/*、/sudo/*、/dev/*、/collab/snapshot、/proxy/* 等路由属于上游 AARC 兼容接口，
// 路径、HTTP 方法与响应结构已冻结（清单见 src/compat/upstreamRoutes.ts，由 tests/upstreamCompat.test.ts 校验）。
// 本项目新增接口请使用 /maarc/* 等独立前缀，不要挂到冻结路径下。
import fs from 'node:fs'
import { Elysia } from 'elysia'
import { gunzipSync } from 'node:zlib'
import { and, eq } from 'drizzle-orm'
import { saves, users } from '../db/schema'
import { getRequestCtx, type RequestCtx } from '../lib/context'
import { jsonText } from '../lib/http'
import { RqEx } from '../lib/errors'
import { bodyToPlainObject, getBool, getFile, getInt, getOptStr, getStr } from '../lib/query'
import {
  addSaveToFolder, addComment, deleteComment, getAllWarns, getCommentsBySaveId, getFolderIdsOfSave,
  getFolderInfo, getFolderPath, getMyFolders, getAllMyFolders, getSaveIdsInFolder, getSavesInFolder,
  moveFolder, moveSaveToFolder, rearrangeFolders, rearrangeSavesInFolder, removeFolder, removeSaveFromFolder,
  setCommentDeprecated, updateFolder, createFolder,
} from '../services/folders'
import {
  checkFor, calculateForBool,
} from '../services/authGrants'
import {
  createSave, enrichComment, enrichFavStatus, enrichPrivilege, enrichSaveMini, enrichUserName,
  forkSave, getMyDeletedSaves, getMySaves, getNewestSaves, getSaveDiffs, getSavesByIds, heartbeat,
  heartbeatRelease, kickSave, loadSaveData, loadSaveInfo, loadSaveStatus, notifyCacheUpdated,
  permanentRemoveSave, removeSave, restoreSave, searchSaves, updateSaveData, updateSaveDataAndDiff,
  updateSaveInfo, publicSaveList, toPublicSaveDto,
} from '../services/saves'
import { updateCurrentUserLastActive } from '../services/users'
import { newestSavesCache } from '../services/cache'
import {
  saveBackupFileService, saveMiniatureFileService, saveSvgFileService,
} from '../services/files'
import {
  AuthGrantOn, AuthGrantTypeOfSave, SaveCommentType, SavePreflightStatus, UserType,
  type SaveBackupInfo, type SaveCommentDto, type SaveDiffDto, type SaveDto, type SaveFolderDto,
  type SaveFolderPathItem, type SaveListPage, type SavePreflightResponse, type SaveWarnDto,
} from '../types'

function mergeParams(body: any, query: any) {
  const b = bodyToPlainObject(body)
  return { ...(query && typeof query === 'object' ? query : {}), ...(b && typeof b === 'object' && !Array.isArray(b) ? b : {}) }
}

function parseCommentType(v: any): SaveCommentType {
  if (typeof v === 'number') return v as SaveCommentType
  if (typeof v === 'string') {
    const n = Number(v)
    if (Number.isFinite(n)) return n as SaveCommentType
    const lower = v.toLowerCase()
    if (lower === 'rule') return SaveCommentType.Rule
    if (lower === 'warn') return SaveCommentType.Warn
    return SaveCommentType.Regular
  }
  return SaveCommentType.Regular
}

function requireLogin(ctx: RequestCtx) {
  ctx.requireLogin()
}

function isOwner(ctx: RequestCtx, saveId: number): boolean {
  if (ctx.uid === 0) throw new RqEx('请登录')
  const row = ctx.db.select({ ownerUserId: saves.OwnerUserId }).from(saves)
    .where(eq(saves.Id, saveId)).get() as any
  return (row?.ownerUserId ?? 0) === ctx.uid
}

function ensureOwner(ctx: RequestCtx, saveId: number) {
  if (!isOwner(ctx, saveId)) throw new RqEx('非本存档所有者')
}

async function saveDataToDbAndBackup(
  ctx: RequestCtx,
  id: number,
  data: string,
  staCount: number,
  lineCount: number,
  enforce: boolean,
  mustBackup = false,
): Promise<boolean> {
  const owner = isOwner(ctx, id)
  if (!owner && enforce) throw new RqEx('非本存档所有者')
  if (!data || !data.trim()) throw new RqEx('数据为空')
  let parsed: any
  try {
    parsed = JSON.parse(data)
  } catch {
    throw new RqEx('数据异常，请重试')
  }
  if (owner) {
    updateSaveData(ctx, id, data, staCount, lineCount, enforce)
  } else {
    checkFor(ctx, AuthGrantOn.Save, id, AuthGrantTypeOfSave.Edit, false)
    updateSaveDataAndDiff(ctx, id, data, parsed, staCount, lineCount)
  }
  updateCurrentUserLastActive(ctx)
  try {
    const shouldForceBackup = mustBackup && owner && ctx.isMember
    saveBackupFileService.Write(data, id, shouldForceBackup)
  } catch (e) {
    console.error(`${id}号画布备份失败，长度${data.length}`, e)
  }
  notifyCacheUpdated(ctx, id)
  return true
}

async function readUploadFile(body: any, key: string): Promise<{ file: File | null; bodyObj: any }> {
  let bodyObj = body
  if (bodyObj instanceof FormData) {
    const obj: any = {}
    for (const [k, v] of bodyObj.entries()) obj[k] = v
    bodyObj = obj
  }
  let f = await getFile(bodyObj, key)
  if (!f) f = await getFile(bodyObj, 'data')
  return { file: f, bodyObj }
}

export const saveRoutes = new Elysia()
  // ---------------- SaveController ----------------
  .get('/api/save/getNewestSaves', ({ request }): SaveDto[] => {
    const ctx = getRequestCtx(request)
    const cachedIds = newestCacheIds(false)
    const list = getNewestSaves(ctx, false, cachedIds)
    enrichSaveMini(list)
    enrichUserName(ctx, list)
    enrichPrivilege(ctx, list)
    enrichComment(ctx, list)
    enrichFavStatus(ctx, list)
    return publicSaveList(list)
  })
  .get('/api/save/getNewestSavesAudit', ({ request }): SaveDto[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Admin)
    const cachedIds = newestCacheIds(true)
    const list = getNewestSaves(ctx, true, cachedIds)
    enrichSaveMini(list)
    enrichUserName(ctx, list)
    enrichPrivilege(ctx, list)
    enrichFavStatus(ctx, list)
    return publicSaveList(list)
  })
  .get('/api/save/getMySaves', ({ request, query }): SaveListPage => {
    const ctx = getRequestCtx(request)
    const uid = getInt(query, 'uid', 0)
    let skip = getInt(query, 'skip', 0)
    let take = getInt(query, 'take', 30)
    if (take < 1) take = 1
    if (take > 30) take = 30
    if (skip < 0) skip = 0
    const page = getMySaves(ctx, uid, skip, take)
    // getMySaves 返回的是已 strip 的 SaveDto，需要重新处理 enrich（类型上仍是内部字段存在）
    const list = page.saves as any[]
    enrichSaveMini(list)
    enrichUserName(ctx, list, true)
    enrichPrivilege(ctx, list, true)
    enrichComment(ctx, list)
    enrichFavStatus(ctx, list)
    return page
  })
  .get('/api/save/getMyDeletedSaves', ({ request }): SaveDto[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const list = getMyDeletedSaves(ctx)
    enrichSaveMini(list)
    enrichUserName(ctx, list, true)
    return publicSaveList(list)
  })
  .get('/api/save/search', ({ request, query }): SaveDto[] => {
    const ctx = getRequestCtx(request)
    const search = getOptStr(query, 'search') ?? ''
    if (!search || !search.trim()) return []
    const orderBy = getOptStr(query, 'orderBy') ?? ''
    const pageIdx = getInt(query, 'pageIdx', 0)
    const list = searchSaves(ctx, search, orderBy, pageIdx)
    enrichSaveMini(list)
    enrichUserName(ctx, list)
    enrichPrivilege(ctx, list, true)
    enrichComment(ctx, list)
    enrichFavStatus(ctx, list)
    return publicSaveList(list)
  })
  .post('/api/save/add', ({ request, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const id = createSave(ctx, body ?? {})
    updateCurrentUserLastActive(ctx)
    notifyCacheUpdated(ctx, id)
    return true
  })
  .post('/api/save/fork', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    checkFor(ctx, AuthGrantOn.Save, id, AuthGrantTypeOfSave.Fork, false)
    const newId = forkSave(ctx, id)
    updateCurrentUserLastActive(ctx)
    notifyCacheUpdated(ctx, newId)
    return true
  })
  .post('/api/save/updateInfo', ({ request, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const b: any = body ?? {}
    const id = Number(b.id ?? 0)
    ensureOwner(ctx, id)
    updateSaveInfo(ctx, b)
    updateCurrentUserLastActive(ctx)
    return true
  })
  .post('/api/save/updateData', async ({ request, query, body }): Promise<boolean> => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const { bodyObj } = await readUploadFile(body, '__none__')
    const p = mergeParams(bodyObj, query)
    const id = getInt(p, 'id')
    const enforce = getBool(p, 'enforce', false)
    const data = getStr(p, 'data') ?? ''
    const staCount = getInt(p, 'staCount', 0)
    const lineCount = getInt(p, 'lineCount', 0)
    const mustBackup = getBool(p, 'mustBackup', false)
    return await saveDataToDbAndBackup(ctx, id, data, staCount, lineCount, enforce, mustBackup)
  })
  .post('/api/save/updateDataCompressed', async ({ request, query, body }): Promise<boolean> => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const { file, bodyObj } = await readUploadFile(body, 'dataCompressed')
    if (!file) throw new RqEx('上传失败')
    const p = mergeParams(bodyObj, query)
    const id = getInt(p, 'id')
    const staCount = getInt(p, 'staCount', 0)
    const lineCount = getInt(p, 'lineCount', 0)
    const mustBackup = getBool(p, 'mustBackup', false)
    const compressed = new Uint8Array(await file.arrayBuffer())
    const data = gunzipSync(compressed).toString('utf8')
    return await saveDataToDbAndBackup(ctx, id, data, staCount, lineCount, false, mustBackup)
  })
  .post('/api/save/updateMiniature', async ({ request, query, body }): Promise<boolean> => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const { file, bodyObj } = await readUploadFile(body, 'mini')
    if (!file) throw new RqEx('上传失败')
    const p = mergeParams(bodyObj, query)
    const id = getInt(p, 'id')
    const bytes = new Uint8Array(await file.arrayBuffer())
    saveMiniatureFileService.Write(bytes, id)
    return true
  })
  .post('/api/save/loadInfo', ({ request, query, body }): SaveDto => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    checkFor(ctx, AuthGrantOn.Save, id, AuthGrantTypeOfSave.View, true)
    return toPublicSaveDto(loadSaveInfo(ctx, id))
  })
  .post('/api/save/loadStatus', ({ request, query, body }): SaveDto => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    const needComments = getBool(p, 'needComments', false)
    const data = loadSaveStatus(ctx, id)
    const list = [data] as any[]
    enrichPrivilege(ctx, list)
    enrichFavStatus(ctx, list)
    if (needComments) enrichComment(ctx, list)
    return toPublicSaveDto(data)
  })
  .post('/api/save/loadData', ({ request, query, body }): Response => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    const forEdit = getBool(p, 'forEdit', false)
    checkFor(ctx, AuthGrantOn.Save, id, AuthGrantTypeOfSave.View, true)
    if (forEdit) checkFor(ctx, AuthGrantOn.Save, id, AuthGrantTypeOfSave.Edit, false)
    return jsonText(loadSaveData(ctx, id, forEdit))
  })
  .delete('/api/save/remove', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    ensureOwner(ctx, id)
    removeSave(ctx, id)
    updateCurrentUserLastActive(ctx)
    return true
  })
  .post('/api/save/restore', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    ensureOwner(ctx, id)
    restoreSave(ctx, id)
    updateCurrentUserLastActive(ctx)
    return true
  })
  .delete('/api/save/permanentRemove', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    ensureOwner(ctx, id)
    permanentRemoveSave(ctx, id)
    updateCurrentUserLastActive(ctx)
    return true
  })
  .get('/api/save/heartbeatRenewal', ({ request, query }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    heartbeat(ctx, getInt(query, 'id'), 'Renewal')
    return true
  })
  .get('/api/save/heartbeatRelease', ({ request, query }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    heartbeatRelease(ctx, getInt(query, 'id'))
    return true
  })
  .post('/api/save/kick', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    ensureOwner(ctx, id)
    kickSave(ctx, id)
    return true
  })
  .get('/api/save/getBackupList', ({ request, query }): SaveBackupInfo[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    const id = getInt(query, 'id')
    checkFor(ctx, AuthGrantOn.Save, id, AuthGrantTypeOfSave.View, true)
    return saveBackupFileService.GetBackupList(id)
  })
  .get('/api/save/downloadBackup', ({ request, query }): Response => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    const id = getInt(query, 'id')
    const fileName = getStr(query, 'fileName') ?? ''
    checkFor(ctx, AuthGrantOn.Save, id, AuthGrantTypeOfSave.View, true)
    const res = saveBackupFileService.GetBackupFile(id, fileName)
    if (!res.filePath) throw new RqEx('文件不存在')
    const bytes = new Uint8Array(fs.readFileSync(res.filePath))
    const encoded = encodeURIComponent(res.fileName ?? fileName)
    return new Response(bytes, {
      headers: {
        'content-type': 'application/octet-stream',
        'content-disposition': `attachment; filename=${encoded}`,
      },
    })
  })
  .post('/api/save/applyBackup', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    const p = mergeParams(body, query)
    const id = getInt(p, 'id')
    const fileName = getStr(p, 'fileName') ?? ''
    const makeABackupBeforeApply = getBool(p, 'makeABackupBeforeApply', false)
    ensureOwner(ctx, id)
    ctx.db.transaction((tx: any) => {
      const txCtx: RequestCtx = { ...ctx, db: tx }
      let originalData: string | null = null
      if (makeABackupBeforeApply) originalData = loadSaveData(txCtx, id, true)
      const backupJson = saveBackupFileService.GetBackupFileAndDecompress(id, fileName)
      updateSaveData(txCtx, id, backupJson, 0, 0, true)
      if (originalData !== null) saveBackupFileService.Write(originalData, id, true)
    })
    notifyCacheUpdated(ctx, id)
    return true
  })
  .get('/api/save/preflight', ({ request, query }): SavePreflightResponse => {
    const ctx = getRequestCtx(request)
    const id = getInt(query, 'id')
    const res: SavePreflightResponse = {
      status: SavePreflightStatus.NotFound,
      ownerUserId: 0,
      ownerName: null,
      editingByUserId: 0,
      editingByUserName: null,
      collabRoomActive: false,
    }
    const owner = ctx.db.select({ id: users.Id, name: users.Name }).from(saves)
      .innerJoin(users, eq(saves.OwnerUserId, users.Id))
      .where(and(eq(saves.Deleted, false), eq(users.Deleted, false), eq(saves.Id, id))).get() as any
    if (!owner) {
      res.status = SavePreflightStatus.NotFound
      return res
    }
    res.ownerUserId = owner.id
    res.ownerName = owner.name
    const viewable = calculateForBool(ctx, AuthGrantOn.Save, [id], AuthGrantTypeOfSave.View, true)[0] ?? true
    if (!viewable) {
      res.status = SavePreflightStatus.ViewBlocked
      return res
    }
    const editable = calculateForBool(ctx, AuthGrantOn.Save, [id], AuthGrantTypeOfSave.Edit, false)[0] ?? false
    if (!editable) {
      res.status = SavePreflightStatus.ViewOnly
      return res
    }
    const status = loadSaveStatus(ctx, id)
    res.collabRoomActive = status.collabEnabled
    if (status.editingByUserId > 0 && status.editingByUserId !== ctx.uid) {
      const list = [status] as any[]
      enrichUserName(ctx, list)
      res.status = SavePreflightStatus.Occupied
      res.editingByUserId = status.editingByUserId
      res.editingByUserName = status.editingByUserName
      return res
    }
    res.status = SavePreflightStatus.Editable
    return res
  })
  .get('/api/save/getDiffs', ({ request, query }): SaveDiffDto[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    const saveId = getInt(query, 'saveId', 0)
    const userId = getInt(query, 'userId', 0)
    const skip = getInt(query, 'skip', 0)
    const take = getInt(query, 'take', 10)
    return getSaveDiffs(ctx, saveId, userId, skip, take)
  })

  // ---------------- SaveFolderController ----------------
  .get('/api/saveFolder/getMyFolders', ({ request, query }): SaveFolderDto[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    const parentFolderId = getInt(query, 'parentFolderId', 0)
    const orderBy = getOptStr(query, 'orderBy') ?? 'custom'
    return getMyFolders(ctx, parentFolderId === 0 ? null : parentFolderId, orderBy)
  })
  .get('/api/saveFolder/getAllMyFolders', ({ request }): SaveFolderDto[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    return getAllMyFolders(ctx)
  })
  .post('/api/saveFolder/create', ({ request, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    return createFolder(ctx, body ?? {})
  })
  .post('/api/saveFolder/update', ({ request, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    return updateFolder(ctx, body ?? {})
  })
  .post('/api/saveFolder/move', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    return moveFolder(ctx, getInt(p, 'id'), getInt(p, 'targetParentFolderId'))
  })
  .post('/api/saveFolder/rearrange', ({ request, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const order = Array.isArray(body) ? body.map(Number) : []
    return rearrangeFolders(ctx, order)
  })
  .delete('/api/saveFolder/remove', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    return removeFolder(ctx, getInt(p, 'id'))
  })
  .post('/api/saveFolder/addSaveToFolder', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    return addSaveToFolder(ctx, getInt(p, 'saveId'), getInt(p, 'folderId'))
  })
  .post('/api/saveFolder/removeSaveFromFolder', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    return removeSaveFromFolder(ctx, getInt(p, 'saveId'), getInt(p, 'folderId'))
  })
  .post('/api/saveFolder/moveSaveToFolder', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    return moveSaveToFolder(ctx, getInt(p, 'saveId'), getInt(p, 'fromFolderId'), getInt(p, 'toFolderId'))
  })
  .post('/api/saveFolder/rearrangeSavesInFolder', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const saveOrder = Array.isArray(body) ? body.map(Number) : []
    return rearrangeSavesInFolder(ctx, getInt(query, 'folderId'), saveOrder)
  })
  .get('/api/saveFolder/getSaveIdsInFolder', ({ request, query }): number[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    return getSaveIdsInFolder(ctx, getInt(query, 'folderId'))
  })
  .get('/api/saveFolder/getFolderIdsOfSave', ({ request, query }): number[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    return getFolderIdsOfSave(ctx, getInt(query, 'saveId'))
  })
  .get('/api/saveFolder/getPath', ({ request, query }): SaveFolderPathItem[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    return getFolderPath(ctx, getInt(query, 'folderId'))
  })
  .get('/api/saveFolder/getFolderInfo', ({ request, query }): SaveFolderDto | null => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    return getFolderInfo(ctx, getInt(query, 'folderId'))
  })
  .get('/api/saveFolder/getSavesInFolder', ({ request, query }): SaveDto[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    const orderBy = getOptStr(query, 'orderBy') ?? 'custom'
    const list = getSavesInFolder(ctx, getInt(query, 'folderId'), orderBy) as any[]
    enrichSaveMini(list)
    enrichUserName(ctx, list, true)
    enrichPrivilege(ctx, list, true)
    enrichComment(ctx, list)
    enrichFavStatus(ctx, list)
    return publicSaveList(list)
  })

  // ---------------- SaveCommentController ----------------
  .post('/api/saveComment/add', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    const saveId = getInt(p, 'saveId')
    const content = getStr(p, 'content') ?? ''
    const type = parseCommentType(p.type ?? p.Type)
    if (type === SaveCommentType.Warn && !ctx.isAdmin) throw new RqEx('无权操作')
    if (type === SaveCommentType.Rule) {
      const row = ctx.db.select({ ownerUserId: saves.OwnerUserId }).from(saves)
        .where(and(eq(saves.Deleted, false), eq(saves.Id, saveId))).get() as any
      const ownerId = row?.ownerUserId ?? 0
      if (ownerId !== ctx.uid) throw new RqEx('无权操作')
    }
    addComment(ctx, saveId, content, type)
    return true
  })
  .delete('/api/saveComment/delete', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    deleteComment(ctx, getInt(p, 'id'))
    return true
  })
  .post('/api/saveComment/setDeprecated', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(body, query)
    setCommentDeprecated(ctx, getInt(p, 'id'))
    return true
  })
  .get('/api/saveComment/get', ({ request, query }): SaveCommentDto[] => {
    const ctx = getRequestCtx(request)
    const saveId = getInt(query, 'saveId')
    const skip = getInt(query, 'skip', 0)
    const take = getInt(query, 'take', 50)
    return getCommentsBySaveId(ctx, saveId, skip, take)
  })
  .get('/api/saveComment/getAllWarns', ({ request, query }): SaveWarnDto[] => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    const mineOnly = getBool(query, 'mineOnly', true)
    return getAllWarns(ctx, mineOnly)
  })

  // ---------------- SaveRecommendController ----------------
  .get('/api/saveRecommend/get', ({ request, query }): SaveDto[] => {
    const ctx = getRequestCtx(request)
    let count = getInt(query, 'count', 5)
    if (count < 1) count = 1
    if (count > 20) count = 20
    const latestPoolSize = 300
    const rows = ctx.db.select({ save: saves }).from(saves)
      .innerJoin(users, eq(saves.OwnerUserId, users.Id))
      .where(and(eq(saves.Deleted, false), eq(users.Deleted, false)))
      .all() as Array<{ save: any }>
    const latestSaves = rows.map(r => r.save)
      .sort((a, b) => new Date(b.LastActive).getTime() - new Date(a.LastActive).getTime())
      .slice(0, latestPoolSize)
    if (latestSaves.length === 0) return []
    const latestIds = latestSaves.map(x => x.Id)
    const accessible = calculateForBool(ctx, AuthGrantOn.Save, latestIds, AuthGrantTypeOfSave.Edit, false)
    const allowedIds = latestSaves.filter((_, i) => accessible[i]).map(x => x.Id)
    if (allowedIds.length === 0) return []
    for (let i = allowedIds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[allowedIds[i], allowedIds[j]] = [allowedIds[j], allowedIds[i]]
    }
    const selectedIds = allowedIds.slice(0, count)
    const saveList = getSavesByIds(ctx, selectedIds)
    const saveDtoList = publicSaveList(saveList)
    enrichSaveMini(saveDtoList)
    enrichUserName(ctx, saveDtoList)
    enrichPrivilege(ctx, saveDtoList)
    enrichComment(ctx, saveDtoList)
    enrichFavStatus(ctx, saveDtoList)
    return saveDtoList
  })

  // ---------------- SaveSvgController ----------------
  .post('/api/saveSvg/upload', async ({ request, query, body }): Promise<boolean> => {
    const ctx = getRequestCtx(request)
    requireLogin(ctx)
    ctx.userCheck(UserType.Tourist)
    const { file, bodyObj } = await readUploadFile(body, 'svg')
    if (!file || file.size === 0) throw new RqEx('请上传SVG文件')
    const p = mergeParams(bodyObj, query)
    const saveId = getInt(p, 'saveId')
    const uid = ctx.uid
    const isOwnerRow = ctx.db.select({ id: saves.Id }).from(saves)
      .where(and(eq(saves.Deleted, false), eq(saves.Id, saveId), eq(saves.OwnerUserId, uid))).get()
    if (!isOwnerRow) checkFor(ctx, AuthGrantOn.Save, saveId, AuthGrantTypeOfSave.Edit, false)
    const bytes = new Uint8Array(await file.arrayBuffer())
    saveSvgFileService.Write(bytes, saveId)
    return true
  })

function newestCacheIds(forAuditor: boolean): number[] | null {
  return newestSavesCache.GetNewestSaveIds(forAuditor)
}
