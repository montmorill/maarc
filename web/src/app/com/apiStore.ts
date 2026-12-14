import { treaty } from '@elysiajs/eden'
import type { App } from '@maarc/server'
import { defineStore } from 'pinia'
import { useUniqueComponentsStore } from '@maarc/core/app/globalStores/uniqueComponents'
import { ref } from 'vue'
import {
  ApiException, CanceledError,
  UserFavoriteType, UserFileType,
  type AuthGrant, type ClientArtifactInfo, type CollabSnapshotResult, type CollabSnapshotUpload,
  type GroupWithStatus, type HttpUserInfo, type LoginResponse, type SaveBackupInfo, type SaveCommentDto,
  type SaveDiffDto, type SaveDto, type SaveFolderDto, type SaveFolderPathItem, type SaveListPage,
  type SavePreflightResponse, type SaveWarnDto, type UserDto, type UserDtoSimple, type UserFavoriteSavesDto,
  type UserFavoriteStatusDto, type UserFileDto, type UserHistoryDto, type UserUpdateRequest,
} from './apiTypes'
import type { AllFuncsReturnTypeOptional } from '@/utils/type/AllFuncsReturnTypeOptional'

const jwtTokenStorageKeyLegacy = 'aarcAuthToken'
const jwtTokenStorageKey = 'aarc-authToken'
const timeoutMs = 16 * 1000
export const apiCancelableMs = 4 * 1000
export const apiWaitKeyPrefix = 'api-'

interface FileInfo {
  data: Blob | File
  fileName?: string
}

function toFile(info: FileInfo): File {
  if (info.data instanceof File) return info.data
  return new File([info.data], info.fileName ?? 'file', { type: info.data.type })
}

function cleanBody<T extends Record<string, any>>(obj: T): Partial<T> {
  const res: any = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue
    res[k] = v
  }
  return res
}

