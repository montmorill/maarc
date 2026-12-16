// 注意：本文件中的 /api/*、/sudo/*、/dev/*、/collab/snapshot、/proxy/* 等路由属于上游 AARC 兼容接口，
// 路径、HTTP 方法与响应结构已冻结（清单见 src/compat/upstreamRoutes.ts，由 tests/upstreamCompat.test.ts 校验）。
// 本项目新增接口请使用 /m/* 等独立前缀，不要挂到冻结路径下。
import fs from 'node:fs'
import { Elysia } from 'elysia'
import { and, eq } from 'drizzle-orm'
import { authGrants, userFiles, users } from '../db/schema'
import { getRequestCtx } from '../lib/context'
import { RqEx } from '../lib/errors'
import { getFile, getInt, getOptInt, getOptStr, getStr } from '../lib/query'
import { calculateForBool } from '../services/authGrants'
import {
  favoriteAdd, favoriteDeleteGroup, favoriteGetByTypeAndObjectId, favoriteGetGroups,
  favoriteGetSaveIds, favoriteGetUserFileFavoriteIds, favoriteRemove, favoriteRenameGroup,
  favoriteSetGroups, userFileAdd, userFileDelete, userFileEdit, userFileFindExisting,
  userFileGetContentInfo, userFileGetPrefixes, userFileGetUserFiles, userFileGetUserFileDtosByIds,
  userFileOverwrite, userFileSearchAccessible,
} from '../services/filesRepo'
import {
  enrichComment, enrichFavStatus, enrichPrivilege, enrichSaveMini, enrichUserName,
  getSavesByIds, publicSaveList,
} from '../services/saves'
import { clientAppService, userFileService } from '../services/files'
import { contentTypeByExt, serveFile } from '../lib/fileResponse'
import {
  AuthGrantOn, AuthGrantTypeOfUserFile, UserFavoriteType, UserFileType, UserType,
  type ClientArtifactInfo, type GroupWithStatus, type UserFavoriteSavesDto,
  type UserFavoriteStatusDto,
} from '../types'
import type { UserFileDto } from '../types'

function mergeParams(body: any, query: any) {
  return { ...(query && typeof query === 'object' ? query : {}), ...(body && typeof body === 'object' && !Array.isArray(body) ? body : {}) }
}

function parseUserFileType(v: any): UserFileType {
  if (typeof v === 'number') return v as UserFileType
  if (typeof v === 'string') {
    const n = Number(v)
    if (Number.isFinite(n)) return n as UserFileType
    const lower = v.toLowerCase()
    if (lower === 'icon') return UserFileType.Icon
    if (lower === 'linestyle') return UserFileType.LineStyle
    if (lower === 'colorset') return UserFileType.ColorSet
  }
  return UserFileType.Icon
}

function parseFavoriteType(v: any): UserFavoriteType {
  if (typeof v === 'number') return v as UserFavoriteType
  if (typeof v === 'string') {
    const n = Number(v)
    if (Number.isFinite(n)) return n as UserFavoriteType
    const lower = v.toLowerCase()
    if (lower === 'save') return UserFavoriteType.Save
    if (lower === 'savefolder') return UserFavoriteType.SaveFolder
    if (lower === 'user') return UserFavoriteType.User
    if (lower === 'userfile') return UserFavoriteType.UserFile
  }
  return UserFavoriteType.Save
}

function toBodyObject(body: any): any {
  if (body instanceof FormData) {
    const obj: any = {}
    for (const [k, v] of body.entries()) {
      if (k in obj) {
        obj[k] = Array.isArray(obj[k]) ? [...obj[k], v] : [obj[k], v]
      } else {
        obj[k] = v
      }
    }
    return obj
  }
  return body ?? {}
}

function parseGroups(p: any, body: any): string[] {
  // 支持 JSON body {groups:[...]}、数组 body、或表单中重复的 groups 字段/JSON 字符串
  if (body && typeof body === 'object' && !Array.isArray(body) && !(body instanceof FormData)) {
    if (Array.isArray((body as any).groups)) return (body as any).groups.map(String)
  }
  if (Array.isArray(body)) return body.map(String)
  const raw = p.groups
  if (Array.isArray(raw)) return raw.map(String)
  if (typeof raw === 'string') {
    if (raw.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) return parsed.map(String)
      } catch { /* ignore */ }
    }
    return raw === '' ? [] : [raw]
  }
  return []
}

