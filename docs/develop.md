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

- `server/appsettings.json`：默认配置
- `server/appsettingsLocal.json`：可选的本地覆盖配置（已 git 忽略，与默认配置深度合并）

本地开发通常无需改动数据库配置；务必不要将生产环境的 `MasterKey`、`Jwt.SecretKey` 提交到仓库。

| 环境变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务监听端口 | `5250` |
| `HOST` | 服务监听地址 | `0.0.0.0` |
| `MAARC_CONTENT_ROOT` | 配置与 `Data/` 的根目录 | 服务进程工作目录 |

通过根脚本启动时，工作目录为 `server/`，数据默认位于 `server/Data/`。

### 前端

前端配置位于 `web/env/` 下的 `.env*` 文件。本地开发时创建 `web/env/.env.development.local`：

```env
VITE_DevProxyTarget = "http://localhost:5250"
```

`web/env/toggleLocalEnvFile.ts` 可用于切换该本地环境文件。

## 开发调试

### 后端

```sh
bun run dev:server     # 开发模式，文件变更自动重启
```

### Web 前端

```sh
bun run --filter @maarc/web dev
```

开发服务器默认运行在 `http://127.0.0.1:5173`，Vite 代理覆盖 `/api`、`/sudo`、`/chat`、`/collab`、`/proxy` 等路径并支持 WebSocket。

开发调试前通常需要先执行一次 `bun run build`，将前端构建到 `server/wwwroot/`。

### Tauri

```sh
bun run --filter @maarc/tauri dev          # 浏览器开发模式（5174）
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
bun run build                                  # 输出到 server/wwwroot/
bun run --filter @maarc/web build-here         # 输出到 web/dist/
```

## 数据目录

默认位于 `server/Data/`（可用 `MAARC_CONTENT_ROOT` 覆盖），为运行时数据，已被 git 忽略：

| 路径 | 内容 |
| --- | --- |
| `Data/SqliteFiles/aarc.db` | SQLite 数据库，表在首次启动时自动创建 / 补齐 |
| `Data/Backups/<saveId>/` | 存档历史备份 JSON |
| `Data/Miniatures/<saveId>/` | 存档缩略图 PNG |
| `Data/Svgs/` | 存档 SVG 文件 |
| `Data/UserFiles/` | 用户上传文件及缩略图 |
| `Data/ClientApp/` | 桌面客户端产物清单与下载统计 |

## 首次运行

启动后端后访问 `http://localhost:5250/#/sudo`，输入配置中的 `MasterKey` 初始化管理员账号，并保存生成的密码。

## 接口文档

- Swagger UI：`/swagger`
- OpenAPI JSON：`/swagger/v1/swagger.json`
- 聊天 WebSocket：`/chat`
- 协作 WebSocket：`/collab`（HTTP 快照接口：`/collab/snapshot`）
