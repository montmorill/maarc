import { createHash, randomBytes, randomUUID } from 'node:crypto'

export function md5Hex(input: string | Uint8Array): string {
  return createHash('md5').update(input).digest('hex')
}

/** 与 C# UserPwdEncryption.Encrypt 一致：md5("aarc-" + pwd)（保留旧盐以兼容既有用户密码） */
export function encryptPassword(pwd: string): string {
  return md5Hex(`aarc-${pwd}`)
}

/** 生成指定长度的验证码：GUID 无连字符形式前若干位（0-9A-F） */
export function generateVerificationCode(length: number): string {
  if (length < 1 || length > 32) throw new Error('验证码长度必须在1-32之间')
  return randomUUID().replace(/-/g, '').slice(0, length).toUpperCase()
}

export function generateUniqueName16(): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  let out = ''
  const bytes = randomBytes(16)
  for (let i = 0; i < 16; i++) out += chars[bytes[i] % chars.length]
  return out
}

export function generateRandomSuffix(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length]
  return out
}

export function maskEmail(email: string | null | undefined): string | null {
  if (!email || !email.trim()) return null
  const atIndex = email.indexOf('@')
  if (atIndex <= 0) return email
  const local = email.slice(0, atIndex)
  const domain = email.slice(atIndex)
  let maskedLocal: string
  if (local.length === 1) maskedLocal = '*'
  else if (local.length === 2) maskedLocal = local.slice(0, 1) + '*'
  else if (local.length < 5) maskedLocal = local[0] + '*'.repeat(local.length - 2) + local[local.length - 1]
  else maskedLocal = local.slice(0, 2) + '*'.repeat(local.length - 4) + local.slice(-2)
  return maskedLocal + domain
}