export const fileRoutes = new Elysia()
  // ---------------- UserFileController ----------------
  .post('/api/userFile/upload', async ({ request, query, body }): Promise<boolean> => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Member)
    const bodyObj = toBodyObject(body)
    const p = mergeParams(bodyObj, query)
    const file = await getFile(bodyObj, 'userFile')
    const thumb = await getFile(bodyObj, 'userFileThumb')
    const displayName = getOptStr(p, 'displayName')
    const intro = getOptStr(p, 'intro')
    const type = parseUserFileType(p.type)
    const overwriteId = getOptInt(p, 'overwriteId')
    if (file) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const thumbBytes = thumb ? new Uint8Array(await thumb.arrayBuffer()) : null
      if (overwriteId != null) {
        userFileOverwrite(ctx, overwriteId, bytes, file.name, thumbBytes, intro)
      } else {
        userFileAdd(ctx, bytes, file.name, thumbBytes, displayName, intro, type)
      }
    } else {
      if (overwriteId != null) throw new RqEx('上传失败')
      userFileAdd(ctx, null, null, null, displayName, intro, type)
    }
    return true
  })
  .get('/api/userFile/findExisting', ({ request, query }): UserFileDto | null => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Member)
    const displayName = getStr(query, 'displayName') ?? ''
    const type = parseUserFileType(query.type)
    return userFileFindExisting(ctx, displayName, type)
  })
  .post('/api/userFile/edit', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Member)
    const p = mergeParams(toBodyObject(body), query)
    return userFileEdit(ctx, getInt(p, 'id'), getOptStr(p, 'displayName'), getOptStr(p, 'intro'))
  })
  .delete('/api/userFile/delete', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Member)
    const p = mergeParams(toBodyObject(body), query)
    return userFileDelete(ctx, getInt(p, 'id'))
  })
  .get('/api/userFile/get', ({ request, query }): UserFileDto[] => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    return userFileGetUserFiles(
      ctx,
      getInt(query, 'skip', 0),
      getInt(query, 'take', 50),
      getOptStr(query, 'search'),
      getOptStr(query, 'orderby'),
    )
  })
  .get('/api/userFile/getPrefixes', ({ request }): string[] => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    return userFileGetPrefixes(ctx)
  })
  .get('/api/userFile/search', ({ request, query }): UserFileDto[] => {
    const ctx = getRequestCtx(request)
    return userFileSearchAccessible(
      ctx,
      getOptStr(query, 'search'),
      getOptStr(query, 'orderby'),
      getInt(query, 'skip', 0),
      getInt(query, 'take', 50),
    )
  })
  .get('/api/userFile/content', ({ request, query }): Response => {
    const ctx = getRequestCtx(request)
    const uniqueName = getStr(query, 'uniqueName') ?? ''
    const info = userFileGetContentInfo(ctx, uniqueName)
    if (!info) return new Response('Not Found', { status: 404 })
    const filePath = userFileService.GetPhysicalPath(info.storeName)
    if (!fs.existsSync(filePath)) return new Response('Not Found', { status: 404 })
    return serveFile(request, filePath, {
      contentType: contentTypeByExt(info.storeName),
      cacheControl: 'no-cache',
      etag: `"${info.storeName}"`,
      lastModified: info.lastActive,
    })
  })

  // ---------------- UserFileRecommendController ----------------
  .get('/api/userFileRecommend/get', ({ request, query }): UserFileDto[] => {
    const ctx = getRequestCtx(request)
    let count = getInt(query, 'count', 5)
    if (count < 1) count = 1
    if (count > 20) count = 20
    const latestPoolSize = 300
    const grants = ctx.db.select().from(authGrants).where(and(
      eq(authGrants.On, AuthGrantOn.UserFile),
      eq(authGrants.Type, AuthGrantTypeOfUserFile.View),
      eq(authGrants.To, 10), // All
      eq(authGrants.Flag, true),
      eq(authGrants.Deleted, false),
    )).all() as any[]
    const grantedFileIds = new Set(grants.filter(g => g.OnId > 0).map(g => g.OnId))
    const grantedOwnerIds = new Set(grants.filter(g => g.UserId > 0).map(g => g.UserId))
    if (grantedFileIds.size === 0 && grantedOwnerIds.size === 0) return []
    const rows = ctx.db.select({ file: userFiles }).from(userFiles)
      .innerJoin(users, eq(userFiles.OwnerUserId, users.Id))
      .where(and(eq(userFiles.Deleted, false), eq(users.Deleted, false)))
      .all() as Array<{ file: any }>
    const latestFiles = rows.map(r => r.file)
      .filter(f => grantedFileIds.has(f.Id) || grantedOwnerIds.has(f.OwnerUserId))
      .sort((a, b) => new Date(b.LastActive).getTime() - new Date(a.LastActive).getTime())
      .slice(0, latestPoolSize)
    if (latestFiles.length === 0) return []
    const latestIds = latestFiles.map(x => x.Id)
    const accessible = calculateForBool(ctx, AuthGrantOn.UserFile, latestIds, AuthGrantTypeOfUserFile.View, false)
    const allowedIds = latestFiles.filter((_, i) => accessible[i]).map(x => x.Id)
    if (allowedIds.length === 0) return []
    for (let i = allowedIds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[allowedIds[i], allowedIds[j]] = [allowedIds[j], allowedIds[i]]
    }
    return userFileGetUserFileDtosByIds(ctx, allowedIds.slice(0, count))
  })

  // ---------------- UserFavoriteController ----------------
  .post('/api/userFavorite/add', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(toBodyObject(body), query)
    favoriteAdd(ctx, parseFavoriteType(p.type), getInt(p, 'objectId'), getOptStr(p, 'group'))
    return true
  })
  .delete('/api/userFavorite/remove', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(toBodyObject(body), query)
    return favoriteRemove(ctx, getInt(p, 'id'))
  })
  .get('/api/userFavorite/isFavorited', ({ request, query }): UserFavoriteStatusDto => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    const type = parseFavoriteType(query.type)
    const objectId = getInt(query, 'objectId', 0)
    const model = favoriteGetByTypeAndObjectId(ctx, type, objectId)
    return { id: model?.Id ?? 0, isFavorited: !!model }
  })
  .get('/api/userFavorite/groups', ({ request, query }): GroupWithStatus[] => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    const type = parseFavoriteType(query.type)
    const objectId = getInt(query, 'objectId', 0)
    return favoriteGetGroups(ctx, type, objectId)
  })
  .get('/api/userFavorite/getSaves', ({ request, query }): UserFavoriteSavesDto => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const type = parseFavoriteType(query.type)
    const group = getOptStr(query, 'group')
    const skip = getInt(query, 'skip', 0)
    let take = getInt(query, 'take', 30)
    if (take > 30) take = 30
    const page = favoriteGetSaveIds(ctx, type, group, skip, take)
    const list = getSavesByIds(ctx, page.ids) as any[]
    enrichSaveMini(list)
    enrichUserName(ctx, list)
    enrichPrivilege(ctx, list, true)
    enrichComment(ctx, list)
    enrichFavStatus(ctx, list)
    return { saves: publicSaveList(list), hasMore: page.hasMore }
  })
  .post('/api/userFavorite/setGroups', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const bodyObj = toBodyObject(body)
    const p = mergeParams(bodyObj, query)
    const groups = parseGroups(p, bodyObj)
    return favoriteSetGroups(ctx, parseFavoriteType(p.type), getInt(p, 'objectId'), groups)
  })
  .post('/api/userFavorite/renameGroup', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(toBodyObject(body), query)
    favoriteRenameGroup(ctx, parseFavoriteType(p.type), getStr(p, 'oldName') ?? '', getStr(p, 'newName') ?? '')
    return true
  })
  .delete('/api/userFavorite/deleteGroup', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const p = mergeParams(toBodyObject(body), query)
    favoriteDeleteGroup(ctx, parseFavoriteType(p.type), getStr(p, 'groupName') ?? '')
    return true
  })
  .get('/api/userFavorite/getUserFiles', ({ request, query }): UserFileDto[] => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Tourist)
    const type = parseFavoriteType(query.type)
    const search = getOptStr(query, 'search')
    const skip = getInt(query, 'skip', 0)
    let take = getInt(query, 'take', 30)
    if (take > 30) take = 30
    const fileTypeRaw = getOptStr(query, 'fileType')
    const fileType = fileTypeRaw ? parseUserFileType(fileTypeRaw) : null
    const ids = favoriteGetUserFileFavoriteIds(ctx, type, search, skip, take, fileType)
    return userFileGetUserFileDtosByIds(ctx, ids)
  })

  // ---------------- ClientAppController ----------------
  .get('/api/clientApp/download', ({ request, query }): Response => {
    const type = getStr(query, 'type') ?? ''
    const info = clientAppService.GetLatest(type)
    if (!info) throw new RqEx('未找到该类型的客户端产物', 404)
    const filePath = clientAppService.GetPhysicalPath(info.fileName)
    if (!fs.existsSync(filePath)) throw new RqEx('客户端产物文件缺失', 404)
    clientAppService.RecordDownload(type)
    const contentTypeMap: Record<string, string> = {
      '.apk': 'application/vnd.android.package-archive',
      '.msi': 'application/x-msi',
      '.zip': 'application/zip',
    }
    return serveFile(request, filePath, {
      contentType: contentTypeByExt(info.fileName, contentTypeMap),
      attachmentFileName: info.fileName,
    })
  })
  .get('/api/clientApp/info', (): ClientArtifactInfo[] => clientAppService.GetInfos())
  .get('/api/clientApp/stats', (): Record<string, number> => clientAppService.GetStats())
  .get('/api/clientApp/latest', ({ query }): ClientArtifactInfo => {
    const type = getStr(query, 'type') ?? ''
    const info = clientAppService.GetLatest(type)
    if (!info) throw new RqEx('未找到该类型的客户端产物', 404)
    return info
  })
