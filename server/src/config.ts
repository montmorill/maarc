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

let cachedConfig: AppConfig | undefined
/** 后端服务配置（config.yaml 的 server 段） */
export function getConfig(): AppConfig {
  if (cachedConfig) return cachedConfig
  const root = getConfigRoot()
  const server = root?.server
  cachedConfig = (server && typeof server === 'object' ? server : {}) as AppConfig
  return cachedConfig
}

export function dataPath(...parts: string[]) {
  return path.join(contentRoot, ...parts)
}
