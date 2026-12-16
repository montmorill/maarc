import fs from 'node:fs'
import path from 'node:path'
import Schema from 'schemastery'
import { contentRoot, deepMerge, getConfig } from './config'

/**
 * 站点配置（site.yaml / site.local.yaml）。
 * 这些配置属于运行时站点内容与开关，由后端读取并通过 GET /api/config 下发给前端和客户端；
 * 修改后无需重新构建前端（服务端会缓存，重启服务后生效）。
 */
export interface SiteConfig {
  /** 私服模式：隐藏官方首页内容和宣传 */
  isFork: boolean
  /** 首页欢迎语 */
  welcome: string
  /** 首页推荐搜索：'*' 使用内置城市列表，或逗号分隔的自定义词 */
  hotSearch: string
  /** 轨交棋实例地址，留空则不显示导出入口 */
  railChess: string
  guide: {
    /** 密码错误/重置处提示文案 */
    resetPassword: string
    /** 寻求帮助联系方式 */
    findHelp: string
    /** 附加信息（可含 HTML） */
    extra: string
  }
  ads: {
    /** 导出图片水印文案（少） */
    textLess: string
    /** 导出图片水印文案（多） */
    textMore: string
  }
  footer: {
    /** 页脚左侧 HTML */
    linkLeft: string
    /** 页脚右侧 HTML */
    linkRight: string
  }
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
  isFork: Schema.boolean().default(true).description('私服模式'),
  welcome: Schema.string().default('').description('首页欢迎语'),
  hotSearch: Schema.string().default('').description('首页推荐搜索'),
  railChess: Schema.string().default('https://railchess.jowei19.com').description('轨交棋实例地址'),
  guide: Schema.object({
    resetPassword: Schema.string().default('请联系管理员重置').description('重置密码提示'),
    findHelp: Schema.string().default('').description('寻求帮助联系方式'),
    extra: Schema.string().default('').description('附加信息（可含 HTML）'),
  }).description('指引文案'),
  ads: Schema.object({
    textLess: Schema.string().default('http://aarc.jowei19.com').description('导出图片水印（少）'),
    textMore: Schema.string().default('http://aarc.jowei19.com 开源免费的线路图编辑器').description('导出图片水印（多）'),
  }).description('导出图片水印'),
  footer: Schema.object({
    linkLeft: Schema.string().default('').description('页脚左侧 HTML'),
    linkRight: Schema.string().default('').description('页脚右侧 HTML'),
  }).description('页脚链接'),
  login: Schema.object({
    showAccountPassword: Schema.boolean().default(true).description('是否显示账号密码登录'),
  }).description('登录相关'),
  saveId: Schema.object({
    encodeMinId: Schema.number().min(1).default(999999999).description('编码 URL 最低存档 id'),
    codeLength: Schema.union([Schema.const(4), Schema.const(10)]).default(4).description('编码长度模式'),
  }).description('存档 id 编码'),
  logMainCvsRendering: Schema.boolean().default(false).description('主画布渲染耗时日志开关'),
})

function loadYamlFile(name: string): any {
  const p = path.resolve(contentRoot, name)
  if (!fs.existsSync(p)) return {}
  const text = fs.readFileSync(p, 'utf8')
  const parsed = Bun.YAML.parse(text)
  if (parsed == null) return {}
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${name} 顶层必须是对象`)
  }
  return parsed
}

let cachedSiteConfig: SiteConfig | undefined

/** 读取并校验站点配置（site.yaml 为基础，site.local.yaml 覆盖） */
export function getSiteConfig(): SiteConfig {
  if (cachedSiteConfig) return cachedSiteConfig
  try {
    const raw = deepMerge(loadYamlFile('site.yaml'), loadYamlFile('site.local.yaml'))
    cachedSiteConfig = SiteConfigSchema(raw) as SiteConfig
  } catch (e) {
    throw new Error(`站点配置（site.yaml / site.local.yaml）有误：${e instanceof Error ? e.message : String(e)}`)
  }
  return cachedSiteConfig
}

/** 通过 GET /api/config 下发给客户端的公开站点配置 */
export interface PublicSiteConfig {
  isFork: boolean
  welcome: string
  hotSearch: string
  railChess: string
  guideResetPassword: string
  guideFindHelp: string
  guideExtra: string
  adsTextLess: string
  adsTextMore: string
  footerLinkLeft: string
  footerLinkRight: string
  showAccountPasswordLogin: boolean
  registerEnabled: boolean
  registerRequireUserType: number
  turnstileSiteKey: string
  saveIdEncodeMinId: number
  saveIdCodeLength: number
  logMainCvsRendering: boolean
}

/**
 * 汇总 site.yaml 与后端 appsettings.json 中与前端展示相关的配置，
 * 避免前后端两份配置不一致（注册开关、Turnstile SiteKey 等）。
 */
export function getPublicSiteConfig(): PublicSiteConfig {
  const site = getSiteConfig()
  const cfg = getConfig()
  return {
    isFork: site.isFork,
    welcome: site.welcome,
    hotSearch: site.hotSearch,
    railChess: site.railChess,
    guideResetPassword: site.guide.resetPassword,
    guideFindHelp: site.guide.findHelp,
    guideExtra: site.guide.extra,
    adsTextLess: site.ads.textLess,
    adsTextMore: site.ads.textMore,
    footerLinkLeft: site.footer.linkLeft,
    footerLinkRight: site.footer.linkRight,
    showAccountPasswordLogin: site.login.showAccountPassword,
    registerEnabled: cfg.Register?.Enabled ?? true,
    registerRequireUserType: cfg.Register?.RequireUserType ?? 0,
    turnstileSiteKey: cfg.Turnstile?.SiteKey ?? '',
    saveIdEncodeMinId: site.saveId.encodeMinId,
    saveIdCodeLength: site.saveId.codeLength,
    logMainCvsRendering: site.logMainCvsRendering,
  }
}
