# 03 Web开发

Web 由 create-next-app 16.5.3 创建，使用 App Router、React 19、TypeScript、Tailwind CSS 4 和 Turbopack。shadcn CLI 4.24.1 以 Radix Nova 初始化。依赖由本目录 pnpm-lock.yaml 固定。

## 本地运行

在 frontend 目录执行 `pnpm install --frozen-lockfile` 后运行 `pnpm dev`。先确认 8666 端口可用。默认连接回环 8667，另有 Go 服务时显式设置 RIPPLESIGHT_API_ORIGIN。生产构建使用 `pnpm build` 和 `pnpm start`。后者在启动 standalone 服务前复制本次构建的静态资源。

本机入口根据本地会话跳转到 /login 或 /workspace。服务诊断入口为 /health。Web 本机账户由独立状态目录管理，未登录的代理请求拒绝为 401。该身份不能代替未来 Go 业务授权。使用临时目录执行自动化注册与测试，禁止读取真实账户或复制浏览器会话。

## 目录

- `src/app` 放路由与页面。原生 JSX 仅限 `src/components/ui` 内。组件选择、交互与测试遵循[代理规范](../../AGENTS.md)。
- `src/api` 只接收生成结果。业务代码调用生成函数，经 `src/request.ts` 统一使用 Axios。服务端代理只读取固定诊断路径。禁止透传任意 URL、原始错误体和浏览器身份头。
- `src/lib/snapshot.ts` 校验诊断响应字段、枚举、服务身份、时间与检查项完整性。非法响应不得显示为正常。
- `tests` 存放边界、契约、文档和浏览器检查。Next 自动生成的协作说明在 next.config.ts 中关闭，工程规则统一在 workspace 维护。

## 生成 API 客户端

1. 在 backend 执行 `go generate ./internal/server`，重启同一工作树的 Go API。
2. 在 frontend 执行 `pnpm openapi:generate`。生成脚本只允许回环服务，比较响应与 Go 嵌入产物的原始字节，校验本地引用、操作名、状态和契约版本。
3. 用 `pnpm openapi:check` 从临时目录比较客户端。禁止手改生成文件。CI 另行验证受控的 Go 契约没有漂移。

当前只放行三个只读 GET。模板保留响应状态联合。新增业务路由或媒体类型之前先扩大[受测范围](../05-本地热点监测/plan/07-全栈重建与预研计划.md)，补齐样本、类型、传输、权限及状态测试。

## 检查

执行 `pnpm lint`、`pnpm typecheck`、`pnpm format:check`、`pnpm test`、`pnpm build`、`pnpm openapi:check`、`pnpm test:browser` 和 `pnpm docs:check`。文档测试需要完整仓库。浏览器验收方法见[视觉验证](05-视觉验证.md)。
