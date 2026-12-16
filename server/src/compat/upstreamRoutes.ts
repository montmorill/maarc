/**
 * 上游 AARC（AARC.WebApi，C#）HTTP 接口冻结清单。
 *
 * 这些接口的路径、HTTP 方法与请求/响应约定保持与上游兼容，禁止随意改动；
 * 修改本清单或路由注册必须同步更新并说明原因，`bun test` 中的兼容性测试会校验本清单与
 * 实际注册路由双向一致（缺失或新增未登记路由都会失败）。
 *
 * 本项目新增的接口请使用独立前缀（如 `/maarc/*`），不要添加到本清单覆盖的路径下：
 * - `/api/*`
 * - `/sudo/*`
 * - `/dev/*`
 * - `/proxy/*`
 * - `/collab/snapshot`
 * - `/mini/*`、`/save-svg/*`、`/userfile/*`
 *
 * 注意：WebSocket `/chat`、`/collab` 及其 SignalR 协商接口不属于 HTTP 控制器清单，但本地后端也已实现 SignalR JSON Hub 协议以兼容上游。
 */
export type UpstreamHttpMethod = 'GET' | 'POST' | 'DELETE' | 'ALL'

export interface UpstreamRoute {
  readonly method: UpstreamHttpMethod
  readonly path: string
  readonly note?: string
}

