import { and, desc, eq, isNull, not, or, sql } from 'drizzle-orm'
import { saves, userHistories, users } from '../db/schema'
import { RqEx } from '../lib/errors'
import type { RequestCtx, UserRow } from '../lib/context'
import {
  encryptPassword, generateRandomSuffix, generateVerificationCode, maskEmail, md5Hex,
} from '../lib/md5'
import { formatTime, nowText, toDate } from '../lib/time'
import { newestSavesCache } from './cache'
import { saveBackupFileService } from './files'
import {
  UserHistoryType, UserType,
  type UserDto, type UserDtoSimple, type UserHistoryDto,
} from '../types'

// ---------------- UserHistoryService ----------------

function historyDto(row: any): UserHistoryDto {
  return {
    id: row.Id,
    targetUserId: row.TargetUserId,
    operatorUserId: row.OperatorUserId,
    userHistoryType: row.UserHistoryType,
    userTypeNew: row.UserTypeNew,
    userCreditDelta: row.UserCreditDelta,
    comment: row.Comment ?? null,
    time: row.Time,
    timeStr: formatTime(row.Time),
  }
}

export function loadHistories(
  ctx: RequestCtx,
  targetUserId: number,
  operatorUserId: number,
  type: number,
  comment: string | null | undefined,
  skip: number,
  targetUserType?: number | null,
): UserHistoryDto[] {
  const conditions: any[] = []
  if (ctx.isAdmin) {
    if (targetUserId > 0) conditions.push(eq(userHistories.TargetUserId, targetUserId))
    if (operatorUserId > 0) conditions.push(eq(userHistories.OperatorUserId, operatorUserId))
  } else {
    const uid = ctx.uid
    if (uid === 0) return []
    conditions.push(or(eq(userHistories.OperatorUserId, uid), eq(userHistories.TargetUserId, uid)))
  }
  if (type !== UserHistoryType.Unknown) conditions.push(eq(userHistories.UserHistoryType, type))
  if (type === UserHistoryType.ChangeType && targetUserType != null) {
    conditions.push(eq(userHistories.UserTypeNew, targetUserType))
  }
  if (comment && comment.trim()) {
    const isNegative = comment.startsWith('!')
    const actualComment = isNegative ? comment.slice(1) : comment
    if (actualComment.trim()) {
      if (isNegative) {
        conditions.push(or(isNull(userHistories.Comment), not(sql`${userHistories.Comment} LIKE ${'%' + actualComment + '%'}`)))
      } else {
        conditions.push(and(not(isNull(userHistories.Comment)), sql`${userHistories.Comment} LIKE ${'%' + actualComment + '%'}`))
      }
    }
  }
  const q = ctx.db.select().from(userHistories)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(userHistories.Id))
    .limit(20)
    .offset(Math.max(0, skip))
    .all() as any[]
  return q.map(historyDto)
}

export function getUserCredit(ctx: RequestCtx, userId: number): number {
  const rows = ctx.db.select({ delta: userHistories.UserCreditDelta }).from(userHistories)
    .where(and(eq(userHistories.TargetUserId, userId), eq(userHistories.UserHistoryType, UserHistoryType.ChangeCredit)))
    .all() as Array<{ delta: number }>
  return 10 + rows.reduce((sum, r) => sum + (r.delta ?? 0), 0)
}

function createHistoryInstance(type: UserHistoryType, operatorUserId: number, targetUserId: number, comment: string | null, userTypeNew = 0, creditDelta = 0) {
  if (comment != null && comment.length > 128) throw new RqEx('备注必须少于128字符')
  return {
    TargetUserId: targetUserId,
    OperatorUserId: operatorUserId,
    UserHistoryType: type,
    UserTypeNew: userTypeNew,
    UserCreditDelta: creditDelta,
    Comment: comment,
    Time: nowText(),
  }
}

export function recordLogin(db: any, userId: number) {
  db.insert(userHistories).values(createHistoryInstance(UserHistoryType.Login, userId, userId, null)).run()
}

