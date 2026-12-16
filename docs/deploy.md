# 部署指南（Linux）

仓库当前不包含 Dockerfile，可直接使用 Bun 部署。以下以 Linux 服务器 + Nginx 为例。

## 1. 安装与构建

安装 [Bun](https://bun.sh/)，然后克隆仓库并构建前端：

```sh
git clone https://github.com/montmorill/maarc.git
cd maarc
bun install
bun run build
```

`bun run build` 会将前端产物输出到 `server/dist/`，由后端统一托管。

## 2. 生产配置

不要直接修改并提交 `server/config.yaml`，建议新建 `server/config.local.yaml` 覆盖生产配置（已被 git 忽略，与默认配置深度合并）。至少修改 `server:` 段中的：

- `MasterKey`：管理操作主密码
- `Jwt.SecretKey`：JWT 签名密钥

如由 Nginx 终止 HTTPS，请保持 `server.HttpsRedirection.Enabled` 为 `false`；如需后端自行重定向，可按需开启并设置端口。其他配置（SMTP、Turnstile、注册策略、站点公开配置 `site:` 段等）见 `server/config.yaml` 内注释。

## 3. 运行服务

生产启动命令：

```sh
bun run start:server
```

常用环境变量：

| 环境变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务监听端口 | `5250` |
| `HOST` | 服务监听地址 | `0.0.0.0` |
| `MAARC_CONTENT_ROOT` | 配置与 `data/` 的根目录 | 服务进程工作目录 |

使用 systemd、pm2 等进程管理器托管，并确保持久化 `server/data/`（或 `MAARC_CONTENT_ROOT` 指定的目录）。该目录包含 SQLite 数据库、存档备份、缩略图、SVG、用户文件等运行时数据。

## 4. Nginx 反向代理

将域名反向代理到后端端口，并配置 SSL 证书。注意 `/chat`、`/collab` 为 WebSocket 接口，需要设置升级头：

```nginx
server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://127.0.0.1:5250;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

生产环境请配置 HTTPS（如使用 Certbot 申请证书，并补充 `listen 443 ssl` 配置）。

## 5. 初始化管理员

首次启动后访问 `https://<域名>/#/sudo`，输入 `MasterKey` 初始化管理员账号，并妥善保存生成的密码。

## 6. 反向代理到上游 AARC 主站（可选，实验性）

如果希望 **MAARC web 前端** 使用 **上游 AARC 主站** 的后端（而不是本仓库的 `server/`），可以在同源下用 Nginx 同时托管 MAARC web 静态产物并把上游兼容路径反向代理到主站，示例配置见 [`docs/nginx-upstream-proxy.conf`](nginx-upstream-proxy.conf)。

要点：

- 构建静态产物：`bun run --filter @maarc/web build-here`，将 `web/dist/` 部署到 Nginx `root`。
- 反代路径：`/api/`、`/sudo/`、`/dev/`、`/proxy/`、`/mini/`、`/save-svg/`、`/userfile/`、`/collab/snapshot`、`/chat`、`/collab`。
- 开发环境也可先把 Vite 代理指向主站：`DEV_PROXY_TARGET=https://aarc.jowei19.com bun run dev:web`。
- 主站没有 `/maarc/config`：可在 Nginx `root` 放一个 `maarc.config.json`（至少配置主站的 `turnstileSiteKey`），否则前端回退默认配置。
- WebSocket 已统一为 SignalR JSON Hub 协议（前端使用 `@microsoft/signalr`，本地 `server/` 也实现同一协议）。
- 请求格式：前端通过 `core/src/utils/http/upstreamCompatFetch.ts` 把 Eden 的 JSON body 自动适配为上游期望的 `FormData`/query（覆盖登录、`/sudo/*` 以及部分 save/saveFolder/saveComment/userFile/userFavorite 接口）；本地后端也已兼容 FormData/query/JSON 三种格式。
