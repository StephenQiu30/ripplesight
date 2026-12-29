---
owner: workspace
status: active
---

# 00 Fumadocs发布设计

主需求见 [FR-00](../requirement/00-知识库访问需求.md)。

## 内容编译

Fumadocs MDX 只编译明确列出的顶层文档和 content。首页二级标题定义领域顺序，domainTree 按需求、设计、PRD、计划归组，未归类页面阻断构建。归档标志从侧栏、搜索、模型目录排除页面。当前不保留归档。

知识库分享图使用 Fumadocs 内置模板和本地 Noto Sans SC 子集。中文标题与说明在构建期间生成 PNG，禁止依赖远程字体。字体原件及许可放在 assets/og-fonts，不加入知识库正文。

## HTTP 协议

/docs 返回 HTML。路径追加 .md 获取原始文件，Accept 为 text/markdown 时 proxy 重写到 /llms.mdx/docs/...md，返回处理后的正文。协商响应禁止共享缓存混用。/api/search 使用官方内置搜索。/llms.txt 提供目录，/llms-full.txt 输出正文。未知路径不回退到首页。

## 信任边界

MDX 可执行，仅构建评审过的仓库文件。静态生成原文，运行时不按用户输入读取磁盘。容器以非 root 运行。

## 单一知识来源

知识库统一存储在 workspace。增加 AGENTS.md、BACKLOG.md 和 README.md 三个顶层发布页。业务运行时提示词、许可证和代码归属说明不发布。
