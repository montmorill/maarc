// 注意：本文件中的 /api/*、/sudo/*、/dev/*、/collab/snapshot、/proxy/* 等路由属于上游 AARC 兼容接口，
// 路径、HTTP 方法与响应结构已冻结（清单见 src/compat/upstreamRoutes.ts，由 tests/upstreamCompat.test.ts 校验）。
// 本项目新增接口请使用 /maarc/* 等独立前缀，不要挂到冻结路径下。
import { Elysia } from 'elysia'
import { getRequestCtx } from '../lib/context'
import { jsonText } from '../lib/http'
import { RqEx } from '../lib/errors'
import { bodyToPlainObject, getBool, getInt, getOptInt, getOptStr, getStr } from '../lib/query'
import { getConfig } from '../config'
import {
  bindEmailWithCode, confirmPasswordReset, createUser, fakeRemoveUser, generateEmailVerificationCode,
  getMyMaskedEmail, getMyPasswordResetQuestion, getPasswordResetQuestion, getUserCredit, getUserInfo,
  indexUser, loadHistories, quickDisplayUser, quickSearchUser, recordChangeCredit,
  requestPasswordReset, setPasswordResetQA, upgradeToMember, updateUser,
} from '../services/users'
import { sendEmailVerificationCodeAsync, sendPasswordResetCodeAsync, verifyTurnstile } from '../services/email'
import {
  createAuthGrant, loadAuthGrants, removeAuthGrant, setAuthGrantPriorities,
} from '../services/authGrants'
import {
  AuthGrantOn, UserHistoryType, UserType,
  type AuthGrantDto, type UserDto, type UserDtoSimple, type UserHistoryDto,
} from '../types'

function mergeParams(body: any, query: any) {
  const b = bodyToPlainObject(body)
  return { ...(query && typeof query === 'object' ? query : {}), ...(b && typeof b === 'object' && !Array.isArray(b) ? b : {}) }
}

