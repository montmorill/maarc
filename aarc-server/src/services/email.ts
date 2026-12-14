import nodemailer from 'nodemailer'
import { getConfig } from '../config'
import { RqEx } from '../lib/errors'

let currentAccountIndex = 0

function getValidAccounts() {
  const accounts = getConfig().Email?.SmtpAccounts ?? []
  return accounts.filter(a => a.Server?.trim() && a.Account?.trim() && a.Password?.trim())
}

export async function sendEmailAsync(to: string, subject: string, body: string, isHtml = false) {
  const accounts = getValidAccounts()
  if (accounts.length === 0) throw new RqEx('没有配置任何 SMTP 账号，请联系管理员')
  const startIndex = ++currentAccountIndex % accounts.length
  const errors: unknown[] = []
  for (let i = 0; i < accounts.length; i++) {
    const account = accounts[(startIndex + i) % accounts.length]
    try {
      const transport = nodemailer.createTransport({
        host: account.Server,
        port: account.Port || 587,
        secure: (account.Port || 587) === 465,
        auth: { user: account.Account, pass: account.Password },
      })
      await transport.sendMail({
        from: {
          name: account.SenderName || account.Account,
          address: account.SenderAddress || account.Account,
        },
        to,
        subject,
        ...(isHtml ? { html: body } : { text: body }),
      })
      return
    } catch (e) {
      errors.push(e)
    }
  }
  throw new Error(`所有 SMTP 账号均发送失败: ${errors.map(String).join('; ')}`)
}

export function sendEmailVerificationCodeAsync(to: string, code: string) {
  return sendEmailAsync(to, '邮箱确认验证码', `您的邮箱确认验证码是：<b>${code}</b>，请在有效期内使用。`, true)
}

export function sendPasswordResetCodeAsync(to: string, code: string) {
  return sendEmailAsync(to, '密码重置验证码', `您正在重置密码，验证码是：<b>${code}</b>。如果并非本人操作，请忽略本邮件。`, true)
}

export async function verifyTurnstile(token: string | null | undefined) {
  const cfg = getConfig().Turnstile
  const secret = cfg?.Secret
  const verifyUrl = cfg?.VerifyUrl
  if (!secret?.trim() || !verifyUrl?.trim()) return
  if (!token?.trim()) throw new RqEx('对不起，人机验证失败')
  const form = new URLSearchParams()
  form.set('secret', secret)
  form.set('response', token)
  const resp = await fetch(verifyUrl, { method: 'POST', body: form })
  const result: any = await resp.json().catch(() => null)
  if (!result || !result.success) throw new RqEx('对不起，人机验证失败')
}
