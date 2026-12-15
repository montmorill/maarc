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

`bun run build` 会将前端产物输出到 `server/wwwroot/`，由后端统一托管。

## 2. 生产配置

不要直接修改并提交 `server/appsettings.json`，建议新建 `server/appsettingsLocal.json` 覆盖生产配置（已被 git 忽略）。至少修改：

- `MasterKey`：管理操作主密码
- `Jwt.SecretKey`：JWT 签名密钥

如由 Nginx 终止 HTTPS，请保持 `HttpsRedirection.Enabled` 为 `false`；如需后端自行重定向，可按需开启并设置端口。其他配置（SMTP、Turnstile、注册策略等）见 `server/appsettings.json` 内注释。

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
| `MAARC_CONTENT_ROOT` | 配置与 `Data/` 的根目录 | 服务进程工作目录 |

使用 systemd、pm2 等进程管理器托管，并确保持久化 `server/Data/`（或 `MAARC_CONTENT_ROOT` 指定的目录）。该目录包含 SQLite 数据库、存档备份、缩略图、SVG、用户文件等运行时数据。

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