export function recordRegister(db: any, userId: number) {
  db.insert(userHistories).values(createHistoryInstance(UserHistoryType.Register, userId, userId, null)).run()
}

export function recordChangeNameOrPassword(ctx: RequestCtx, targetUserId: number, comment: string | null | undefined) {
  const uid = ctx.requireUserId()
  ctx.db.insert(userHistories).values(
    createHistoryInstance(UserHistoryType.ChangeNameOrPassword, uid, targetUserId, comment ?? null),
  ).run()
}

export function recordChangeType(ctx: RequestCtx, targetUserId: number, newType: UserType, comment: string | null | undefined) {
  const uid = ctx.requireUserId()
  ctx.db.insert(userHistories).values(
    createHistoryInstance(UserHistoryType.ChangeType, uid, targetUserId, comment ?? null, newType),
  ).run()
}

export function recordChangeCredit(ctx: RequestCtx, targetUserId: number, creditDelta: number, comment: string | null | undefined) {
  const uid = ctx.requireUserId()
  ctx.db.insert(userHistories).values(
    createHistoryInstance(UserHistoryType.ChangeCredit, uid, targetUserId, comment ?? null, 0, creditDelta),
  ).run()
}

// ---------------- UserRepo ----------------

function isEmailBinded(email: string | null | undefined): boolean {
  return !!email && email.includes('@')
}

function userToDto(row: any): UserDto {
  return {
    id: row.Id,
    name: row.Name,
    password: null,
    emailValidated: isEmailBinded(row.Email),
    type: row.Type,
    avatarFileId: row.AvatarUserFileId ?? 0,
    avatarUrl: null,
    intro: row.Intro ?? null,
    lastActive: formatTime(row.LastActive),
    saveCount: 0,
  }
}

function userToSimple(row: any): UserDtoSimple {
  return { id: row.Id, name: row.Name }
}

function exactMatchCaseSensitive(ctx: RequestCtx, name: string, excludeId = 0): boolean {
  const rows = ctx.db.select({ name: users.Name }).from(users)
    .where(and(eq(users.Name, name), eq(users.Deleted, false), not(eq(users.Id, excludeId)))).all() as Array<{ name: string }>
  return rows.some(r => r.name === name)
}

export function matchUser(ctx: RequestCtx, username: string, password: string): UserRow | null {
  const pwdEncrypted = encryptPassword(password)
  const rows = ctx.db.select().from(users)
    .where(and(eq(users.Name, username), eq(users.Password, pwdEncrypted), eq(users.Deleted, false)))
    .all() as any[]
  return rows.find(r => r.Name === username && r.Password === pwdEncrypted) ?? null
}

function ensureUniqueName(ctx: RequestCtx, preferredName: string): string {
  const suffixLength = 4
  const maxBaseLength = 16 - suffixLength - 1
  const baseName = preferredName.length > maxBaseLength ? preferredName.slice(0, maxBaseLength) : preferredName
  if (!exactMatchCaseSensitive(ctx, baseName)) return baseName
  for (let i = 0; i < 20; i++) {
    const candidate = `${baseName}_${generateRandomSuffix(suffixLength)}`
    if (!exactMatchCaseSensitive(ctx, candidate)) return candidate
  }
  throw new Error('无法生成唯一用户名')
}

export function getOrCreateSsoUser(
  ctx: RequestCtx,
  issuer: string,
  subjectId: string,
  preferredName: string,
  type: UserType = UserType.Member,
): number {
  const existing = ctx.db.select().from(users)
    .where(and(eq(users.Deleted, false), eq(users.ExternalIssuer, issuer), eq(users.ExternalSubjectId, subjectId)))
    .get() as any
  if (existing) return existing.Id
  const name = ensureUniqueName(ctx, preferredName)
  const now = nowText()
  const inserted = ctx.db.insert(users).values({
    Name: name,
    Password: '',
    Type: type,
    ExternalIssuer: issuer,
    ExternalSubjectId: subjectId,
    LastActive: now,
    Deleted: false,
  } as any).returning().get() as any
  recordRegister(ctx.db, inserted.Id)
  return inserted.Id
}

