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
  Database: {
    Path: string
  }
  MasterKey?: string
  Jwt: {
    Issuer: string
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
  Register?: {
    Enabled?: boolean
    RequireUserType?: number
  }
  Collab?: Partial<CollabOptions>
  Cors?: {
    Origins?: string[]
  }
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

function loadYamlFile(name: string): any {
  const p = path.resolve(contentRoot, name)
  if (!fs.existsSync(p)) return {}
  const parsed = Bun.YAML.parse(fs.readFileSync(p, 'utf8'))
  if (parsed == null) return {}
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${name} 顶层必须是对象`)
  }
  return parsed
}

let cachedRootConfig: any
/** 读取 config.yaml + config.local.yaml 合并后的完整配置（含 server/site 两段） */
export function getConfigRoot(): any {
  if (cachedRootConfig) return cachedRootConfig
  cachedRootConfig = deepMerge(loadYamlFile('config.yaml'), loadYamlFile('config.local.yaml'))
  return cachedRootConfig
}

/** 将 config.yaml 的 server 段（kebab-case）转换为后端内部使用的配置结构 */
function normalizeServerConfig(raw: any): AppConfig {
  const s = raw && typeof raw === 'object' ? raw : {}
  const smtpAccounts = s.email?.['smtp-accounts']
  return {
    Database: {
      Path: s.database?.path ?? '',
    },
    MasterKey: s['master-key'],
    Jwt: {
      Issuer: s.jwt?.issuer ?? '',
      SecretKey: s.jwt?.['secret-key'] ?? '',
    },
    Email: {
      SmtpAccounts: Array.isArray(smtpAccounts)
        ? smtpAccounts.map((a: any) => ({
          Server: a?.host ?? '',
          Port: Number(a?.port ?? 0),
          Account: a?.username ?? '',
          Password: a?.password ?? '',
          SenderName: a?.['from-name'] ?? '',
          SenderAddress: a?.['from-address'] ?? '',
        }))
        : [],
    },
    Turnstile: {
      SiteKey: s.turnstile?.['site-key'],
      Secret: s.turnstile?.secret,
      VerifyUrl: s.turnstile?.['verify-url'],
    },
    Register: {
      Enabled: s.registration?.enabled,
      RequireUserType: s.registration?.['require-user-type'],
    },
    Collab: s.collab,
    Cors: s.cors ? { Origins: s.cors.origins } : undefined,
  }
}

let cachedConfig: AppConfig | undefined
/** 后端服务配置（config.yaml 的 server 段） */
export function getConfig(): AppConfig {
  if (cachedConfig) return cachedConfig
  cachedConfig = normalizeServerConfig(getConfigRoot()?.server)
  return cachedConfig
}

export function dataPath(...parts: string[]) {
  return path.join(contentRoot, ...parts)
}