export const UPSTREAM_AARC_ROUTES: readonly UpstreamRoute[] = [
  // AuthController
  { method: 'POST', path: '/api/auth/login' },
  { method: 'GET', path: '/api/auth/info' },

  // SudoController
  { method: 'POST', path: '/sudo/initAdmin' },
  { method: 'POST', path: '/sudo/initUsersFromCsv' },
  { method: 'POST', path: '/sudo/runBackupCleanup' },
  { method: 'POST', path: '/sudo/migrateDb' },
  { method: 'POST', path: '/sudo/removeAllPublicSaveEditAuthGrants' },
  { method: 'POST', path: '/sudo/unbindEmail' },
  { method: 'POST', path: '/sudo/getMaxSaveId' },
  { method: 'POST', path: '/sudo/setUserAsAdmin' },

  // UserController
  { method: 'GET', path: '/api/user/index' },
  { method: 'GET', path: '/api/user/loadHistory' },
  { method: 'GET', path: '/api/user/quickSearch' },
  { method: 'POST', path: '/api/user/quickDisplay' },
  { method: 'POST', path: '/api/user/add' },
  { method: 'POST', path: '/api/user/update' },
  { method: 'POST', path: '/api/user/changeCredit' },
  { method: 'GET', path: '/api/user/getCredit' },
  { method: 'GET', path: '/api/user/getInfo' },
  { method: 'DELETE', path: '/api/user/remove' },
  { method: 'POST', path: '/api/user/requestBindEmail' },
  { method: 'POST', path: '/api/user/confirmBindEmail' },
  { method: 'GET', path: '/api/user/myMaskedEmail' },
  { method: 'GET', path: '/api/user/getPasswordResetQuestion' },
  { method: 'GET', path: '/api/user/myPasswordResetQuestion' },
  { method: 'POST', path: '/api/user/setPasswordResetQA' },
  { method: 'POST', path: '/api/user/requestPasswordReset' },
  { method: 'POST', path: '/api/user/confirmPasswordReset' },
  { method: 'POST', path: '/api/user/upgradeToMember' },

  // AuthGrantController
  { method: 'GET', path: '/api/authGrant/load' },
  { method: 'POST', path: '/api/authGrant/create' },
  { method: 'POST', path: '/api/authGrant/setPriorities' },
  { method: 'DELETE', path: '/api/authGrant/remove' },
  { method: 'GET', path: '/api/authGrant/types' },

  // SaveController
  { method: 'GET', path: '/api/save/getNewestSaves' },
  { method: 'GET', path: '/api/save/getNewestSavesAudit' },
  { method: 'GET', path: '/api/save/getMySaves' },
  { method: 'GET', path: '/api/save/getMyDeletedSaves' },
  { method: 'GET', path: '/api/save/search' },
  { method: 'POST', path: '/api/save/add' },
  { method: 'POST', path: '/api/save/fork' },
  { method: 'POST', path: '/api/save/updateInfo' },
  { method: 'POST', path: '/api/save/updateData' },
  { method: 'POST', path: '/api/save/updateDataCompressed' },
  { method: 'POST', path: '/api/save/updateMiniature' },
  { method: 'POST', path: '/api/save/loadInfo' },
  { method: 'POST', path: '/api/save/loadStatus' },
  { method: 'POST', path: '/api/save/loadData' },
  { method: 'DELETE', path: '/api/save/remove' },
  { method: 'POST', path: '/api/save/restore' },
  { method: 'DELETE', path: '/api/save/permanentRemove' },
  { method: 'GET', path: '/api/save/heartbeatRenewal' },
  { method: 'GET', path: '/api/save/heartbeatRelease' },
  { method: 'POST', path: '/api/save/kick' },
  { method: 'GET', path: '/api/save/getBackupList' },
  { method: 'GET', path: '/api/save/downloadBackup' },
  { method: 'POST', path: '/api/save/applyBackup' },
  { method: 'GET', path: '/api/save/preflight' },
  { method: 'GET', path: '/api/save/getDiffs' },

  // SaveFolderController
  { method: 'GET', path: '/api/saveFolder/getMyFolders' },
  { method: 'GET', path: '/api/saveFolder/getAllMyFolders' },
  { method: 'POST', path: '/api/saveFolder/create' },
  { method: 'POST', path: '/api/saveFolder/update' },
  { method: 'POST', path: '/api/saveFolder/move' },
  { method: 'POST', path: '/api/saveFolder/rearrange' },
  { method: 'DELETE', path: '/api/saveFolder/remove' },
  { method: 'POST', path: '/api/saveFolder/addSaveToFolder' },
  { method: 'POST', path: '/api/saveFolder/removeSaveFromFolder' },
  { method: 'POST', path: '/api/saveFolder/moveSaveToFolder' },
  { method: 'POST', path: '/api/saveFolder/rearrangeSavesInFolder' },
  { method: 'GET', path: '/api/saveFolder/getSaveIdsInFolder' },
  { method: 'GET', path: '/api/saveFolder/getFolderIdsOfSave' },
  { method: 'GET', path: '/api/saveFolder/getPath' },
  { method: 'GET', path: '/api/saveFolder/getFolderInfo' },
  { method: 'GET', path: '/api/saveFolder/getSavesInFolder' },

  // SaveCommentController
  { method: 'POST', path: '/api/saveComment/add' },
  { method: 'DELETE', path: '/api/saveComment/delete' },
  { method: 'POST', path: '/api/saveComment/setDeprecated' },
  { method: 'GET', path: '/api/saveComment/get' },
  { method: 'GET', path: '/api/saveComment/getAllWarns' },

  // SaveRecommendController / SaveSvgController
  { method: 'GET', path: '/api/saveRecommend/get' },
  { method: 'POST', path: '/api/saveSvg/upload' },

  // UserFileController / UserFileRecommendController
  { method: 'POST', path: '/api/userFile/upload' },
  { method: 'GET', path: '/api/userFile/findExisting' },
  { method: 'POST', path: '/api/userFile/edit' },
  { method: 'DELETE', path: '/api/userFile/delete' },
  { method: 'GET', path: '/api/userFile/get' },
  { method: 'GET', path: '/api/userFile/getPrefixes' },
  { method: 'GET', path: '/api/userFile/search' },
  { method: 'GET', path: '/api/userFile/content' },
  { method: 'GET', path: '/api/userFileRecommend/get' },

  // UserFavoriteController
  { method: 'POST', path: '/api/userFavorite/add' },
  { method: 'DELETE', path: '/api/userFavorite/remove' },
  { method: 'GET', path: '/api/userFavorite/isFavorited' },
  { method: 'GET', path: '/api/userFavorite/groups' },
  { method: 'GET', path: '/api/userFavorite/getSaves' },
  { method: 'POST', path: '/api/userFavorite/setGroups' },
  { method: 'POST', path: '/api/userFavorite/renameGroup' },
  { method: 'DELETE', path: '/api/userFavorite/deleteGroup' },
  { method: 'GET', path: '/api/userFavorite/getUserFiles' },

  // ClientAppController
  { method: 'GET', path: '/api/clientApp/download' },
  { method: 'GET', path: '/api/clientApp/info' },
  { method: 'GET', path: '/api/clientApp/stats' },
  { method: 'GET', path: '/api/clientApp/latest' },

  // DevController（genApiTsClient 仅保留路径，行为已改为 Eden 提示）
  { method: 'ALL', path: '/dev/currentRequestCount' },
  { method: 'ALL', path: '/dev/genApiTsClient', note: '行为变更：不再生成 TS 客户端' },

  // CollabController（仅 HTTP 快照接口；WebSocket 协议不兼容）
  { method: 'POST', path: '/collab/snapshot' },
  { method: 'GET', path: '/collab/snapshot' },

  // ProxyController
  { method: 'GET', path: '/proxy/icon/*' },
  { method: 'GET', path: '/proxy/json/*' },

  // 静态资源路径
  { method: 'GET', path: '/mini/*' },
  { method: 'GET', path: '/save-svg/*' },
  { method: 'GET', path: '/userfile/*' },
]

/** 冻结路径前缀：这些前缀下的路由不得出现清单之外的增删改 */
const FROZEN_PREFIXES = ['/api/', '/sudo/', '/dev/', '/proxy/', '/mini/', '/save-svg/', '/userfile/']

export function isFrozenUpstreamPath(path: string): boolean {
  if (path === '/collab/snapshot') return true
  return FROZEN_PREFIXES.some(prefix => path.startsWith(prefix))
}