function viewableUsers(ctx: RequestCtx): any[] {
  const all = ctx.db.select().from(users).where(eq(users.Deleted, false)).all() as any[]
  if (ctx.isAdmin) return all
  if (ctx.isTourist) {
    return all.filter(x => x.Type > UserType.Tourist || x.Id === ctx.uid)
  }
  return all.filter(x => x.Type > UserType.Tourist)
}

const idSearchRegex = /^id\s*[:：]\s*(\d+)$/i

export function indexUser(ctx: RequestCtx, search: string | null | undefined, orderby: string | null | undefined, exact = false): UserDto[] {
  const takeCount = 50
  const myId = ctx.uid
  const viewable = viewableUsers(ctx)
  const s = search ?? ''
  const idMatch = s.match(idSearchRegex)
  let filtered: any[]
  if (idMatch) {
    const id = Number(idMatch[1])
    filtered = viewable.filter(x => x.Id === id)
  } else if (exact && s.trim()) {
    const lower = s.toLowerCase()
    filtered = viewable.filter(x => String(x.Name).toLowerCase() === lower)
  } else if (s.trim()) {
    const lower = s.toLowerCase()
    filtered = viewable.filter(x => String(x.Name).toLowerCase().includes(lower))
  } else {
    filtered = viewable
  }

  const orderbySave = orderby === 'save'
  let finalList: UserDto[]
  if (orderbySave) {
    const saveRows = ctx.db.select({ owner: saves.OwnerUserId }).from(saves)
      .where(and(eq(saves.Deleted, false), sql`${saves.StaCount} > 0`)).all() as Array<{ owner: number }>
    const counts = new Map<number, number>()
    for (const r of saveRows) counts.set(r.owner, (counts.get(r.owner) ?? 0) + 1)
    const candidateIds = new Set(filtered.map(u => u.Id))
    const top = [...counts.entries()]
      .filter(([id]) => candidateIds.has(id))
      .sort((a, b) => b[1] - a[1])
      .slice(0, takeCount)
    const userMap = new Map(filtered.map(u => [u.Id, u]))
    finalList = top.map(([id, count]) => {
      const dto = userToDto(userMap.get(id))
      dto.saveCount = count
      return dto
    })
  } else {
    finalList = filtered
      .slice()
      .sort((a, b) => (toDate(b.LastActive)?.getTime() ?? 0) - (toDate(a.LastActive)?.getTime() ?? 0))
      .slice(0, takeCount)
      .map(userToDto)
  }

  if (myId > 0 && !s.trim()) {
    const meIdx = finalList.findIndex(x => x.id === myId)
    if (meIdx === -1) {
      const meRow = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, myId))).get() as any
      if (meRow) {
        const me = userToDto(meRow)
        if (orderbySave) {
          const countRows = ctx.db.select({ id: saves.Id }).from(saves)
            .where(and(eq(saves.OwnerUserId, myId), eq(saves.Deleted, false), sql`${saves.StaCount} > 0`)).all()
          me.saveCount = countRows.length
        }
        finalList.unshift(me)
      }
    } else {
      const [me] = finalList.splice(meIdx, 1)
      finalList.unshift(me)
    }
  }
  return finalList
}

export function quickSearchUser(ctx: RequestCtx, search: string | null | undefined): UserDtoSimple[] {
  if (!search || !search.trim()) return []
  const lower = search.toLowerCase()
  const all = ctx.db.select().from(users).where(eq(users.Deleted, false)).all() as any[]
  return all
    .filter(x => String(x.Name).toLowerCase().includes(lower))
    .sort((a, b) => {
      const lenDiff = String(a.Name).length - String(b.Name).length
      if (lenDiff !== 0) return lenDiff
      return (toDate(b.LastActive)?.getTime() ?? 0) - (toDate(a.LastActive)?.getTime() ?? 0)
    })
    .slice(0, 10)
    .map(userToSimple)
}

