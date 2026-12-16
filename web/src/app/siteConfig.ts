import type { PublicSiteConfig } from '@maarc/server'

/**
 * 站点公开配置：启动时从后端 GET /api/config 拉取（数据源为 server/site.yaml 与 appsettings.json）。
 * 拉取在 main.ts 挂载应用前完成，因此各组件可在 setup / 渲染阶段直接通过 getSiteConfig() 同步读取。
 * 后端不可用（如纯前端调试）时退回默认值，默认值与 server/site.yaml 保持一致。
 */
export const defaultSiteConfig: PublicSiteConfig = {
    isFork: true,
    welcome: '',
    hotSearch: '',
    railChess: 'https://railchess.jowei19.com',
    guideResetPassword: '请联系管理员重置',
    guideFindHelp: '',
    guideExtra: '',
    adsTextLess: 'http://aarc.jowei19.com',
    adsTextMore: 'http://aarc.jowei19.com 开源免费的线路图编辑器',
    footerLinkLeft: "<a href='https://gitee.com'>友情链接(左)</a>",
    footerLinkRight: "<a href='https://gitee.com'>友情链接(右)</a>",
    showAccountPasswordLogin: true,
    registerEnabled: true,
    registerRequireUserType: 0,
    turnstileSiteKey: '',
    saveIdEncodeMinId: 999999999,
    saveIdCodeLength: 4,
    logMainCvsRendering: false,
}

let current: PublicSiteConfig = { ...defaultSiteConfig }

export function getSiteConfig(): Readonly<PublicSiteConfig> {
    return current
}

const fetchTimeoutMs = 3000

/** 拉取站点配置；失败时保留默认值并输出警告 */
export async function loadSiteConfig(): Promise<void> {
    const controller = new AbortController()
    const timer = globalThis.setTimeout(() => controller.abort(), fetchTimeoutMs)
    try {
        const res = await fetch('/api/config', { signal: controller.signal })
        if (!res.ok)
            throw new Error(`HTTP ${res.status}`)
        const data = await res.json() as Partial<PublicSiteConfig>
        current = { ...defaultSiteConfig, ...data }
    } catch (e) {
        console.warn('[siteConfig] 无法获取站点配置，使用默认值：', e)
    } finally {
        globalThis.clearTimeout(timer)
    }
}
