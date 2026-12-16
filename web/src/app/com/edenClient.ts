import { treaty } from '@elysiajs/eden'
import type { App } from '@maarc/server'
import { upstreamCompatFetch } from '@maarc/core/utils/http/upstreamCompatFetch'

/** web 与后端同源部署，Eden 客户端固定以当前源为 base URL */
export function resolveWebOrigin(): string {
  return typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
}

/**
 * 创建 Eden Treaty 客户端。
 * 传入 getToken 时自动为请求附带 JWT；不传则用于公开接口（如 /maarc/config、/api/clientApp/*）。
 */
export function createEdenClient(getToken?: () => string | null | undefined) {
  return treaty<App>(resolveWebOrigin(), {
    headers: () => {
      const token = getToken?.()
      return token ? { Authorization: `Bearer ${token}` } : {}
    },
    parseDate: false,
    fetcher: upstreamCompatFetch,
  })
}