export function quickDisplayUser(ctx: RequestCtx, ids: number[]): UserDtoSimple[] {
  const distinct = [...new Set(ids)].slice(0, 50)
  if (distinct.length === 0) return []
  const viewable = viewableUsers(ctx)
  const idSet = new Set(distinct)
  return viewable.filter(x => idSet.has(x.Id)).map(userToSimple)
}

function checkModel(ctx: RequestCtx, name: string | null | undefined, password: string | null | undefined, intro: string | null | undefined, id = 0): string | null {
  if (name == null || name.length < 1 || name.length > 16) return '用户名必须在1-16个字符'
  if (id === 0 || (password && password.trim())) {
    if (password == null || password.length < 6 || password.length > 20) return '密码必须在6-20个字符'
  }
  if (exactMatchCaseSensitive(ctx, name, id)) return '该用户名已经被占用'
  if (intro != null && intro.length > 128) return '个人简介不能超过128个字符'
  return null
}

export function createUser(
  ctx: RequestCtx,
  username: string | null | undefined,
  password: string | null | undefined,
  createAdmin = false,
): { success: boolean; errmsg?: string } {
  const u = username ?? ''
  const p = password ?? ''
  const errmsg = checkModel(ctx, u, p, null)
  if (errmsg) return { success: false, errmsg }
  const inserted = ctx.db.insert(users).values({
    Name: u,
    Password: encryptPassword(p),
    Type: createAdmin ? UserType.Admin : UserType.Tourist,
    LastActive: nowText(),
    Deleted: false,
  } as any).returning().get() as any
  recordRegister(ctx.db, inserted.Id)
  return { success: true }
}

export function updateUser(ctx: RequestCtx, u: UserDto, comment: string | null | undefined) {
  if (u.id === 0 || !u.id) throw new RqEx('数据异常')
  const current = ctx
  if (current.uid !== u.id && !current.isAdmin) throw new RqEx('无权操作')
  const errmsg = checkModel(ctx, u.name, u.password, u.intro, u.id)
  if (errmsg) throw new RqEx(errmsg)
  const user = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, u.id))).get() as any
  if (!user) throw new RqEx('找不到指定用户')
  const changedName = user.Name !== u.name
  const wantChangeType = user.Type !== u.type
  if (wantChangeType && !current.isAdmin) throw new RqEx('无权操作')
  const oldType = user.Type
  ctx.db.transaction((tx: any) => {
    if (wantChangeType) {
      const operatorId = ctx.requireUserId()
      tx.insert(userHistories).values(createHistoryInstance(UserHistoryType.ChangeType, operatorId, u.id, comment ?? null, u.type)).run()
    }
    // AutoMapper: UserDto -> User 映射同名字段（Password 忽略）
    const updateValues: any = {
      Name: u.name ?? user.Name,
      Intro: u.intro ?? null,
    }
    if (current.isAdmin) updateValues.Type = u.type
    let changedPassword = false
    if (u.password && u.password.trim()) {
      updateValues.Password = encryptPassword(u.password)
      changedPassword = true
    }
    if (changedPassword || changedName) {
      const operatorId = ctx.requireUserId()
      tx.insert(userHistories).values(createHistoryInstance(UserHistoryType.ChangeNameOrPassword, operatorId, u.id, comment ?? null)).run()
    }
    tx.update(users).set({ ...updateValues, LastActive: nowText() }).where(eq(users.Id, u.id)).run()
  })
  if (wantChangeType) newestSavesCache.MigrateForUser(u.id, oldType, u.type)
}

export function getUserInfo(ctx: RequestCtx, id: number): UserDto | null {
  const row = viewableUsers(ctx).find(x => x.Id === id)
  return row ? userToDto(row) : null
}

export function updateCurrentUserLastActive(ctx: RequestCtx) {
  const id = ctx.uid
  ctx.db.update(users).set({ LastActive: nowText() }).where(and(eq(users.Deleted, false), eq(users.Id, id))).run()
}

