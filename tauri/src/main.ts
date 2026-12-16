import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import App from './App.vue'
import './styles/styles.css'
import '@aurouscia/au-color-picker/style.css'
import { configureCore } from '@maarc/core/app/coreConfig'
import { initFileSaver, initSaveInfoProvider } from '@maarc/core/components/sidebars/export/composables/useImageExport'
import { isTauri } from '@tauri-apps/api/core'
import { tauriFileSaver } from './fileSaver'
import { saveStorage } from './saves/saveStorage'
import { apiUrlBase } from './appConfig'

interface CoreSiteConfig {
    guideResetPassword?: string
    guideFindHelp?: string
    guideExtra?: string
    adsTextLess?: string
    adsTextMore?: string
    logMainCvsRendering?: boolean
}

// 站点配置由后端运行时下发；离线或请求失败时保持与旧版一致的空配置
async function fetchCoreSiteConfig(): Promise<CoreSiteConfig> {
    const base = apiUrlBase.replace(/\/$/, '')
    const controller = new AbortController()
    const timer = globalThis.setTimeout(() => controller.abort(), 3000)
    try {
        const res = await fetch(`${base}/api/config`, { signal: controller.signal })
        if (!res.ok) return {}
        return await res.json() as CoreSiteConfig
    } catch (e) {
        console.warn('[siteConfig] 无法获取站点配置，使用默认值：', e)
        return {}
    } finally {
        globalThis.clearTimeout(timer)
    }
}

async function bootstrap() {
    const site = await fetchCoreSiteConfig()

    // 把宿主环境变量与站点配置注入 core（core 不直接读 import.meta.env）
    configureCore({
        apiUrlBase,
        guideResetPassword: site.guideResetPassword,
        guideFindHelp: site.guideFindHelp,
        guideExtra: site.guideExtra,
        adsTextLess: site.adsTextLess,
        adsTextMore: site.adsTextMore,
        logMainCvsRendering: site.logMainCvsRendering === true
    })

    // tauri 内 webview 的浏览器下载不可靠：注入原生"另存为"+写盘实现
    //（浏览器 dev 模式下 isTauri() 为 false，保持 core 的 <a download> 兜底）
    if (isTauri())
        initFileSaver(tauriFileSaver)

    // 存档信息提供者：core 导出图片时用存档名命名文件（存档 id 为数值字符串，见 saves/saveStorage.ts）
    initSaveInfoProvider(async (saveId) => {
        const entry = (await saveStorage.list()).find(x => x.id === String(saveId))
        return entry ? { name: entry.name } : undefined
    })

    // 检测滚动条类型：经典滚动条占用布局宽度（Windows），overlay 滚动条不占（macOS 默认、安卓/iOS）。
    // scrollbar-gutter 对 overlay 滚动条无效，CSS 里按 html.overlay-scrollbar 做补偿
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll'
    document.body.appendChild(probe)
    if (probe.offsetWidth - probe.clientWidth === 0)
        document.documentElement.classList.add('overlay-scrollbar')
    probe.remove()

    const pinia = createPinia().use(piniaPluginPersistedstate)
    createApp(App).use(pinia).mount('#app')
}

bootstrap()
