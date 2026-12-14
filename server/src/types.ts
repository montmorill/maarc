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

export interface SaveDto {
  id: number
  name?: string | null
  miniUrl?: string | null
  version?: string | null
  ownerUserId: number
  ownerName?: string | null
  intro?: string | null
  staCount: number
  lineCount: number
  priority: number
  lastActive?: string | null
  lastActiveUnix: number
  allowRequesterView: boolean
  allowRequesterEdit: boolean
  allowRequesterFork: boolean
  allowOthersEdit: boolean
  editingByUserId: number
  editingByUserName?: string | null
  collabEnabled: boolean
  commentCount: number
  latestWarnContent?: string | null
  latestWarnCreated?: string | null
  latestWarnBy?: string | null
  latestRuleCommentId: number
  latestRuleContent?: string | null
  latestRuleCreated?: string | null
  isFavorited: boolean
  favoriteId: number
}

export interface SaveDtoInput {
  id?: number
  name?: string | null
  version?: string | null
  intro?: string | null
  ccLicense?: number
  [key: string]: any
}

export interface SaveListPage {
  saves: SaveDto[]
  hasMore: boolean
}

export interface SavePreflightResponse {
  status: SavePreflightStatus
  ownerUserId: number
  ownerName?: string | null
  editingByUserId: number
  editingByUserName?: string | null
  collabRoomActive: boolean
}

export interface SaveDiffDto {
  id: number
  saveId: number
  userId: number
  userName?: string | null
  lzJsonDataBase64?: string | null
  length: number
  addedCount: number
  removedCount: number
  modifiedCount: number
  time?: string | null
}

export interface SaveBackupInfo {
  fileName?: string | null
  fileSize: number
  createTime?: string | null
}

export interface SaveFolderDto {
  id: number
  parentFolderId: number
  name?: string | null
  intro?: string | null
  priority: number
  lastActive?: string | null
}

export interface SaveFolderPathItem {
  id: number
  name?: string | null
}

export interface SaveCommentDto {
  id: number
  saveId: number
  ownerUserId: number
  authorUserName?: string | null
  content?: string | null
  type: SaveCommentType
  created?: string | null
  deprecated: boolean
}

export interface SaveWarnDto {
  id: number
  saveId: number
  ownerUserId: number
  commentAuthorName?: string | null
  content?: string | null
  type: SaveCommentType
  created?: string | null
  deprecated: boolean
  saveName?: string | null
  saveOwnerName?: string | null
  saveLastActive?: string | null
}

export interface UserDto {
  id: number
  name?: string | null
  password?: string | null
  emailValidated: boolean
  type: UserType
  avatarFileId: number
  avatarUrl?: string | null
  intro?: string | null
  lastActive?: string | null
  saveCount: number
}

export interface UserDtoSimple {
  id: number
  name?: string | null
}

export interface UserUpdateRequest {
  user?: UserDto | null
  comment?: string | null
}

export interface UserHistoryDto {
  id: number
  targetUserId: number
  operatorUserId: number
  userHistoryType: UserHistoryType
  userTypeNew: UserType
  userCreditDelta: number
  comment?: string | null
  time: string
  timeStr?: string | null
}

export interface HttpUserInfo {
  id: number
  name: string
  leftHours: number
  type: UserType
  isAdmin?: boolean
  isMember?: boolean
  isTourist?: boolean
}

export interface LoginResponse {
  token: string
}

export interface UserFileDto {
  id: number
  displayName?: string | null
  storeName?: string | null
  uniqueName?: string | null
  urlThumb?: string | null
  urlOriginal?: string | null
  ownerUserId: number
  ownerUserName?: string | null
  intro?: string | null
  size: number
  lastActive?: string | null
  isFavorited: boolean
  favoriteId: number
  type: UserFileType
}

export interface UserFavoriteStatusDto {
  id: number
  isFavorited: boolean
}

export interface UserFavoriteSavesDto {
  saves: SaveDto[]
  hasMore: boolean
}

export interface GroupWithStatus {
  name: string
  checked: boolean
}

export interface AuthGrantDto {
  id: number
  on: AuthGrantOn
  onId: number
  to: AuthGrantTo
  toId: number
  type: number
  flag: boolean
  userId: number
  priority: number
  lastActive?: string
  deleted?: boolean
}

export interface ClientArtifactInfo {
  type: string
  fileName: string
  url: string
  updatedAt: string
  gitCommitId: string
  sizeBytes: number
  sha256: string
  version: string
}

export interface CollabSnapshotUploadDto {
  saveId: number
  seq: number
  payload: string
}
