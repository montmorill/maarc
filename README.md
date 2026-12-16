<div align="center">
  <img src="./web/public/maarc-logo.svg" width="132" alt="MAARC Logo" />
  <h1>MAARC</h1>
  <p><strong>montmorill 的 AARC</strong><br />先进型抽象线路图画布 · Advanced Abstract Route Canvas</p>
  <p>
    <img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" />
    <img alt="Bun" src="https://img.shields.io/badge/Bun-%E2%89%A51.4-black?logo=bun&logoColor=white" />
    <img alt="Vue" src="https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white" />
  </p>
</div>

MAARC 是一个面向**线路图绘制**的跨平台 Web / 桌面编辑器，支持 45° 整数倍线路图、车站、水体、出站换乘等内容，并提供账号、存档、分享与多人协作功能。项目以 **Bun workspaces** 组织，核心 `@maarc/core` 可复用于 Web、Tauri 等宿主。

## 关于 MAARC 与 AARC

> [!NOTE]
> MAARC 是 AARC 的个人衍生分支，名称含义为 *montmorill 的 AARC*。

- 上游 AARC（Aurouscia / Au / au114514）：[Gitee](https://gitee.com/au114514/aarc) · [GitHub 镜像](https://github.com/Aurouscia/aarc) · [原站点](https://aarc.jowei19.com)
- 本仓库：[montmorill/maarc](https://github.com/montmorill/maarc)
- 独立维护，不代表 AARC 官方，也不存在与原作者之间的隶属或背书关系。
- 相对上游的主要修改：更名与 `@maarc/*` 包体系、目录重组、后端重写为 Bun + Elysia + Drizzle + SQLite、前端切换 Eden Treaty、依赖与构建迁移到 Bun workspaces、补充 Tauri 宿主。

## 项目结构

| 包 | 说明 |
| --- | --- |
| `server/` · `@maarc/server` | Bun + Elysia 后端：HTTP API、JWT 鉴权、WebSocket、Swagger、静态资源托管 |
| `core/` · `@maarc/core` | 编辑器核心：`Cvs.vue` / `Menu.vue` 及 models、渲染、交互、组件与测试 |
| `web/` · `@maarc/web` | Web 宿主：页面、路由、账号、存档、评论等站点业务 |
| `tauri/` · `@maarc/tauri` | Tauri 桌面 / Android 宿主（最小实现，开发中） |

## 快速开始

```sh
bun install
bun run build
bun run start:server
```

构建产物输出到 `server/dist/`，默认监听 `http://localhost:5250`。首次运行前请修改 `server/config.yaml`（或新建 `server/config.local.yaml`）中 `server.master-key` 与 `server.jwt.secret-key`，随后访问 `/#/sudo` 初始化管理员。

- [开发指南](docs/develop.md)：环境要求、配置、前后端调试、数据目录与常用命令
- [部署指南](docs/deploy.md)：Linux 部署、进程管理与 Nginx / WebSocket 配置
- 包级文档：[`core/README.md`](core/README.md) · [`web/README.md`](web/README.md) · [`tauri/README.md`](tauri/README.md) · [解耦设计记录](web/docs/decoupling/decoupling.md)

## 许可证

本项目依据 **Apache License 2.0** 开源，完整条款见 [`LICENSE.txt`](LICENSE.txt)。

原始 AARC 版权声明保留于 `LICENSE.txt`：`Copyright 2024-2026 Aurouscia(Au/au114514)`。MAARC 的修改与新增部分同样按 Apache-2.0 发布，并按第 4(b) 条作为对原作品的修改版本提供。
