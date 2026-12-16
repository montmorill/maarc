# 注意
此目录的 API 客户端基于 Eden Treaty：`apiStore.ts` 通过 `treaty<App>()` 直接引用 `@maarc/server` 导出的 `App` 类型，
类型定义与枚举位于 `apiTypes.ts`（由后端 DTO 手动对齐维护），实时通信客户端使用 `@microsoft/signalr`（服务端兼容 ASP.NET SignalR JSON Hub 协议）。
修改后端 DTO 时需要同步检查 `apiTypes.ts` 与 `apiShapesAssert.ts` 的编译期断言。