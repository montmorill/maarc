# 开发指南

## 环境要求

- [Bun](https://bun.sh/) `>= 1.4`（必需）
- [Node.js](https://nodejs.org/)（部分前端 / Tauri 构建脚本通过 `node` 执行，建议 22+）
- [Git](https://git-scm.com/)
- Tauri 开发另需 Rust 工具链；Android 开发需 Android SDK / NDK

## 安装依赖

```sh
git clone https://github.com/montmorill/maarc.git
cd maarc
bun install
```

根目录 `.npmrc` 默认使用 npmmirror 镜像，并为 `@aurouscia/*` 单独指定了 npm 官方源。

## 配置

### 后端

- `server/config.yaml`：默认配置（`server:` 为后端服务配置，`site:` 为站点运行时公开配置）
- `server/config.local.yaml`：可选的本地覆盖配置（已 git 忽略，与默认配置深度合并）

本地开发通常无需改动数据库配置；务必不要将生产环境的 `server.master-key`、`server.jwt.secret-key` 提交到仓库。

| 环境变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务监听端口 | `5250` |
| `HOST` | 服务监听地址 | `0.0.0.0` |
| `MAARC_CONTENT_ROOT` | 配置与 `data/` 的根目录 | 服务进程工作目录 |

通过根脚本启动时，工作目录为 `server/`，数据默认位于 `server/data/`。

### 站点配置（运行时）

站点内容与运行时开关统一写在 `server/config.yaml` 的 `site:` 段（由 schemastery schema 校验），后端启动时读取并通过 `GET /maarc/config` 下发给 web 前端与 tauri 客户端，**修改后无需重新构建前端**（重启后端生效）：

- 首页/登录：`site.rail-chess-url`（轨交棋实例地址，留空则不显示导出入口）、`site.password-login-enabled`
- 注册开关与最低用户类型：`server.registration.enabled`、`server.registration.require-user-type`；Turnstile SiteKey：`server.turnstile.site-key`
- 存档 URL 编码：`site.save-id.encode-from`、`site.save-id.code-length`
- 调试：`site.log-render-time`（主画布渲染耗时日志）

本地覆盖请创建 `server/config.local.yaml`（已 git 忽略，与 `config.yaml` 深度合并），只需写要覆盖的字段（例如只写 `site:` 或 `server:` 下的部分字段）。

### 前端构建期环境变量

- **开发代理目标**写在 `web/vite.config.ts`（默认 `http://localhost:5250`），无需 env 文件；连接本地后端时用环境变量 `DEV_PROXY_TARGET` 覆盖：

  ```sh
  # bash / sh
  DEV_PROXY_TARGET=http://localhost:5250 bun run dev:web
  ```
  ```powershell
  # PowerShell
  $env:DEV_PROXY_TARGET = "http://localhost:5250"; bun run dev:web
  ```

- web 前端假定与后端**同源部署**，不再有 `VITE_ApiUrlBase` 等环境变量。
- tauri 的后端地址在 `tauri/vite.config.ts` 中配置（开发默认 `http://localhost:5250`，生产构建必须通过环境变量 `MAARC_API_URL` 指定），通过 Vite `define` 注入为 `__API_URL_BASE__`（见 `tauri/src/appConfig.ts`；安卓 release 必须为 https）。

## 开发调试

### 一键启动（后端 + Web）

```sh
bun dev                # 并行启动 @maarc/server 与 @maarc/web
```

也可以按下文分别启动。

### 后端

```sh
bun run dev:server     # 开发模式，文件变更自动重启
```

### Web 前端

```sh
bun run dev:web
```

开发服务器默认运行在 `http://127.0.0.1:5173`，Vite 代理覆盖 `/api`、`/sudo`、`/chat`、`/collab`、`/proxy` 等路径并支持 WebSocket。

开发调试前通常需要先执行一次 `bun run build`，将前端构建到 `server/dist/`。

### Tauri

```sh
bun run dev:tauri                          # 浏览器开发模式（5174）
bun run --filter @maarc/tauri tauri:dev    # 桌面窗口开发
bun run --filter @maarc/tauri gen:icons    # 生成桌面 / Android 图标
```

详见 [`tauri/README.md`](../tauri/README.md) 与 [`tauri/docs/android-init.md`](../tauri/docs/android-init.md)。

## 常用命令

```sh
# 类型检查
bun run --filter @maarc/server type-check
bun run --filter @maarc/core type-check
bun run --filter @maarc/web type-check
bun run --filter @maarc/tauri type-check

# 测试
bun run --filter @maarc/core test:run

# 构建
bun run build                                  # 输出到 server/dist/
bun run --filter @maarc/web build-here         # 输出到 web/dist/
```

## 数据目录

默认位于 `server/data/`（可用 `MAARC_CONTENT_ROOT` 覆盖），为运行时数据，已被 git 忽略：

| 路径 | 内容 |
| --- | --- |
| `data/database/maarc.db` | SQLite 数据库，表在首次启动时自动创建 / 补齐 |
| `data/Backups/<saveId>/` | 存档历史备份 JSON |
| `data/Miniatures/<saveId>/` | 存档缩略图 PNG |
| `data/Svgs/` | 存档 SVG 文件 |
| `data/UserFiles/` | 用户上传文件及缩略图 |
| `data/ClientApp/` | 桌面客户端产物清单与下载统计 |

## 首次运行

启动后端后访问 `http://localhost:5250/#/sudo`，输入配置中的 `MasterKey` 初始化管理员账号，并保存生成的密码。

## 接口文档

- Swagger UI：`/swagger`
- OpenAPI JSON：`/swagger/v1/swagger.json`
- 聊天 WebSocket：`/chat`
- 协作 WebSocket：`/collab`（HTTP 快照接口：`/collab/snapshot`）

### 上游 AARC 兼容接口（冻结）

`/api/*`、`/sudo/*`、`/dev/*`、`/proxy/*`、`/collab/snapshot` 及 `/mini/*`、`/save-svg/*`、`/userfile/*` 与上游 AARC 的 HTTP 接口保持路径/方法/响应结构兼容，清单冻结在 `server/src/compat/upstreamRoutes.ts`，由 `server/src/tests/upstreamCompat.test.ts`（`bun test`）校验双向一致：删除、改动或在该路径下新增未登记接口都会导致测试失败。

MAARC 自身新增的接口统一放在 **`/maarc/*`** 前缀下（如 `GET /maarc/config`），不要占用上述冻结命名空间。

## UI 与 Material Design

界面遵循 **逻辑与表现分离**：Vue 组件只描述逻辑与语义 class，视觉样式集中在可替换的主题层中。

- 主题入口：`core/src/styles/theme.css`，默认引入 Material Design 3 主题 `core/src/styles/themes/material.css`
- 设计令牌（颜色、圆角、海拔、动效、字体排印、间距）定义在 `themes/material.css` 的 `--md-sys-*` 变量中；替换主题或覆盖这些变量即可整体换肤
- 通用控件提取在 `core/src/components/ui/`：`M3Button`、`M3IconButton`、`M3TextField`、`M3Select`、`M3Card`、`M3Chip`、`M3Switch`、`M3Dialog`，组件不使用 scoped 视觉样式，仅输出 `.md-*` 语义 class
- 原生 `input` / `textarea` / `select` / checkbox / radio / range / color / file 均由主题层按 Material 3 样式统一
- 新页面应优先使用上述控件与令牌，不再硬编码颜色和圆角；复杂自定义页面也应尽量使用语义 class，把皮肤放到主题层

详见 [`core/src/components/ui/README.md`](../core/src/components/ui/README.md)。

## 配置 schema 化

简单配置项通过 [schemastery](https://github.com/shigma/schemastery) schema 描述，并由通用表单组件自动渲染，新增/调整字段时无需重复编写表单模板：

- schema 定义：`core/src/models/schemas/`
  - `editorLocalConfig.ts` / `exportLocalConfig.ts` / `saveConfig.ts` / `paletteConfig.ts`
  - `helpers.ts` 提供标签、说明、分组、条件显示、预设动作、颜色/滑块/数字文本等构建辅助
- 通用渲染器：`core/src/components/sidebars/configs/shared/SchemaConfigForm.vue` 与 `SchemaConfigNode.vue`
- 已迁移：编辑器 / 性能配置、配色、地毯、文本标签、自由点聚合、扩展手柄、拼音转换字段以及多个导出配置面板
- 复杂列表/自定义编辑器（线路样式、图案、数据源、本地文件等）仍保留专用组件，但复用同一配置区域与主题样式
- schema 只负责数据描述与校验，视图只按语义控件渲染；持久化键名、默认值、旧存档兼容与归一化逻辑仍由现有 store 维护

新增配置项时，优先在对应 schema 中声明字段（必要时使用 `when` / `presets` / `writeAs` 等元数据），并确认 `core` 测试与类型检查通过。
