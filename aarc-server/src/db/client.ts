import fs from 'node:fs'
import path from 'node:path'
import { Database } from 'bun:sqlite'
import { drizzle } from 'drizzle-orm/bun-sqlite'
import * as schema from './schema'
import { getConfig } from '../config'

function parseSqliteDataSource(connStr: string): string {
  const parts = connStr.split(';').map(s => s.trim()).filter(Boolean)
  for (const part of parts) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k.toLowerCase() === 'data source') return v
  }
  throw new Error('sqlite连接字符串中未能找到<Data Source=xxx>')
}

const createTableSql = `
CREATE TABLE IF NOT EXISTS "Users" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "Name" TEXT NOT NULL,
  "Password" TEXT NOT NULL,
  "Email" TEXT,
  "Type" INTEGER NOT NULL,
  "AvatarUserFileId" INTEGER NOT NULL DEFAULT 0,
  "Intro" TEXT,
  "CcLicense" INTEGER NOT NULL DEFAULT 0,
  "PasswordResetQuestion" TEXT,
  "PasswordResetAnswer" TEXT,
  "SelectedFolderId" INTEGER NOT NULL DEFAULT 0,
  "ExternalSubjectId" TEXT,
  "ExternalIssuer" TEXT,
  "LastActive" TEXT NOT NULL,
  "Deleted" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "IX_Users_Name" ON "Users" ("Name");
CREATE TABLE IF NOT EXISTS "UserHistories" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "TargetUserId" INTEGER NOT NULL,
  "OperatorUserId" INTEGER NOT NULL,
  "UserHistoryType" INTEGER NOT NULL,
  "UserTypeNew" INTEGER NOT NULL DEFAULT 0,
  "UserCreditDelta" INTEGER NOT NULL DEFAULT 0,
  "Comment" TEXT,
  "Time" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "IX_UserHistories_TargetUserId" ON "UserHistories" ("TargetUserId");
CREATE INDEX IF NOT EXISTS "IX_UserHistories_OperatorUserId" ON "UserHistories" ("OperatorUserId");
CREATE TABLE IF NOT EXISTS "AuthGrants" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "On" INTEGER NOT NULL,
  "OnId" INTEGER NOT NULL,
  "To" INTEGER NOT NULL,
  "ToId" INTEGER NOT NULL,
  "Type" INTEGER NOT NULL,
  "Flag" INTEGER NOT NULL,
  "UserId" INTEGER NOT NULL,
  "Priority" INTEGER NOT NULL,
  "LastActive" TEXT NOT NULL,
  "Deleted" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "IX_AuthGrants_OnId" ON "AuthGrants" ("OnId");
CREATE TABLE IF NOT EXISTS "UserFiles" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "DisplayName" TEXT NOT NULL,
  "StoreName" TEXT NOT NULL,
  "UniqueName" TEXT,
  "OwnerUserId" INTEGER NOT NULL,
  "Intro" TEXT,
  "Size" INTEGER NOT NULL,
  "Type" INTEGER NOT NULL DEFAULT 0,
  "Priority" INTEGER NOT NULL DEFAULT 0,
  "LastActive" TEXT NOT NULL,
  "Deleted" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "IX_UserFiles_OwnerUserId_Priority" ON "UserFiles" ("OwnerUserId", "Priority");
CREATE INDEX IF NOT EXISTS "IX_UserFiles_UniqueName" ON "UserFiles" ("UniqueName");
CREATE TABLE IF NOT EXISTS "UserFavorites" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "Group" TEXT,
  "Type" INTEGER NOT NULL,
  "ObjectId" INTEGER NOT NULL,
  "OwnerUserId" INTEGER NOT NULL,
  "LastActive" TEXT NOT NULL,
  "Deleted" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "IX_UserFavorites_OwnerUserId_Type_Group" ON "UserFavorites" ("OwnerUserId", "Type", "Group");
CREATE TABLE IF NOT EXISTS "Saves" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "Name" TEXT NOT NULL,
  "Version" TEXT,
  "OwnerUserId" INTEGER NOT NULL,
  "CcLicense" INTEGER NOT NULL DEFAULT 0,
  "Intro" TEXT,
  "Data" TEXT,
  "DataCompressed" BLOB,
  "StaCount" INTEGER NOT NULL DEFAULT 0,
  "LineCount" INTEGER NOT NULL DEFAULT 0,
  "Priority" INTEGER NOT NULL DEFAULT 0,
  "HeartbeatAt" TEXT NOT NULL,
  "HeartbeatUserId" INTEGER NOT NULL DEFAULT 0,
  "ForkedFromId" INTEGER NOT NULL DEFAULT 0,
  "LastActive" TEXT NOT NULL,
  "Metadata0" TEXT,
  "Metadata1" TEXT,
  "Deleted" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "IX_Saves_OwnerUserId" ON "Saves" ("OwnerUserId");
CREATE TABLE IF NOT EXISTS "SaveFolders" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "OwnerUserId" INTEGER NOT NULL,
  "ParentFolderId" INTEGER NOT NULL,
  "Name" TEXT NOT NULL,
  "Intro" TEXT,
  "Priority" INTEGER NOT NULL DEFAULT 0,
  "LastActive" TEXT NOT NULL,
  "Deleted" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "IX_SaveFolders_OwnerUserId" ON "SaveFolders" ("OwnerUserId");
CREATE INDEX IF NOT EXISTS "IX_SaveFolders_ParentFolderId" ON "SaveFolders" ("ParentFolderId");
CREATE TABLE IF NOT EXISTS "SaveFolderRelations" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "SaveId" INTEGER NOT NULL,
  "FolderId" INTEGER NOT NULL,
  "Priority" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "IX_SaveFolderRelations_FolderId" ON "SaveFolderRelations" ("FolderId");
CREATE INDEX IF NOT EXISTS "IX_SaveFolderRelations_SaveId" ON "SaveFolderRelations" ("SaveId");
CREATE TABLE IF NOT EXISTS "SaveComments" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "SaveId" INTEGER NOT NULL,
  "OwnerUserId" INTEGER NOT NULL,
  "Created" TEXT NOT NULL,
  "Content" TEXT NOT NULL,
  "Type" INTEGER NOT NULL,
  "LastActive" TEXT NOT NULL,
  "Deleted" INTEGER NOT NULL DEFAULT 0,
  "Deprecated" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "IX_SaveComments_OwnerUserId" ON "SaveComments" ("OwnerUserId");
CREATE INDEX IF NOT EXISTS "IX_SaveComments_SaveId" ON "SaveComments" ("SaveId");
CREATE TABLE IF NOT EXISTS "SaveDiffs" (
  "Id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "SaveId" INTEGER NOT NULL,
  "UserId" INTEGER NOT NULL,
  "Data" BLOB NOT NULL,
  "Length" INTEGER NOT NULL,
  "AddedCount" INTEGER NOT NULL DEFAULT 0,
  "RemovedCount" INTEGER NOT NULL DEFAULT 0,
  "ModifiedCount" INTEGER NOT NULL DEFAULT 0,
  "Time" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "IX_SaveDiffs_SaveId_UserId" ON "SaveDiffs" ("SaveId", "UserId");
`

let instance: ReturnType<typeof createDb> | undefined

function createDb() {
  const cfg = getConfig()
  if ((cfg.Db?.Type ?? '').toLowerCase() !== 'sqlite') {
    throw new Error(`数据库类型配置异常，应为:sqlite（当前: ${cfg.Db?.Type}）`)
  }
  const file = parseSqliteDataSource(cfg.Db.ConnStr)
  const abs = path.isAbsolute(file) ? file : path.resolve(process.cwd(), file)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  const sqlite = new Database(abs)
  sqlite.exec('PRAGMA journal_mode = WAL;')
  sqlite.exec(createTableSql)
  const db = drizzle(sqlite, { schema })
  return { db, sqlite }
}

export function getDb() {
  if (!instance) instance = createDb()
  return instance
}

export function getDrizzle() {
  return getDb().db
}

export type DrizzleDb = ReturnType<typeof getDrizzle>