export function fakeRemoveUser(ctx: RequestCtx, id: number): { success: boolean; errmsg?: string } {
  const user = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, id))).get() as any
  if (!user) return { success: false, errmsg: '找不到指定用户' }
  const isTourist = user.Type === UserType.Tourist
  const saveRows = ctx.db.select({ id: saves.Id }).from(saves)
    .where(and(eq(saves.Deleted, false), eq(saves.OwnerUserId, id))).all() as Array<{ id: number }>
  ctx.db.update(users).set({ Deleted: true, LastActive: nowText() }).where(eq(users.Id, id)).run()
  for (const s of saveRows) newestSavesCache.Remove(s.id, isTourist)
  return { success: true }
}

export function generateEmailVerificationCode(ctx: RequestCtx, userId: number, email: string): string {
  const user = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, userId))).get() as any
  if (!user) throw new RqEx('找不到指定用户')
  if (isEmailBinded(user.Email)) throw new RqEx('请联系管理员解绑已有邮箱')
  const lower = email.toLowerCase()
  const others = ctx.db.select({ id: users.Id, email: users.Email }).from(users)
    .where(and(eq(users.Deleted, false), not(eq(users.Id, userId)))).all() as Array<{ id: number; email: string | null }>
  if (others.some(x => x.email === lower)) throw new RqEx('该邮箱已被占用')
  const code = generateVerificationCode(6)
  const hash = md5Hex(`${lower}:${code}`)
  ctx.db.update(users).set({ Email: hash, LastActive: nowText() }).where(eq(users.Id, userId)).run()
  return code
}

export function bindEmailWithCode(ctx: RequestCtx, userId: number, code: string, email: string) {
  const user = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, userId))).get() as any
  if (!user) throw new RqEx('找不到指定用户')
  const lower = email.toLowerCase()
  const expectedHash = md5Hex(`${lower}:${code}`)
  if (user.Email !== expectedHash) throw new RqEx('验证码不正确')
  ctx.db.update(users).set({ Email: lower, LastActive: nowText() }).where(eq(users.Id, userId)).run()
}

export function getPasswordResetQuestion(ctx: RequestCtx, email: string): string {
  const lower = email.toLowerCase()
  if (!lower.includes('@')) throw new RqEx('邮箱格式不正确')
  const user = ctx.db.select().from(users)
    .where(and(eq(users.Deleted, false), eq(users.Email, lower))).get() as any
  if (!user) throw new RqEx('没有找到绑定了该邮箱的账号')
  if (!user.PasswordResetQuestion?.trim() || !user.PasswordResetAnswer?.trim()) {
    throw new RqEx('该账号未设置密码重置问题，无法自助重置，请联系管理员')
  }
  return user.PasswordResetQuestion
}

export function getMyPasswordResetQuestion(ctx: RequestCtx): string | null {
  const id = ctx.uid
  const user = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, id))).get() as any
  return user?.PasswordResetQuestion ?? null
}

export function setPasswordResetQA(ctx: RequestCtx, question: string | null | undefined, answer: string | null | undefined) {
  const q = (question ?? '').trim()
  const a = (answer ?? '').trim()
  if (q.length < 1 || q.length > 32) throw new RqEx('问题必须在1-32个字符')
  if (a.length < 1 || a.length > 16) throw new RqEx('答案必须在1-16个字符')
  const id = ctx.uid
  const user = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, id))).get() as any
  if (!user) throw new RqEx('找不到指定用户')
  ctx.db.update(users).set({ PasswordResetQuestion: q, PasswordResetAnswer: a, LastActive: nowText() }).where(eq(users.Id, id)).run()
}

export function requestPasswordReset(ctx: RequestCtx, email: string, answer: string): string {
  const lower = email.toLowerCase()
  if (!lower.includes('@')) throw new RqEx('邮箱格式不正确')
  const user = ctx.db.select().from(users)
    .where(and(eq(users.Deleted, false), eq(users.Email, lower))).get() as any
  if (!user) throw new RqEx('没有找到绑定了该邮箱的账号')
  if (!user.PasswordResetQuestion?.trim() || !user.PasswordResetAnswer?.trim()) {
    throw new RqEx('该账号未设置密码重置问题，无法自助重置，请联系管理员')
  }
  if (String(user.PasswordResetAnswer).toLowerCase() !== String(answer ?? '').trim().toLowerCase()) {
    throw new RqEx('答案不正确')
  }
  const code = generateVerificationCode(8)
  const ts = Math.floor(Date.now() / 1000)
  ctx.db.update(users).set({ Password: `${code}-${ts}`, LastActive: nowText() }).where(eq(users.Id, user.Id)).run()
  return code
}

