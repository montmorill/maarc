import { blob, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const users = sqliteTable('Users', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  Name: text('Name').notNull(),
  Password: text('Password').notNull(),
  Email: text('Email'),
  Type: integer('Type').notNull(),
  AvatarUserFileId: integer('AvatarUserFileId').notNull().default(0),
  Intro: text('Intro'),
  CcLicense: integer('CcLicense').notNull().default(0),
  PasswordResetQuestion: text('PasswordResetQuestion'),
  PasswordResetAnswer: text('PasswordResetAnswer'),
  SelectedFolderId: integer('SelectedFolderId').notNull().default(0),
  ExternalSubjectId: text('ExternalSubjectId'),
  ExternalIssuer: text('ExternalIssuer'),
  LastActive: text('LastActive').notNull(),
  Deleted: integer('Deleted', { mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('IX_Users_Name').on(table.Name),
])

export const userHistories = sqliteTable('UserHistories', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  TargetUserId: integer('TargetUserId').notNull(),
  OperatorUserId: integer('OperatorUserId').notNull(),
  UserHistoryType: integer('UserHistoryType').notNull(),
  UserTypeNew: integer('UserTypeNew').notNull().default(0),
  UserCreditDelta: integer('UserCreditDelta').notNull().default(0),
  Comment: text('Comment'),
  Time: text('Time').notNull(),
}, (table) => [
  index('IX_UserHistories_TargetUserId').on(table.TargetUserId),
  index('IX_UserHistories_OperatorUserId').on(table.OperatorUserId),
])

export const authGrants = sqliteTable('AuthGrants', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  On: integer('On').notNull(),
  OnId: integer('OnId').notNull(),
  To: integer('To').notNull(),
  ToId: integer('ToId').notNull(),
  Type: integer('Type').notNull(),
  Flag: integer('Flag', { mode: 'boolean' }).notNull(),
  UserId: integer('UserId').notNull(),
  Priority: integer('Priority').notNull(),
  LastActive: text('LastActive').notNull(),
  Deleted: integer('Deleted', { mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('IX_AuthGrants_OnId').on(table.OnId),
])

export const userFiles = sqliteTable('UserFiles', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  DisplayName: text('DisplayName').notNull(),
  StoreName: text('StoreName').notNull(),
  UniqueName: text('UniqueName'),
  OwnerUserId: integer('OwnerUserId').notNull(),
  Intro: text('Intro'),
  Size: integer('Size').notNull(),
  Type: integer('Type').notNull().default(0),
  Priority: integer('Priority').notNull().default(0),
  LastActive: text('LastActive').notNull(),
  Deleted: integer('Deleted', { mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('IX_UserFiles_OwnerUserId_Priority').on(table.OwnerUserId, table.Priority),
  index('IX_UserFiles_UniqueName').on(table.UniqueName),
])

export const userFavorites = sqliteTable('UserFavorites', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  Group: text('Group'),
  Type: integer('Type').notNull(),
  ObjectId: integer('ObjectId').notNull(),
  OwnerUserId: integer('OwnerUserId').notNull(),
  LastActive: text('LastActive').notNull(),
  Deleted: integer('Deleted', { mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('IX_UserFavorites_OwnerUserId_Type_Group').on(table.OwnerUserId, table.Type, table.Group),
])

export const saves = sqliteTable('Saves', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  Name: text('Name').notNull(),
  Version: text('Version'),
  OwnerUserId: integer('OwnerUserId').notNull(),
  CcLicense: integer('CcLicense').notNull().default(0),
  Intro: text('Intro'),
  Data: text('Data'),
  DataCompressed: blob('DataCompressed', { mode: 'buffer' }),
  StaCount: integer('StaCount').notNull().default(0),
  LineCount: integer('LineCount').notNull().default(0),
  Priority: integer('Priority').notNull().default(0),
  HeartbeatAt: text('HeartbeatAt').notNull(),
  HeartbeatUserId: integer('HeartbeatUserId').notNull().default(0),
  ForkedFromId: integer('ForkedFromId').notNull().default(0),
  LastActive: text('LastActive').notNull(),
  Metadata0: text('Metadata0'),
  Metadata1: text('Metadata1'),
  Deleted: integer('Deleted', { mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('IX_Saves_OwnerUserId').on(table.OwnerUserId),
])

export const saveFolders = sqliteTable('SaveFolders', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  OwnerUserId: integer('OwnerUserId').notNull(),
  ParentFolderId: integer('ParentFolderId').notNull(),
  Name: text('Name').notNull(),
  Intro: text('Intro'),
  Priority: integer('Priority').notNull().default(0),
  LastActive: text('LastActive').notNull(),
  Deleted: integer('Deleted', { mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('IX_SaveFolders_OwnerUserId').on(table.OwnerUserId),
  index('IX_SaveFolders_ParentFolderId').on(table.ParentFolderId),
])

export const saveFolderRelations = sqliteTable('SaveFolderRelations', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  SaveId: integer('SaveId').notNull(),
  FolderId: integer('FolderId').notNull(),
  Priority: integer('Priority').notNull().default(0),
}, (table) => [
  index('IX_SaveFolderRelations_FolderId').on(table.FolderId),
  index('IX_SaveFolderRelations_SaveId').on(table.SaveId),
])

export const saveComments = sqliteTable('SaveComments', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  SaveId: integer('SaveId').notNull(),
  OwnerUserId: integer('OwnerUserId').notNull(),
  Created: text('Created').notNull(),
  Content: text('Content').notNull(),
  Type: integer('Type').notNull(),
  LastActive: text('LastActive').notNull(),
  Deleted: integer('Deleted', { mode: 'boolean' }).notNull().default(false),
  Deprecated: integer('Deprecated', { mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('IX_SaveComments_OwnerUserId').on(table.OwnerUserId),
  index('IX_SaveComments_SaveId').on(table.SaveId),
])

export const saveDiffs = sqliteTable('SaveDiffs', {
  Id: integer('Id').primaryKey({ autoIncrement: true }),
  SaveId: integer('SaveId').notNull(),
  UserId: integer('UserId').notNull(),
  Data: blob('Data', { mode: 'buffer' }).notNull(),
  Length: integer('Length').notNull(),
  AddedCount: integer('AddedCount').notNull(),
  RemovedCount: integer('RemovedCount').notNull(),
  ModifiedCount: integer('ModifiedCount').notNull(),
  Time: text('Time').notNull(),
}, (table) => [
  index('IX_SaveDiffs_SaveId_UserId').on(table.SaveId, table.UserId),
])
