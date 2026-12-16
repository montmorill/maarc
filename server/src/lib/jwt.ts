import { createHmac, timingSafeEqual } from 'node:crypto'
import { getConfig } from '../config'

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url')
}

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url')
}

export function generateToken(userId: number, expireHrs = 24): string {
  const cfg = getConfig()
  const issuer = cfg.Jwt?.Issuer ?? (() => { throw new Error('未找到配置项 server.jwt.issuer') })()
  const secret = cfg.Jwt?.SecretKey ?? (() => { throw new Error('未找到配置项 server.jwt.secret-key') })()
  expireHrs = Math.min(8760, Math.max(3, expireHrs))
  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'HS256', typ: 'JWT' }
  const payload = {
    nbf: now,
    exp: now + expireHrs * 3600,
    nameid: String(userId),
    iss: issuer,
    aud: issuer,
  }
  const head = b64url(JSON.stringify(header))
  const body = b64url(JSON.stringify(payload))
  const sig = sign(`${head}.${body}`, secret)
  return `${head}.${body}.${sig}`
}

export interface TokenInfo {
  userId: number
  exp: number
  nbf: number
}

export function verifyToken(token: string | null | undefined): TokenInfo | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const cfg = getConfig()
  const issuer = cfg.Jwt?.Issuer
  const secret = cfg.Jwt?.SecretKey
  if (!issuer || !secret) return null
  const [head, body, sig] = parts
  const expected = sign(`${head}.${body}`, secret)
  try {
    const a = Buffer.from(sig)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  } catch {
    return null
  }
  let payload: any
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
  } catch {
    return null
  }
  if (payload.iss !== issuer || payload.aud !== issuer) return null
  const now = Math.floor(Date.now() / 1000)
  if (typeof payload.nbf === 'number' && payload.nbf > now + 30) return null
  if (typeof payload.exp !== 'number' || payload.exp < now - 30) return null
  const rawId = payload.nameid ?? payload.nameId ?? payload[
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'
  ]
  const userId = Number.parseInt(String(rawId ?? ''), 10)
  if (!Number.isFinite(userId) || userId <= 0) return null
  return { userId, exp: payload.exp, nbf: payload.nbf ?? 0 }
}

export function getUserIdFromAuthHeader(header: string | null | undefined): number {
  if (!header) return 0
  const match = header.match(/^Bearer\s+(.+)$/i)
  if (!match) return 0
  const info = verifyToken(match[1])
  return info?.userId ?? 0
}

export function getTokenFromRequest(request: Request, pathHint?: string): string | null {
  const auth = request.headers.get('authorization')
  if (auth) {
    const match = auth.match(/^Bearer\s+(.+)$/i)
    if (match) return match[1]
  }
  const url = new URL(request.url)
  const q = url.searchParams.get('access_token')
  if (q && (!pathHint || url.pathname.startsWith(pathHint))) return q
  return null
}
