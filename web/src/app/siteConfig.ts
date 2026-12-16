import type { PublicSiteConfig } from '@maarc/server'
import { createEdenClient } from './com/edenClient'

/** 公开接口客户端（无需登录、不经过 pinia store，可在应用挂载前使用） */
const publicEden = createEdenClient()

/**
 * 站点公开配置：启动时从后端 GET /maarc/config 拉取（数据源为 server/config.yaml）。
 * 拉取在 main.ts 挂载应用前完成，因此各组件可在 setup / 渲染阶段直接通过 getSiteConfig() 同步读取。
 * 后端不可用（如纯前端调试）时退回默认值，默认值与 server/config.yaml 的 site 段保持一致。
 */
export const defaultSiteConfig: PublicSiteConfig = {
    railChessUrl: '',
    passwordLoginEnabled: true,
    registrationEnabled: true,
    registrationRequireUserType: 0,
    turnstileSiteKey: '',
    encodeSaveIdFrom: 999999999,
    saveIdCodeLength: 4,
    logRenderTime: false,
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
        const res = await publicEden.maarc.config.get({ fetch: { signal: controller.signal } })
        if (res.error || !res.data)
            throw res.error ?? new Error('站点配置为空')
        if (typeof res.data !== 'object' || Array.isArray(res.data))
            throw new Error('站点配置响应不是 JSON 对象')
        current = { ...defaultSiteConfig, ...res.data }
    } catch (e) {
        console.warn('[siteConfig] 无法获取站点配置，使用默认值：', e)
    } finally {
        globalThis.clearTimeout(timer)
    }
}