export function confirmPasswordReset(ctx: RequestCtx, email: string, code: string, newPassword: string) {
  const lower = email.toLowerCase()
  if (!lower.includes('@')) throw new RqEx('邮箱格式不正确')
  const user = ctx.db.select().from(users)
    .where(and(eq(users.Deleted, false), eq(users.Email, lower))).get() as any
  if (!user) throw new RqEx('没有找到绑定了该邮箱的账号')
  const pwd = String(user.Password ?? '')
  const sepIdx = pwd.includes('@') ? -1 : pwd.indexOf('-')
  if (sepIdx < 0) throw new RqEx('请先获取验证码')
  const sentAtText = pwd.slice(sepIdx + 1)
  const sentAt = Number(sentAtText)
  const nowSec = Math.floor(Date.now() / 1000)
  if (!Number.isFinite(sentAt) || nowSec - sentAt > 2 * 3600) throw new RqEx('验证码已过期，请重新发送')
  const expected = pwd.slice(0, sepIdx)
  if (expected.toLowerCase() !== code.toLowerCase()) throw new RqEx('验证码不正确')
  if (!newPassword || newPassword.trim() === '' || newPassword.length < 6 || newPassword.length > 20) {
    throw new RqEx('密码必须在6-20个字符')
  }
  ctx.db.update(users).set({ Password: encryptPassword(newPassword), LastActive: nowText() }).where(eq(users.Id, user.Id)).run()
  recordChangeNameOrPassword(ctx, user.Id, '通过邮箱自助重置密码')
}

export function getMyMaskedEmail(ctx: RequestCtx): string | null {
  const id = ctx.uid
  const user = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, id))).get() as any
  if (!user || !isEmailBinded(user.Email)) return null
  return maskEmail(user.Email)
}

export function upgradeToMember(ctx: RequestCtx, userId: number) {
  const user = ctx.db.select().from(users).where(and(eq(users.Deleted, false), eq(users.Id, userId))).get() as any
  if (!user) throw new RqEx('找不到指定用户')
  if (user.Type !== UserType.Tourist) throw new RqEx('当前用户不是游客身份')
  if (!isEmailBinded(user.Email)) throw new RqEx('请先验证邮箱')
  const qualified = ctx.db.select({ id: saves.Id }).from(saves)
    .where(and(eq(saves.OwnerUserId, userId), eq(saves.Deleted, false), sql`${saves.LineCount} >= 5`, sql`${saves.StaCount} >= 40`))
    .all() as Array<{ id: number }>
  if (qualified.length === 0) throw new RqEx('需要至少一个5线路40站以上的存档')
  let maxBackupCount = 0
  for (const s of qualified) {
    const count = saveBackupFileService.GetBackupList(s.id).length
    if (count > maxBackupCount) maxBackupCount = count
  }
  if (maxBackupCount < 5) throw new RqEx(`存档备份数不足\n当前仅${maxBackupCount}个，需5个`)
  const hasChangeType = ctx.db.select({ id: userHistories.Id }).from(userHistories)
    .where(and(eq(userHistories.TargetUserId, userId), eq(userHistories.UserHistoryType, UserHistoryType.ChangeType)))
    .get()
  if (hasChangeType) throw new RqEx('抱歉，你曾被封过号，请联系管理员')
  ctx.db.update(users).set({ Type: UserType.Member, LastActive: nowText() }).where(eq(users.Id, userId)).run()
  recordChangeType(ctx, userId, UserType.Member, `自助转正：${user.Email}`)
  newestSavesCache.MigrateForUser(userId, UserType.Tourist, UserType.Member)
}
