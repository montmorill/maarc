/**
 * 后端地址（部署配置）：由 tauri/vite.config.ts 在构建时注入。
 * 开发默认 http://localhost:5250；生产构建必须通过环境变量 MAARC_API_URL 指定后端地址（安卓 release 必须使用 https）。
 */
export const apiUrlBase: string = __API_URL_BASE__
