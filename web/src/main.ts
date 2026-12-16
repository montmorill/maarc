import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import App from './App.vue'
import './styles/styles.css'
import '@aurouscia/au-color-picker/style.css'
import '@anilkumarthakur/vue3-json-viewer/styles.css'
import { appSetup } from './app/setup/appSetup'
import { enforceNoGesture } from './utils/eventUtils/enforceNoGesture'
import { configureCore } from '@maarc/core/app/coreConfig'
import { loadSiteConfig, getSiteConfig } from './app/siteConfig'

async function bootstrap() {
    // 站点配置由后端运行时下发，拉取完成后再注入 core 并挂载应用
    await loadSiteConfig()
    const site = getSiteConfig()

    // 把站点配置注入 core（core 不直接读 import.meta.env）；web 与后端同源，apiUrlBase 留空使用相对路径
    configureCore({
        guideResetPassword: site.guideResetPassword,
        guideFindHelp: site.guideFindHelp,
        guideExtra: site.guideExtra,
        logMainCvsRendering: site.logMainCvsRendering,
        adsTextLess: site.adsTextLess,
        adsTextMore: site.adsTextMore
    })

    const pinia = createPinia().use(piniaPluginPersistedstate)
    const app = createApp(App).use(pinia)

    const router = appSetup()

    enforceNoGesture()
    app.use(router).mount('#app')
}

bootstrap()
