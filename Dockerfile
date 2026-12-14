# 阶段一：构建前端（类型检查需要引用 aarc-server 的 Eden 类型）
FROM mcr.azure.cn/azurelinux/base/nodejs:24 AS frontend-build
WORKDIR /web

# 复制 workspace 配置与各包依赖文件
COPY pnpm-workspace.yaml .npmrc package.json pnpm-lock.yaml* ./
COPY aarc-web/package.json aarc-web/
COPY aarc-core/package.json aarc-core/
COPY aarc-tauri/package.json aarc-tauri/
COPY aarc-server/package.json aarc-server/

# 安装 pnpm 并安装依赖
RUN npm install -g pnpm --registry=https://registry.npmmirror.com
RUN pnpm install --frozen-lockfile

# 复制前端与服务端源码（服务端仅提供 Eden App 类型给 type-check 使用）
COPY aarc-web/ aarc-web/
COPY aarc-core/ aarc-core/
COPY aarc-server/ aarc-server/

ENV CI=true
RUN pnpm --filter aarc-web build-here

# 阶段二：安装后端依赖
FROM oven/bun:1 AS server-build
WORKDIR /app

COPY aarc-server/package.json ./
RUN bun install --production --registry=https://registry.npmmirror.com
COPY aarc-server/ ./

# 阶段三：运行
FROM oven/bun:1 AS runtime
WORKDIR /app

# 复制后端源码与依赖（aarc-server 相对内容根读取 Data/、appsettings.json）
COPY --from=server-build /app ./

# 复制前端构建产物到 wwwroot（Elysia 静态文件根目录）
COPY --from=frontend-build /web/aarc-web/dist ./wwwroot

ENV PORT=8080
ENV HOST=0.0.0.0
EXPOSE 8080

ENTRYPOINT ["bun", "run", "src/index.ts"]

# 客户端下载量统计（Data/ClientApp/clientDownloadStats.json）保存在容器层内，
# 容器重建/重新创建后会重置为 0。
# 如需长期统计，运行时 bind mount 该文件（宿主上先创建好一个内容为 {} 的文件）：
#   docker run ... -v /宿主路径/clientDownloadStats.json:/app/Data/ClientApp/clientDownloadStats.json ...
