import Schema from 'schemastery'
import { getConfig, getConfigRoot } from './config'

/**
 * 站点配置（config.yaml 的 site 段，可被 config.local.yaml 的 site 段覆盖）。
 * 这些配置属于运行时站点内容与开关，由后端读取并通过 GET /maarc/config 下发给前端和客户端；
 * 修改后无需重新构建前端（服务端会缓存，重启服务后生效）。
 */
export interface SiteConfig {
  /** 轨交棋实例地址，留空则不显示导出入口 */
  railChess: string
  login: {
    /** 是否显示账号密码登录/注册控件 */
    showAccountPassword: boolean
  }
  saveId: {
    /** 使用新版编码 URL 的最低存档 id */
    encodeMinId: number
    /** 编码长度模式：4 或 10 */
    codeLength: 4 | 10
  }
  /** 主画布渲染耗时日志开关（调试用） */
  logMainCvsRendering: boolean
}

export const SiteConfigSchema = Schema.object({
  railChess: Schema.string().default('').description('轨交棋实例地址'),
  login: Schema.object({
    showAccountPassword: Schema.boolean().default(true).description('是否显示账号密码登录'),
  }).description('登录相关'),
  saveId: Schema.object({
    encodeMinId: Schema.number().min(1).default(999999999).description('编码 URL 最低存档 id'),
    codeLength: Schema.union([Schema.const(4), Schema.const(10)]).default(4).description('编码长度模式'),
  }).description('存档 id 编码'),
  logMainCvsRendering: Schema.boolean().default(false).description('主画布渲染耗时日志开关'),
})

let cachedSiteConfig: SiteConfig | undefined

/** 读取并校验 config.yaml 的 site 段（config.local.yaml 可覆盖） */
export function getSiteConfig(): SiteConfig {
  if (cachedSiteConfig) return cachedSiteConfig
  try {
    const raw = getConfigRoot()?.site ?? {}
    cachedSiteConfig = SiteConfigSchema(raw) as SiteConfig
  } catch (e) {
    throw new Error(`config.yaml 的 site 配置有误：${e instanceof Error ? e.message : String(e)}`)
  }
  return cachedSiteConfig
}

/** 通过 GET /maarc/config 下发给客户端的公开站点配置 */
export interface PublicSiteConfig {
  railChess: string
  showAccountPasswordLogin: boolean
  registerEnabled: boolean
  registerRequireUserType: number
  turnstileSiteKey: string
  saveIdEncodeMinId: number
  saveIdCodeLength: number
  logMainCvsRendering: boolean
}

/**
 * 汇总 config.yaml 的 site 段与 server 段中与前端展示相关的配置，
 * 避免前后端两份配置不一致（注册开关、Turnstile SiteKey 等）。
 */
export function getPublicSiteConfig(): PublicSiteConfig {
  const site = getSiteConfig()
  const cfg = getConfig()
  return {
    railChess: site.railChess,
    showAccountPasswordLogin: site.login.showAccountPassword,
    registerEnabled: cfg.Register?.Enabled ?? true,
    registerRequireUserType: cfg.Register?.RequireUserType ?? 0,
    turnstileSiteKey: cfg.Turnstile?.SiteKey ?? '',
    saveIdEncodeMinId: site.saveId.encodeMinId,
    saveIdCodeLength: site.saveId.codeLength,
    logMainCvsRendering: site.logMainCvsRendering,
  }
}
