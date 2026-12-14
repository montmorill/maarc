<img src="https://aarc.jowei19.com/aarc-logo.svg" width="150px" style="display:block;margin:auto"/>

<div style="text-align:center;margin-top:15px">
<div style="font-size:22px">先进型抽象线路图画布</div>
Advanced Abstract Route Canvas
</div>

## ⚠重大架构调整⚠

本项目于`2026/9/3`发生了重大架构调整，原`maarc`目录被**拆分**为`@maarc/core`和`@maarc/web`。Fork 项目如果需要同步更新，详情请查看 https://aarc.jowei19.com/#/decoupling-upstream-alert

maarc 核心部分已分离，可自由移植到各种外围实现，例如 electron 或 tauri，或接入自己设计的保存/权限控制/分享/评论功能。

外围实现适配指南：`packages\core\README.md`

## 使用地址
http://aarc.jowei19.com

## 项目地址
[Gitee（本体）](https://gitee.com/au114514/aarc)  
[Github（自动同步镜像）](https://github.com/Aurouscia/aarc)  
- 参与贡献：请查看本文件下面的[贡献代码](#贡献代码)部分
- 寻求帮助：请查看本文件下面的[帮助](#帮助)部分
- 给予鼓励：请在github上给我点个⭐️star，非常感谢！

## 主要功能
- 绘制线条角度为45度整数倍的线路图，以及车站、水体、出站换乘、线路列表等内容
- 客户端跨平台：支持在所有类型设备（PC/平板/手机）上进行编辑，可双指或滚轮缩放视角
- 服务端跨平台：支持在 linux 或 windows 服务器部署

## Roadmap
见 http://aarc.jowei19.com 的首页

## 架构
- 前端：vue3 + vite + ts，API 客户端使用 Eden Treaty
- 后端：Bun + Elysia
- 双向即时通讯：WebSocket（`/chat`、`/collab`，自定义 JSON-RPC 协议）
- ORM：Drizzle + SQLite
- 类型安全 api：Elysia + Eden Treaty（从服务端导出 `App` 类型自动推导）
- API 文档：`@elysiajs/swagger`（Swagger UI：`/swagger`，OpenAPI JSON：`/swagger/v1/swagger.json`）

## 开发和部署
### 前提条件
1. （必需）[Bun](https://bun.sh/) 尽可能新版，用于运行后端 `@maarc/server`
2. （必需）[node客户端](https://nodejs.org/en) 尽可能新版，并确认命令行中有npm命令可用（以及 `pnpm`）
3. [git客户端](https://git-scm.com/downloads) 用来下载代码和提交更新
4. [visual studio code](https://code.visualstudio.com/download) 用来编辑代码
5. 一台服务器，以及关于“如何开网站”的基本常识（docker+nginx） 

### 开发步骤
过程中遇到任何问题，请看本文[帮助](#帮助)部分

1. 下载代码文件  
    - 如果使用git，在命令行中输入`git clone 【本仓库链接】`
2. 进入前端目录(`/@maarc/web`)，按照该目录下的`README.md`文件进行操作，编译前端代码
    - 编译完成后，会自动输出到后端的`wwwroot`目录下
3. 启动后端服务（在 `@maarc/server` 目录运行 `bun run src/index.ts`，默认端口 5250；数据库表会在首次启动时自动创建于 `server/Data/SqliteFiles/aarc.db`）
4. 修改配置（`@maarc/server/appsettings.json`）
    - 如果需要保存配置到git，直接修改（注意其中“必须修改”的部分）
    - 如果不想保存配置到git，可新建 `@maarc/server/appsettingsLocal.json`（git忽略，与 `appsettings.json` 深度合并）
5. 开发

### 部署步骤（linux 服务器）
1. 服务器上安装 [Docker](https://docs.docker.com/engine/install/) 
2. 克隆代码到服务器
    ```bash
    git clone 【本仓库链接】
    cd maarc
    ```
3. 构建镜像
    ```bash
    docker build -t maarc .
    ```
4. 启动容器（示例：映射到主机的 8080 端口）
    ```bash
    docker run -d \
        --name maarc \
        -p 8080:8080 \
        -v $(pwd)/data:/app/Data \
        --restart unless-stopped \
        maarc
    ```
   - `-v $(pwd)/data:/app/Data`：将数据库等数据持久化到主机目录（自行选择合适的位置）
   - 首次启动时数据库表会自动创建，无需手动执行迁移
5. 使用 nginx 反向代理到 8080 端口，配置 SSL 证书

### 初始化账号
1. 记住在`appsettings.json`（或其变体）中填写的`MasterKey`
2. 在地址栏中输入`<域名>/#/sudo`，进入管理页面
3. 点击“初始化管理员账号”
4. 输入管理员账号名称和`MasterKey`，即可初始化账号
5. 复制或记住生成的密码后，才能关闭页面

### 更新数据库架构
数据库表会在后端启动时自动创建/补齐（使用 Drizzle + SQLite）。如果更新代码后出现表/列缺失，重启服务即可。

## 贡献代码
- 本项目可以单独启动前端调试，请参考前端目录中的README.md文件
- 请**与作者充分qq沟通后**再修改代码和提出pr，避免做浪费时间的无用功，作者有义务避免代码库野蛮生长，所以会拒绝计划之外的pr
- 请查看项目根目录的`commit-msg.mjs`，并按照其中的指示设置git钩子，确保提交信息符合conventional commits规范
- 与作者交流，请加本文件[帮助](#帮助)部分中可以联系作者的那个qq群

## 帮助
**部署/开发遇到问题，请加qq群 798877093 联系作者**  
**使用遇到问题，请加qq群 1083848751 联系作者或其他用户**

## 许可证
- **Apache-2.0**
- 可修改源码
- 无需开源衍生版本
- 可商用
- 必须保留版权信息
- 作者免责