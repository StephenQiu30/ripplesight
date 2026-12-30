# Ripplesight 系统架构

## 系统参与者

个人部署者管理本机实例，内部团队在授权范围内共享主题、事件与处置记录，访客仅能读取明确开放的内容。实施者和审查者通过本机知识库核对合同，不能借知识库获得业务权限。

## 当前运行路径

宿主机运行 Next.js、Go API、Worker、Scheduler 和 NestJS Agent。独立 Compose 提供 PostgreSQL、Redis、Kafka 与 MinIO。Web 提供产品首页和免登录工作台，只转发白名单内的诊断读取。Go API 在检查时聚合进程和基础设施状态。Agent 只检查自身数据库与 Pi 运行时，模型缺失时拒绝就绪。启动方式与可验证范围见[使用指南](content/06-工程手册/00-项目使用指南.md)。

## 全栈重建目标

[选型与接口生成](content/05-本地热点监测/design/07-全栈选型与契约生成.md)是新工程的技术基线。Go API、Worker、Scheduler 与 CLI 统一管理业务。业务 Web 全部重新设计，独立 Agent 使用 NestJS、Fastify、Prisma 与 Pi Native。旧业务源码和页面已移除。下图表示目标职责，任务消费、真实模型、采集与双端推送仍需分项验收。

```mermaid
flowchart LR
  W[Next.js 全新工作台] -->|Umi 生成客户端与 Axios| G[Go Gin API]
  G -->|GORM| B[(PostgreSQL 业务 schema)]
  S[Go Scheduler] --> B
  T[Go CLI] --> B
  B -->|事务发件箱经发布器| K[Kafka]
  K --> R[Go Worker]
  R --> B
  G --> C[Redis]
  R --> M[MinIO]
  F[飞书与企业微信] <--> A[NestJS Fastify Agent]
  A <-->|授权工具与回执| G
  A -->|Prisma| P[(PostgreSQL Agent schema)]
  A --> N[Pi Native 与获准推理服务]
```

图中两份 schema 在同一 PostgreSQL 实例内分角色、分迁移。Web 不持数据库凭据。Agent 仅持 agent schema 运行角色，无 business 角色或业务表访问权。企微、飞书操作遵循[会话协议](content/05-本地热点监测/design/02-内置Agent与渠道协议.md)。Go 注解直接生成 OpenAPI 3.0.x，供 Swagger UI 与 Web 生成工具共同读取。

## 独立知识库

知识库独立构建，无需业务数据库、模型或账号。

```mermaid
flowchart LR
  A[Markdown / MDX] --> B[Fumadocs] --> C[Next.js standalone]
  C --> D[阅读与搜索]
  C --> E[模型目录和原文]
```

## 关键链路

1. 浏览器经业务 Web 的生成客户端访问 Go API。服务端决定身份、可见范围和允许的写入。
2. Scheduler 识别到期任务。Worker 消费 Kafka 消息，处理采集与分析工作。业务状态由 PostgreSQL 决定，消息或缓存不能单独证明任务成功。
3. 原文和证据对象由受权服务读取。公开视图与个人空间分开验证，不能把缺少数据渲染成真实样本。
4. 知识库在 1130 独立提供静态页面和应用内检索。内容只在构建时编译，业务服务不依赖其启动。业务报告导出与项目文档分开。

## 变更决策

接口变更先核对同版本 API 和生成客户端。新增表先明确消费者、生命周期和恢复路径。来源准入、真实模型和通知分别验收。工程 Harness 的执行对象是仓库内变更与检查，知识站没有模型密钥或写入工具。

参阅 [项目工程规范](PROJECT.md) 与 [领域索引](content/index.mdx)。
