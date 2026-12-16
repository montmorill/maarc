import { treaty } from '@elysiajs/eden'
import type { App } from '@maarc/server'
import { apiUrlBase } from './appConfig'
import { upstreamCompatFetch } from '@maarc/core/utils/http/upstreamCompatFetch'

/** tauri 客户端（后端地址由 tauri/vite.config.ts 注入，见 appConfig.ts） */
export const eden = treaty<App>(apiUrlBase.replace(/\/$/, ''), {
  fetcher: upstreamCompatFetch,
})