export const userRoutes = new Elysia()
  // ---------------- UserController ----------------
  .get('/api/user/index', ({ request, query }): UserDto[] => {
    const ctx = getRequestCtx(request)
    return indexUser(ctx, getOptStr(query, 'search'), getOptStr(query, 'orderby'), getBool(query, 'exact', false))
  })
  .get('/api/user/loadHistory', ({ request, query }): UserHistoryDto[] => {
    const ctx = getRequestCtx(request)
    const type = getInt(query, 'type', UserHistoryType.Unknown)
    const targetUserType = getOptInt(query, 'targetUserType')
    return loadHistories(
      ctx,
      getInt(query, 'targetUserId', 0),
      getInt(query, 'operatorUserId', 0),
      type,
      getOptStr(query, 'comment'),
      getInt(query, 'skip', 0),
      targetUserType ?? null,
    )
  })
  .get('/api/user/quickSearch', ({ request, query }): UserDtoSimple[] => {
    const ctx = getRequestCtx(request)
    const search = getOptStr(query, 'search')
    if (!search || !search.trim()) return []
    return quickSearchUser(ctx, search)
  })
  .post('/api/user/quickDisplay', ({ request, body }): UserDtoSimple[] => {
    const ctx = getRequestCtx(request)
    const ids = Array.isArray(body) ? body.map(Number) : []
    return quickDisplayUser(ctx, ids)
  })
  .post('/api/user/add', async ({ request, body, query }): Promise<boolean> => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    const cfg = getConfig()
    const registerEnabled = cfg.Register?.Enabled ?? true
    if (!registerEnabled) throw new RqEx('本站点不允许注册')
    const requireUserType = (cfg.Register?.RequireUserType ?? UserType.Tourist) as UserType
    if (requireUserType > UserType.Tourist) {
      if (ctx.uid <= 0) throw new RqEx('本站点注册需要登录，请登录后重试')
      const currentType = ctx.user?.Type ?? UserType.Tourist
      if (currentType < requireUserType) throw new RqEx('当前账号权限不足，无法注册新用户')
    }
    await verifyTurnstile(getStr(p, 'turnstileToken'))
    const res = createUser(ctx, getStr(p, 'userName'), getStr(p, 'password'))
    if (!res.success) throw new RqEx(res.errmsg)
    return true
  })
  .post('/api/user/update', ({ request, body }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    const b: any = body ?? {}
    const user = b.user ?? b.User
    if (!user) throw new RqEx('数据异常')
    updateUser(ctx, user as UserDto, b.comment ?? b.Comment)
    return true
  })
  .post('/api/user/changeCredit', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Admin)
    const p = mergeParams(body, query)
    recordChangeCredit(
      ctx,
      getInt(p, 'userId'),
      getInt(p, 'creditDelta'),
      getOptStr(p, 'comment'),
    )
    return true
  })
  .get('/api/user/getCredit', ({ request, query }): number => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    return getUserCredit(ctx, getInt(query, 'userId', 0))
  })
  .get('/api/user/getInfo', ({ request, query }): UserDto => {
    const ctx = getRequestCtx(request)
    const res = getUserInfo(ctx, getInt(query, 'id', 0))
    if (!res) throw new RqEx('找不到用户信息')
    return res
  })
  .delete('/api/user/remove', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    ctx.userCheck(UserType.Admin)
    const p = mergeParams(body, query)
    const res = fakeRemoveUser(ctx, getInt(p, 'id'))
    if (!res.success) throw new RqEx(res.errmsg)
    return true
  })
  .post('/api/user/requestBindEmail', async ({ request, body, query }): Promise<boolean> => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    const p = mergeParams(body, query)
    const uid = ctx.uid
    const email = getStr(p, 'email') ?? ''
    const code = generateEmailVerificationCode(ctx, uid, email)
    await sendEmailVerificationCodeAsync(email, code)
    return true
  })
  .post('/api/user/confirmBindEmail', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    const p = mergeParams(body, query)
    const uid = ctx.uid
    bindEmailWithCode(ctx, uid, (getStr(p, 'code') ?? '').toUpperCase(), getStr(p, 'email') ?? '')
    return true
  })
  .get('/api/user/myMaskedEmail', ({ request }): Response => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    return jsonText(getMyMaskedEmail(ctx))
  })
  .get('/api/user/getPasswordResetQuestion', ({ request, query }): Response => {
    const ctx = getRequestCtx(request)
    return jsonText(getPasswordResetQuestion(ctx, getStr(query, 'email') ?? ''))
  })
  .get('/api/user/myPasswordResetQuestion', ({ request }): Response => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    return jsonText(getMyPasswordResetQuestion(ctx))
  })
  .post('/api/user/setPasswordResetQA', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    const p = mergeParams(body, query)
    setPasswordResetQA(ctx, getOptStr(p, 'question'), getOptStr(p, 'answer'))
    return true
  })
  .post('/api/user/requestPasswordReset', async ({ request, body, query }): Promise<boolean> => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    const email = getStr(p, 'email') ?? ''
    const answer = getStr(p, 'answer') ?? ''
    const code = requestPasswordReset(ctx, email, answer)
    await sendPasswordResetCodeAsync(email, code)
    return true
  })
  .post('/api/user/confirmPasswordReset', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    const p = mergeParams(body, query)
    confirmPasswordReset(
      ctx,
      getStr(p, 'email') ?? '',
      getStr(p, 'code') ?? '',
      getStr(p, 'newPassword') ?? '',
    )
    return true
  })
  .post('/api/user/upgradeToMember', ({ request }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    upgradeToMember(ctx, ctx.uid)
    return true
  })

  // ---------------- AuthGrantController ----------------
  .get('/api/authGrant/load', ({ request, query }): AuthGrantDto[] => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    return loadAuthGrants(ctx, getInt(query, 'on') as AuthGrantOn, getInt(query, 'onId'), getInt(query, 'type'))
  })
  .post('/api/authGrant/create', ({ request, body }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    return createAuthGrant(ctx, body ?? {})
  })
  .post('/api/authGrant/setPriorities', ({ request, query, body }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    const ids = Array.isArray(body) ? body.map(Number) : []
    return setAuthGrantPriorities(
      ctx,
      getInt(query, 'on') as AuthGrantOn,
      getInt(query, 'onId'),
      getInt(query, 'type'),
      ids,
    )
  })
  .delete('/api/authGrant/remove', ({ request, body, query }): boolean => {
    const ctx = getRequestCtx(request)
    ctx.requireLogin()
    let item: any = body
    if (!item || typeof item !== 'object' || Object.keys(item).length === 0) item = query
    return removeAuthGrant(ctx, item ?? {})
  })
  .get('/api/authGrant/types', (): boolean => true)
