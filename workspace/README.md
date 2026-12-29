# Ripplesight 知识库

[领域索引](content/index.mdx) · [架构](ARCHITECTURE.md) · [工程规范](PROJECT.md) · [维护规则](AGENTS.md) · [交付进度](BACKLOG.md) · [项目使用指南](content/06-工程手册/00-项目使用指南.md)

## 阅读与部署

从仓库根目录运行 `docker compose -f docker-compose-workspace.yml up -d --build --wait workspace`，访问 [知识库](http://127.0.0.1:1130/docs) 和 [知识地图](http://127.0.0.1:1130/design/workspace/guide.html)。开发时使用 Node 24，在 workspace 执行 `pnpm install --frozen-lockfile` 和 `pnpm dev`。本地与容器共用 1130 端口。容器构建仅传入 workspace 目录。

## AI 阅读

从 /llms.txt 选择领域，按需读取 /docs/architecture.md、/docs/project.md 和专题原文。需要编译后的正文时请求 Accept 为 text/markdown 或访问 /llms.mdx/docs/architecture.md。全量输入使用 /llms-full.txt。内置检索使用 /api/search?query=知识库。服务不执行代理任务。

## 验证

依次运行 pnpm lint、pnpm format:check、pnpm test、pnpm build、pnpm typecheck、pnpm test:standalone。内容检查需完整仓库。独立服务测试使用动态回环端口，核对整站链接、缓存隔离和原文字节。

## 来源

基于 [Stephen Qiu 的 Glowloom workspace](https://github.com/StephenQiu30/glowloom/tree/b0173bd2afb6defdac178b5c4bb95fd043ecb73d/workspace) 改编，沿用应用、组件、配置、锁文件与测试，保留 [MIT 许可和署名](LICENSE.glowloom)。领域内容与治理边界由 Ripplesight 维护。