export const useApiStore = defineStore('api', () => {
  //旧版兼容性
  const legacyKeyedValue = localStorage.getItem(jwtTokenStorageKeyLegacy)
  if (legacyKeyedValue) {
    localStorage.setItem(jwtTokenStorageKey, legacyKeyedValue)
  }
  localStorage.removeItem(jwtTokenStorageKeyLegacy)

  //初始化时，从localStorage中读取token
  const jwtToken = ref<string | null | undefined>(localStorage.getItem(jwtTokenStorageKey))
  const clearJwtToken = () => {
    jwtToken.value = undefined
    localStorage.removeItem(jwtTokenStorageKey)
  }
  const setJwtToken = (token: string) => {
    jwtToken.value = token
    localStorage.setItem(jwtTokenStorageKey, token)
  }
  const setJwtTokenFromCookie = (cookieName: string = 'token'): boolean => {
    const match = document.cookie.match(
      new RegExp('(?:^|; )' + cookieName.replace(/([.$?*|{}()[\]\\/+^])/g, '\\$1') + '=([^;]*)'),
    )
    const token = match ? decodeURIComponent(match[1]) : undefined
    if (!token) return false
    setJwtToken(token)
    document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`
    return true
  }

  const rawBaseUrl = (import.meta.env.VITE_ApiUrlBase as string | undefined) ?? ''
  const baseUrl = rawBaseUrl
    ? rawBaseUrl.replace(/\/$/, '')
    : (typeof window !== 'undefined' ? window.location.origin : 'http://localhost')

  /** Eden Treaty 客户端：通过 headers 回调动态注入 JWT */
  const eden = treaty<App>(baseUrl, {
    headers: () => (jwtToken.value ? { Authorization: `Bearer ${jwtToken.value}` } : {}),
    parseDate: false,
  })

  const { showPop, showWait } = useUniqueComponentsStore()

  const userAbortReason = 'http用户取消'
  let activeAbortCs: AbortController[] = []
  function cleanAbortControllers() {
    activeAbortCs = activeAbortCs.filter(x => !x.signal.aborted)
  }
  function abortAll() {
    activeAbortCs.forEach(x => x.abort(userAbortReason))
    activeAbortCs = []
  }

  function isNetworkErrorResult(res: any): boolean {
    return res?.status === 503 && res?.error?.value instanceof Error
  }

  /**
   * 统一执行一次 Eden 调用：
   * - 注入 AbortSignal（超时/用户取消）
   * - 将 Eden 的 error 结果转为 ApiException（保留 status/response 供上层处理）
   */
  async function run<T>(exec: (opts: { fetch: { signal: AbortSignal } }) => Promise<any>): Promise<T> {
    const abortC = new AbortController()
    activeAbortCs.push(abortC)
    const timer = globalThis.setTimeout(() => abortC.abort('http超时取消'), timeoutMs)
    try {
      const res = await exec({ fetch: { signal: abortC.signal } })
      if (abortC.signal.aborted) {
        throw new CanceledError(abortC.signal, String(abortC.signal.reason ?? 'aborted'))
      }
      if (res.error) {
        if (isNetworkErrorResult(res)) throw res.error.value
        throw new ApiException(res.status ?? 500, res.error)
      }
      return res.data as T
    } catch (e) {
      if (e instanceof ApiException || e instanceof CanceledError) throw e
      if (abortC.signal.aborted) {
        throw new CanceledError(abortC.signal, String(abortC.signal.reason ?? 'aborted'))
      }
      throw e
    } finally {
      globalThis.clearTimeout(timer)
      cleanAbortControllers()
    }
  }

  const get = <T>(exec: (opts: { fetch: { signal: AbortSignal } }) => Promise<any>) => run<T>(exec)
  const post = <T>(exec: (opts: { fetch: { signal: AbortSignal } }) => Promise<any>) => run<T>(exec)

  // ---------------- 各 Controller 客户端 ----------------
  const sudoClient = {
    initAdmin: (userName?: string, masterKey?: string) =>
      post<string>(o => eden.sudo.initAdmin.post({ userName, masterKey }, o)),
    initUsersFromCsv: (csv?: string, masterKey?: string) =>
      post<string>(o => eden.sudo.initUsersFromCsv.post({ csv, masterKey }, o)),
    runBackupCleanup: (masterKey?: string) =>
      post<string>(o => eden.sudo.runBackupCleanup.post({ masterKey }, o)),
    migrateDb: (masterKey?: string) =>
      post<string>(o => eden.sudo.migrateDb.post({ masterKey }, o)),
    removeAllPublicSaveEditAuthGrants: (masterKey?: string) =>
      post<string>(o => eden.sudo.removeAllPublicSaveEditAuthGrants.post({ masterKey }, o)),
    unbindEmail: (email?: string, masterKey?: string) =>
      post<string>(o => eden.sudo.unbindEmail.post({ email, masterKey }, o)),
    getMaxSaveId: (masterKey?: string) =>
      post<string>(o => eden.sudo.getMaxSaveId.post({ masterKey }, o)),
    setUserAsAdmin: (userId?: number, masterKey?: string) =>
      post<string>(o => eden.sudo.setUserAsAdmin.post({ userId, masterKey }, o)),
  }

  const authClient = {
    login: (username?: string, password?: string, expireHrs?: number) =>
      post<LoginResponse>(o => eden.api.auth.login.post({ username, password, expireHrs }, o)),
    info: () => get<HttpUserInfo>(o => eden.api.auth.info.get(o)),
  }

  const userClient = {
    index: (search?: string, orderby?: string, exact?: boolean) =>
      get<UserDto[]>(o => eden.api.user.index.get({ query: { search, orderby, exact }, ...o })),
    loadHistory: (
      targetUserId?: number, operatorUserId?: number, type?: number, comment?: string, skip?: number, targetUserType?: number | null,
    ) => get<UserHistoryDto[]>(o => eden.api.user.loadHistory.get({
      query: { targetUserId, operatorUserId, type, comment, skip, targetUserType }, ...o,
    })),
    quickSearch: (search?: string) =>
      get<UserDtoSimple[]>(o => eden.api.user.quickSearch.get({ query: { search }, ...o })),
    quickDisplay: (ids: number[]) =>
      post<UserDtoSimple[]>(o => eden.api.user.quickDisplay.post(ids, o)),
    add: (userName?: string, password?: string, turnstileToken?: string) =>
      post<boolean>(o => eden.api.user.add.post({ userName, password, turnstileToken }, o)),
    update: (request: UserUpdateRequest) =>
      post<boolean>(o => eden.api.user.update.post(request, o)),
    changeCredit: (userId?: number, creditDelta?: number, comment?: string) =>
      post<boolean>(o => eden.api.user.changeCredit.post({ userId, creditDelta, comment }, o)),
    getCredit: (userId: number) =>
      get<number>(o => eden.api.user.getCredit.get({ query: { userId }, ...o })),
    getInfo: (id: number) =>
      get<UserDto>(o => eden.api.user.getInfo.get({ query: { id }, ...o })),
    remove: (id: number) =>
      post<boolean>(o => eden.api.user.remove.delete(undefined, { query: { id }, ...o })),
    requestBindEmail: (email: string) =>
      post<boolean>(o => eden.api.user.requestBindEmail.post({ email }, o)),
    confirmBindEmail: (code: string, email: string) =>
      post<boolean>(o => eden.api.user.confirmBindEmail.post({ code, email }, o)),
    myMaskedEmail: () =>
      get<string | null>(o => eden.api.user.myMaskedEmail.get(o)),
    getPasswordResetQuestion: (email: string) =>
      get<string>(o => eden.api.user.getPasswordResetQuestion.get({ query: { email }, ...o })),
    myPasswordResetQuestion: () =>
      get<string | null>(o => eden.api.user.myPasswordResetQuestion.get(o)),
    setPasswordResetQA: (question?: string, answer?: string) =>
      post<boolean>(o => eden.api.user.setPasswordResetQA.post({ question, answer }, o)),
    requestPasswordReset: (email: string, answer: string) =>
      post<boolean>(o => eden.api.user.requestPasswordReset.post({ email, answer }, o)),
    confirmPasswordReset: (email: string, code: string, newPassword: string) =>
      post<boolean>(o => eden.api.user.confirmPasswordReset.post({ email, code, newPassword }, o)),
    upgradeToMember: () =>
      post<boolean>(o => eden.api.user.upgradeToMember.post({}, o)),
  }

  const authGrantClient = {
    load: (on: number, onId: number, type: number) =>
      get<AuthGrant[]>(o => eden.api.authGrant.load.get({ query: { on, onId, type }, ...o })),
    create: (item: AuthGrant) =>
      post<boolean>(o => eden.api.authGrant.create.post(item, o)),
    setPriorities: (on: number, onId: number, type: number, ids: number[]) =>
      post<boolean>(o => eden.api.authGrant.setPriorities.post(ids, { query: { on, onId, type }, ...o })),
    remove: (item: AuthGrant) =>
      post<boolean>(o => eden.api.authGrant.remove.delete(item, o)),
  }

  const saveClient = {
    getNewestSaves: () =>
      get<SaveDto[]>(o => eden.api.save.getNewestSaves.get(o)),
    getNewestSavesAudit: () =>
      get<SaveDto[]>(o => eden.api.save.getNewestSavesAudit.get(o)),
    getMySaves: (uid?: number, skip?: number, take?: number) =>
      get<SaveListPage>(o => eden.api.save.getMySaves.get({ query: { uid, skip, take }, ...o })),
    getMyDeletedSaves: () =>
      get<SaveDto[]>(o => eden.api.save.getMyDeletedSaves.get(o)),
    search: (search: string, orderBy: string, pageIdx: number) =>
      get<SaveDto[]>(o => eden.api.save.search.get({ query: { search, orderBy, pageIdx }, ...o })),
    add: (dto: SaveDto) =>
      post<boolean>(o => eden.api.save.add.post(dto, o)),
    fork: (id?: number) =>
      post<boolean>(o => eden.api.save.fork.post({ id }, o)),
    updateInfo: (dto: SaveDto) =>
      post<boolean>(o => eden.api.save.updateInfo.post(dto, o)),
    updateData: (id: number, enforce: boolean, data: string, staCount: number, lineCount: number, mustBackup: boolean) =>
      post<boolean>(o => eden.api.save.updateData.post({ id, enforce, data, staCount, lineCount, mustBackup }, o)),
    updateDataCompressed: (id: number, file: FileInfo, staCount: number, lineCount: number, mustBackup: boolean) =>
      post<boolean>(o => eden.api.save.updateDataCompressed.post(
        cleanBody({ dataCompressed: toFile(file), staCount, lineCount, mustBackup }),
        { query: { id }, ...o },
      )),
    updateMiniature: (id: number, file: FileInfo) =>
      post<boolean>(o => eden.api.save.updateMiniature.post(
        { mini: toFile(file) },
        { query: { id }, ...o },
      )),
    loadInfo: (id: number) =>
      post<SaveDto>(o => eden.api.save.loadInfo.post(undefined, { query: { id }, ...o })),
    loadStatus: (id: number, needComments?: boolean) =>
      post<SaveDto>(o => eden.api.save.loadStatus.post(undefined, { query: { id, needComments }, ...o })),
    loadData: (id: number, forEdit: boolean) =>
      post<string | null>(o => eden.api.save.loadData.post(undefined, { query: { id, forEdit }, ...o })),
    remove: (id: number) =>
      post<boolean>(o => eden.api.save.remove.delete(undefined, { query: { id }, ...o })),
    restore: (id: number) =>
      post<boolean>(o => eden.api.save.restore.post({ id }, o)),
    permanentRemove: (id: number) =>
      post<boolean>(o => eden.api.save.permanentRemove.delete(undefined, { query: { id }, ...o })),
    heartbeatRenewal: (id: number) =>
      get<boolean>(o => eden.api.save.heartbeatRenewal.get({ query: { id }, ...o })),
    heartbeatRelease: (id: number) =>
      get<boolean>(o => eden.api.save.heartbeatRelease.get({ query: { id }, ...o })),
    kick: (id: number) =>
      post<boolean>(o => eden.api.save.kick.post({ id }, o)),
    getBackupList: (id: number) =>
      get<SaveBackupInfo[]>(o => eden.api.save.getBackupList.get({ query: { id }, ...o })),
    downloadBackup: (id: number, fileName: string) =>
      get<Blob>(async o => {
        const res = await eden.api.save.downloadBackup.get({ query: { id, fileName }, ...o })
        if (res.error) return res as any
        const buf = res.data as unknown
        const blob = buf instanceof ArrayBuffer
          ? new Blob([buf], { type: 'application/zip' })
          : new Blob([buf as any], { type: 'application/zip' })
        return { ...res, data: blob }
      }),
    applyBackup: (id: number, fileName: string, makeABackupBeforeApply: boolean) =>
      post<boolean>(o => eden.api.save.applyBackup.post({ id, fileName, makeABackupBeforeApply }, o)),
    preflight: (id: number) =>
      get<SavePreflightResponse>(o => eden.api.save.preflight.get({ query: { id }, ...o })),
    getDiffs: (saveId: number, userId: number, skip: number, take: number) =>
      get<SaveDiffDto[]>(o => eden.api.save.getDiffs.get({ query: { saveId, userId, skip, take }, ...o })),
  }

  const saveFolderClient = {
    getMyFolders: (parentFolderId?: number, orderBy?: string) =>
      get<SaveFolderDto[]>(o => eden.api.saveFolder.getMyFolders.get({ query: { parentFolderId, orderBy }, ...o })),
    getAllMyFolders: () =>
      get<SaveFolderDto[]>(o => eden.api.saveFolder.getAllMyFolders.get(o)),
    create: (dto: SaveFolderDto) =>
      post<boolean>(o => eden.api.saveFolder.create.post(dto, o)),
    update: (dto: SaveFolderDto) =>
      post<boolean>(o => eden.api.saveFolder.update.post(dto, o)),
    move: (id: number, targetParentFolderId: number) =>
      post<boolean>(o => eden.api.saveFolder.move.post({ id, targetParentFolderId }, o)),
    rearrange: (order: number[]) =>
      post<boolean>(o => eden.api.saveFolder.rearrange.post(order, o)),
    remove: (id: number) =>
      post<boolean>(o => eden.api.saveFolder.remove.delete(undefined, { query: { id }, ...o })),
    addSaveToFolder: (saveId: number, folderId: number) =>
      post<boolean>(o => eden.api.saveFolder.addSaveToFolder.post({ saveId, folderId }, o)),
    removeSaveFromFolder: (saveId: number, folderId: number) =>
      post<boolean>(o => eden.api.saveFolder.removeSaveFromFolder.post({ saveId, folderId }, o)),
    moveSaveToFolder: (saveId: number, fromFolderId: number, toFolderId: number) =>
      post<boolean>(o => eden.api.saveFolder.moveSaveToFolder.post({ saveId, fromFolderId, toFolderId }, o)),
    rearrangeSavesInFolder: (folderId: number, saveOrder: number[]) =>
      post<boolean>(o => eden.api.saveFolder.rearrangeSavesInFolder.post(saveOrder, { query: { folderId }, ...o })),
    getSaveIdsInFolder: (folderId: number) =>
      get<number[]>(o => eden.api.saveFolder.getSaveIdsInFolder.get({ query: { folderId }, ...o })),
    getFolderIdsOfSave: (saveId: number) =>
      get<number[]>(o => eden.api.saveFolder.getFolderIdsOfSave.get({ query: { saveId }, ...o })),
    getPath: (folderId: number) =>
      get<SaveFolderPathItem[]>(o => eden.api.saveFolder.getPath.get({ query: { folderId }, ...o })),
    getFolderInfo: (folderId: number) =>
      get<SaveFolderDto | null>(o => eden.api.saveFolder.getFolderInfo.get({ query: { folderId }, ...o })),
    getSavesInFolder: (folderId: number, orderBy?: string) =>
      get<SaveDto[]>(o => eden.api.saveFolder.getSavesInFolder.get({ query: { folderId, orderBy }, ...o })),
  }

  const saveCommentClient = {
    add: (saveId: number, content: string, type: number) =>
      post<boolean>(o => eden.api.saveComment.add.post({ saveId, content, type }, o)),
    delete: (id: number) =>
      post<boolean>(o => eden.api.saveComment.delete.delete(undefined, { query: { id }, ...o })),
    setDeprecated: (id: number) =>
      post<boolean>(o => eden.api.saveComment.setDeprecated.post({ id }, o)),
    get: (saveId: number, skip?: number, take?: number) =>
      get<SaveCommentDto[]>(o => eden.api.saveComment.get.get({ query: { saveId, skip, take }, ...o })),
    getAllWarns: (mineOnly?: boolean) =>
      get<SaveWarnDto[]>(o => eden.api.saveComment.getAllWarns.get({ query: { mineOnly }, ...o })),
  }

  const userFileClient = {
    upload: (
      userFile?: FileInfo,
      userFileThumb?: FileInfo,
      displayName?: string,
      intro?: string,
      type?: UserFileType,
      overwriteId?: number,
    ) => post<boolean>(o => eden.api.userFile.upload.post(
      cleanBody({
        userFile: userFile ? toFile(userFile) : undefined,
        userFileThumb: userFileThumb ? toFile(userFileThumb) : undefined,
        displayName,
        intro,
        type,
        overwriteId,
      }),
      o,
    )),
    findExisting: (displayName: string, type: UserFileType) =>
      get<UserFileDto | null>(o => eden.api.userFile.findExisting.get({ query: { displayName, type }, ...o })),
    edit: (id: number, displayName?: string, intro?: string) =>
      post<boolean>(o => eden.api.userFile.edit.post({ id, displayName, intro }, o)),
    delete: (id: number) =>
      post<boolean>(o => eden.api.userFile.delete.delete(undefined, { query: { id }, ...o })),
    get: (skip?: number, take?: number, search?: string, orderby?: string) =>
      get<UserFileDto[]>(o => eden.api.userFile.get.get({ query: { skip, take, search, orderby }, ...o })),
    getPrefixes: () =>
      get<string[]>(o => eden.api.userFile.getPrefixes.get(o)),
    search: (search: string, orderby?: string, skip?: number, take?: number) =>
      get<UserFileDto[]>(o => eden.api.userFile.search.get({ query: { search, orderby, skip, take }, ...o })),
  }

  const userFileRecommendClient = {
    get: (count?: number) =>
      get<UserFileDto[]>(o => eden.api.userFileRecommend.get.get({ query: { count }, ...o })),
  }

  const userFavoriteClient = {
    add: (type: number, objectId: number, group?: string) =>
      post<boolean>(o => eden.api.userFavorite.add.post({ type, objectId, group }, o)),
    remove: (id: number) =>
      post<boolean>(o => eden.api.userFavorite.remove.delete(undefined, { query: { id }, ...o })),
    isFavorited: (type: number, objectId: number) =>
      get<UserFavoriteStatusDto>(o => eden.api.userFavorite.isFavorited.get({ query: { type, objectId }, ...o })),
    groups: (type: number, objectId: number) =>
      get<GroupWithStatus[]>(o => eden.api.userFavorite.groups.get({ query: { type, objectId }, ...o })),
    getSaves: (type: UserFavoriteType, group?: string | null, skip?: number, take?: number) =>
      get<UserFavoriteSavesDto>(o => eden.api.userFavorite.getSaves.get({ query: { type, group, skip, take }, ...o })),
    setGroups: (type: number, objectId: number, groups: string[]) =>
      post<boolean>(o => eden.api.userFavorite.setGroups.post({ type, objectId, groups }, o)),
    renameGroup: (type: number, oldName: string, newName: string) =>
      post<boolean>(o => eden.api.userFavorite.renameGroup.post({ type, oldName, newName }, o)),
    deleteGroup: (type: number, groupName: string) =>
      post<boolean>(o => eden.api.userFavorite.deleteGroup.delete(undefined, { query: { type, groupName }, ...o })),
    getUserFiles: (type: number, search?: string, skip?: number, take?: number, fileType?: number | null) =>
      get<UserFileDto[]>(o => eden.api.userFavorite.getUserFiles.get({ query: { type, search, skip, take, fileType }, ...o })),
  }

  const saveSvgClient = {
    upload: (saveId: number, svg: FileInfo) =>
      post<boolean>(o => eden.api.saveSvg.upload.post({ svg: toFile(svg) }, { query: { saveId }, ...o })),
  }

  // 协作快照直传：不经过 w() 包装，错误分类由 collabSignalrStore 处理
  const collabClient = {
    uploadSnapshot: (upload: CollabSnapshotUpload) =>
      post<boolean>(o => eden.collab.snapshot.post(upload, o)),
    downloadSnapshot: (saveId: number) =>
      get<CollabSnapshotResult>(o => eden.collab.snapshot.get({ query: { saveId }, ...o })),
  }

  function wrapClientWithHandling<T extends object>(
    clientName: string,
    client: T,
    options?: {
      throwOnErrorForActions?: Array<keyof T>
      noShowWaitForActions?: Array<keyof T>
    },
  ) {
    const { throwOnErrorForActions, noShowWaitForActions } = options ?? {}
    return new Proxy<T>(client, {
      get(target, prop, receiver) {
        const originalMethod = Reflect.get(target, prop, receiver)
        if (typeof originalMethod === 'function') {
          const action = prop.toString()
          const noShowWait = noShowWaitForActions?.includes(action as keyof T)
          const path = `${clientName}/${action}`
          const waitKey = apiWaitKeyPrefix + path
          return async function (...args: any[]) {
            try {
              if (!noShowWait) showWait(waitKey, true)
              console.log(`[http]开始：${path}\n`, args)
              const methodRes = await originalMethod.apply(client, args)
              let methodResLog = methodRes
              if (typeof methodResLog === 'string' && methodResLog.length > 100) {
                methodResLog = methodResLog.slice(0, 100) + '...'
              }
              console.log(`[http]完成：${path}\n`, methodResLog)
              return methodRes
            } catch (error) {
              if (error instanceof ApiException) {
                let errmsg = error.response
                if (error.status === 401) {
                  clearJwtToken()
                  errmsg = '请登录'
                } else if (error.status === 403) {
                  if (!errmsg) errmsg = '无权限'
                } else if (error.status === 429) {
                  if (!errmsg) errmsg = '操作过于频繁\n请稍后再试'
                } else if (error.status >= 400 && error.status < 500) {
                  if (!errmsg) errmsg = '未知错误，请联系管理员'
                } else if (error.status === 500) {
                  if (!errmsg) errmsg = '发生异常，请联系管理员'
                }
                if (!errmsg) errmsg = '未知错误'
                if (errmsg.includes('Site') && errmsg.includes('Construction')) {
                  errmsg = '正在更新，请等几秒'
                }
                console.error(`[http]异常：${path}\n`, errmsg)
                showPop(errmsg, 'failed')
              } else if (
                error instanceof CanceledError
                && error.config?.signal instanceof AbortSignal
                && error.config.signal.reason === userAbortReason
              ) {
                console.error(`[http]取消：${path}`)
                showPop('已取消', 'failed')
              } else {
                console.error(error)
                showPop(`网络异常`, 'failed')
              }
              if (throwOnErrorForActions?.includes(action as keyof T)) {
                throw error
              }
              //外部调用代码应该通过判断返回值的truthiness来判断是否发生了错误
              return undefined
            } finally {
              if (!noShowWait) showWait(waitKey, false)
            }
          }
        }
        return originalMethod
      },
    }) as AllFuncsReturnTypeOptional<T>
  }

  const w = wrapClientWithHandling
  const sudo = w('Sudo', sudoClient)
  const auth = w('Auth', authClient)
  const user = w('User', userClient)
  const authGrant = w('AuthGrant', authGrantClient)
  const save = w('Save', saveClient, {
    throwOnErrorForActions: ['loadData'],
    noShowWaitForActions: ['heartbeatRenewal', 'heartbeatRelease', 'loadStatus', 'getNewestSaves', 'getNewestSavesAudit'],
  })
  const userFile = w('UserFile', userFileClient)
  const userFileRecommend = w('UserFileRecommend', userFileRecommendClient)
  const saveFolder = w('SaveFolder', saveFolderClient)
  const saveComment = w('SaveComment', saveCommentClient)
  const userFavorite = w('UserFavorite', userFavoriteClient, {
    noShowWaitForActions: ['getSaves'],
  })
  const saveSvg = w('SaveSvg', saveSvgClient)
  const collab = collabClient

  return {
    abortAll,
    jwtToken,
    setJwtToken,
    setJwtTokenFromCookie,
    clearJwtToken,
    sudo,
    auth,
    user,
    authGrant,
    save,
    userFile,
    userFileRecommend,
    saveFolder,
    saveComment,
    userFavorite,
    saveSvg,
    collab,
  }
})

export type { ClientArtifactInfo }
