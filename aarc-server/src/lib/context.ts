import { eq } from 'drizzle-orm'
import type { DrizzleDb } from '../db/client'
import { getDrizzle } from '../db/client'
import { users } from '../db/schema'
import { RqEx, UnauthorizedError } from './errors'
import { getTokenFromRequest, verifyToken } from './jwt'
import { UserType } from '../types'

export type UserRow = typeof users.$inferSelect

export interface RequestCtx {
  db: DrizzleDb
  uid: number
  tokenExp: number
  user: UserRow | null
  userExists: boolean
  isAdmin: boolean
  isMember: boolean
  isTourist: boolean
  requireUserId(): number
  userCheck(level?: UserType): void
  requireLogin(): void
}

export function createCtx(db: DrizzleDb, token: string | null | undefined): RequestCtx {
  const info = verifyToken(token)
  const uid = info?.userId ?? 0
  let user: UserRow | null = null
  let userExists = false
  if (uid > 0) {
    const found = db.select().from(users).where(eq(users.Id, uid)).get() as UserRow | undefined
    if (found) {
      user = found
      userExists = !found.Deleted
    }
  }
  const type: number = user ? user.Type : UserType.Tourist
  const ctx: RequestCtx = {
    db,
    uid,
    tokenExp: info?.exp ?? 0,
    user,
    userExists,
    isAdmin: type >= UserType.Admin,
    isMember: type >= UserType.Member,
    isTourist: type <= UserType.Tourist,
    requireUserId() {
      if (uid <= 0) throw new RqEx('请登录后重试')
      return uid
    },
    requireLogin() {
      if (uid <= 0) throw new UnauthorizedError('')
    },
    userCheck(level: UserType = UserType.Tourist) {
      if (uid <= 0) throw new RqEx('请登录', 403)
      if (level === UserType.Tourist) {
        if (!userExists) throw new RqEx('账号已停用', 403)
      } else {
        if (type < level) throw new RqEx('权限等级不足', 403)
      }
    },
  }
  return ctx
}

export function createCtxFromRequest(db: DrizzleDb, request: Request, pathHint?: string): RequestCtx {
  return createCtx(db, getTokenFromRequest(request, pathHint))
}

export function ctxFromToken(db: DrizzleDb, token: string | null | undefined): RequestCtx {
  return createCtx(db, token)
}

export function getRequestCtx(request: Request): RequestCtx {
  return createCtxFromRequest(getDrizzle(), request)
}
