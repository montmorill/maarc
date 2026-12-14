// 前端 API 类型与枚举定义（替代原 NSwag 生成的 apiGenerated.ts）

export enum UserType {
  Tourist = 0,
  Member = 1,
  Admin = 8,
}

export enum UserHistoryType {
  Unknown = 0,
  Register = 1,
  Login = 2,
  ChangeType = 3,
  ChangeNameOrPassword = 4,
  ChangeCredit = 5,
}

export enum CcLicense {
  Default = 0,
  NoRepost = 1,
  By = 2,
  BySa = 3,
  ByNc = 4,
  ByNd = 5,
  ByNcSa = 6,
  ByNcNd = 7,
  Cc0 = 8,
}

export enum SaveCommentType {
  Regular = 0,
  Rule = 1,
  Warn = 2,
}

export enum UserFavoriteType {
  Save = 0,
  SaveFolder = 1,
  User = 2,
  UserFile = 3,
}

export enum UserFileType {
  Icon = 0,
  LineStyle = 1,
  ColorSet = 2,
}

export enum AuthGrantOn {
  Unknown = 0,
  Save = 1,
  SaveFolder = 2,
  UserFile = 3,
}

export enum AuthGrantTo {
  Unknown = 0,
  User = 1,
  UserGroup = 2,
  All = 10,
  AllMembers = 11,
  AllOwnerFollowing = 12,
  AllOwnerFollowers = 13,
  Gallery = 20,
}

export enum AuthGrantTypeOfSave {
  Unknown = 0,
  View = 1,
  ExportImage = 2,
  ExportJson = 3,
  Edit = 4,
  Comment = 5,
  Fork = 6,
}

export enum AuthGrantTypeOfUserFile {
  Unknown = 0,
  View = 1,
}

export enum SavePreflightStatus {
  NotFound = 0,
  ViewBlocked = 1,
  ViewOnly = 2,
  Occupied = 3,
  Editable = 4,
}

export interface HttpUserInfo {
  id?: number
  name?: string
  leftHours?: number
  type?: UserType
  isAdmin?: boolean
  isMember?: boolean
  isTourist?: boolean
}

export interface LoginResponse {
  token?: string
}

export interface SaveDto {
  id: number
  name?: string
  miniUrl?: string
  version?: string
  ownerUserId?: number
  ownerName?: string
  intro?: string
  staCount?: number
  lineCount?: number
  priority?: number
  lastActive?: string
  lastActiveUnix?: number
  allowRequesterView?: boolean
  allowRequesterEdit?: boolean
  allowRequesterFork?: boolean
  allowOthersEdit?: boolean
  editingByUserId?: number
  editingByUserName?: string
  collabEnabled?: boolean
  commentCount?: number
  latestWarnContent?: string
  latestWarnCreated?: string
  latestWarnBy?: string
  latestRuleCommentId?: number
  latestRuleContent?: string
  latestRuleCreated?: string
  isFavorited?: boolean
  favoriteId?: number
}

export interface SaveListPage {
  saves?: SaveDto[]
  hasMore?: boolean
}

export interface SavePreflightResponse {
  status?: SavePreflightStatus
  ownerUserId?: number
  ownerName?: string
  editingByUserId?: number
  editingByUserName?: string
  collabRoomActive?: boolean
}

export interface SaveDiffDto {
  id?: number
  saveId?: number
  userId?: number
  userName?: string
  lzJsonDataBase64?: string
  length?: number
  addedCount?: number
  removedCount?: number
  modifiedCount?: number
  time?: string
}

export interface SaveBackupInfo {
  fileName?: string
  fileSize?: number
  createTime?: string
}

export interface SaveFolderDto {
  id?: number
  parentFolderId?: number
  name?: string
  intro?: string
  priority?: number
  lastActive?: string
}

export interface SaveFolderPathItem {
  id?: number
  name?: string
}

export interface SaveCommentDto {
  id?: number
  saveId?: number
  ownerUserId?: number
  authorUserName?: string
  content?: string
  type?: SaveCommentType
  created?: string
  deprecated?: boolean
}

export interface SaveWarnDto {
  id?: number
  saveId?: number
  ownerUserId?: number
  commentAuthorName?: string
  content?: string
  type?: SaveCommentType
  created?: string
  deprecated?: boolean
  saveName?: string
  saveOwnerName?: string
  saveLastActive?: string
}

export interface UserDto {
  id?: number
  name?: string
  password?: string
  emailValidated?: boolean
  type?: UserType
  avatarFileId?: number
  avatarUrl?: string
  intro?: string
  lastActive?: string
  saveCount?: number
}

export interface UserDtoSimple {
  id?: number
  name?: string
}

export interface UserUpdateRequest {
  user?: UserDto
  comment?: string
}

export interface UserHistoryDto {
  id?: number
  targetUserId?: number
  operatorUserId?: number
  userHistoryType?: UserHistoryType
  userTypeNew?: UserType
  userCreditDelta?: number
  comment?: string
  time?: string
  timeStr?: string
}

export interface UserFileDto {
  id?: number
  displayName?: string
  storeName?: string
  uniqueName?: string
  urlThumb?: string
  urlOriginal?: string
  ownerUserId?: number
  ownerUserName?: string
  intro?: string
  size?: number
  lastActive?: string
  isFavorited?: boolean
  favoriteId?: number
  type?: UserFileType
}

export interface UserFavoriteStatusDto {
  id?: number
  isFavorited?: boolean
}

export interface UserFavoriteSavesDto {
  saves?: SaveDto[]
  hasMore?: boolean
}

export interface GroupWithStatus {
  name?: string
  checked?: boolean
}

export interface AuthGrant {
  id?: number
  on?: AuthGrantOn
  onId?: number
  to?: AuthGrantTo
  toId?: number
  type?: number
  flag?: boolean
  userId?: number
  priority?: number
  lastActive?: string
  deleted?: boolean
}

export interface ClientArtifactInfo {
  type?: string
  fileName?: string
  url?: string
  updatedAt?: string
  gitCommitId?: string
  sizeBytes?: number
  sha256?: string
  version?: string
}

export interface CollabSnapshotUpload {
  saveId?: number
  seq?: number
  payload?: string
}

export interface CollabSnapshotResult {
  seq?: number
  payload?: string
  fromUserName?: string
}

/** 网络/业务错误：status 为 HTTP 状态码，response 为服务端错误文本 */
export class ApiException extends Error {
  status: number
  response: any
  constructor(status: number, response: any) {
    const msg = typeof response === 'string'
      ? response
      : (response?.value ?? response?.message ?? (response == null ? '' : String(response)))
    super(msg)
    this.name = 'ApiException'
    this.status = status
    this.response = msg
  }
}

/** 请求被中止（对应原 axios CanceledError 的用途） */
export class CanceledError extends Error {
  config?: { signal?: AbortSignal }
  constructor(signal?: AbortSignal, message = 'canceled') {
    super(message)
    this.name = 'CanceledError'
    this.config = { signal }
  }
}
