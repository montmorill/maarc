import fs from 'node:fs'
import path from 'node:path'
import type { CollabOptions } from './collab/roomManager'

export interface SmtpAccount {
  Server: string
  Port: number
  Account: string
  Password: string
  SenderName: string
  SenderAddress: string
}

export interface AppConfig {
  Db: {
    Type: string
    ConnStr: string
    CompatibilityLevel?: number
  }
  MasterKey?: string
  Jwt: {
    Name?: string
    Domain: string
    SecretKey: string
  }
  Email?: {
    SmtpAccounts?: SmtpAccount[]
  }
  Turnstile?: {
    SiteKey?: string
    Secret?: string
    VerifyUrl?: string
  }
  Serilog?: any
  AutoMapper?: any
  Register?: {
    Enabled?: boolean
    RequireUserType?: number
  }
  HttpsRedirection?: {
    Enabled?: boolean
    Permanent?: boolean
    Port?: number
  }
  Collab?: Partial<CollabOptions>
  Cors?: {
    Origins?: string[]
  }
  [key: string]: any
}

/** 去掉 JSONC 中的注释与尾逗号（保持字符串内容不变） */
export function parseJsonc(text: string): any {
  let out = ''
  let inString = false
  let quote = ''
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]
    if (inString) {
      out += ch
      if (ch === '\\') {
        out += next ?? ''
        i++
      } else if (ch === quote) {
        inString = false
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      inString = true
      quote = ch
      out += ch
      continue
    }
    if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++
      out += '\n'
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++
      i++
      continue
    }
    out += ch
  }
  out = out.replace(/,(\s*[}\]])/g, '$1')
  return JSON.parse(out)
}

export function deepMerge(base: any, override: any): any {
  if (override === undefined) return base
  if (base === null || override === null) return override
  if (typeof base !== 'object' || typeof override !== 'object') return override
  if (Array.isArray(base) || Array.isArray(override)) return override
  const res: any = { ...base }
  for (const key of Object.keys(override)) {
    res[key] = deepMerge(base[key], override[key])
  }
  return res
}

export const contentRoot = process.env.MAARC_CONTENT_ROOT || process.cwd()

function loadConfigFile(name: string): any {
  const p = path.resolve(contentRoot, name)
  if (!fs.existsSync(p)) return {}
  return parseJsonc(fs.readFileSync(p, 'utf8'))
}

let cachedConfig: AppConfig | undefined
export function getConfig(): AppConfig {
  if (cachedConfig) return cachedConfig
  const base = loadConfigFile('appsettings.json')
  const local = loadConfigFile('appsettings.local.json')
  cachedConfig = deepMerge(base, local) as AppConfig
  return cachedConfig
}

export function dataPath(...parts: string[]) {
  return path.join(contentRoot, ...parts)
}
