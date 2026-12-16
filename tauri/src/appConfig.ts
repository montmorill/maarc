/**
 * 后端地址（部署配置）：由 tauri/vite.config.ts 在构建时注入。
 * 默认 dev 为 http://localhost:5250，生产为 https://aarc.jowei19.com；
 * 自建站打包时用环境变量 MAARC_API_URL 覆盖（注意安卓 release 必须使用 https）。
 */
export const apiUrlBase: string = __API_URL_BASE__
