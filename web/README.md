# 前端目录

- 如果使用vscode且需要编辑代码，建议安装插件`Vue-Official`
- 前端 API 客户端使用 Eden Treaty，类型直接从 `@maarc/server` 的 Elysia App 推导，不再需要生成 `apiGenerated.ts`

## 准备

1. 确保本地安装了`node.js`尽可能新的稳定版本
2. 安装 Bun（如果尚未安装，见 https://bun.sh/docs/installation）
3. 在本目录打开命令行，运行 `bun install`，会自动使用国内镜像源

### 连接本地后端

1. 先启动 `@maarc/server`（在 `@maarc/server` 目录运行 `bun run src/index.ts`，默认端口 5250）
2. 开发代理目标默认是线上后端，启动前端时用 `DEV_PROXY_TARGET` 环境变量覆盖：

    ```powershell
    $env:DEV_PROXY_TARGET = "http://localhost:5250"; bun run dev
    ```
    ```sh
    DEV_PROXY_TARGET=http://localhost:5250 bun run dev
    ```

### 注意

如果拉取了代码更新，且运行时发现问题，大概率是 npm 依赖项有更新：需要重新`bun install`

## 编译

编译前端代码
```bash
npm run build # 结果会输出到后端的wwwroot目录下
# 或
npm run build-here # 结果会输出到./dist目录下
```

## 调试

**（注意：启动调试前必须先编译一次）**  
启动一个调试服务器，以便观察代码更改的效果
```bash
npm run dev
```
命令行会输出一个访问地址，`ctrl+点击`即可打开

## 开发备忘录

- ⚠️注意：不要将fs、execa等仅在node使用的模块导入运行时代码（直接或间接），否则会出现难以辨认的打包/运行时问题
- 如果前后端域名不一致，导出可能会失败，因为canvas上如果有跨域图片，会被认为是“污染的”（tainted），浏览器会拒绝导出

## RoadMap

- 本目录未来会拆分为`core`、`web`两个目录，分离编辑器核心和其他的外围部分，并改为workspace