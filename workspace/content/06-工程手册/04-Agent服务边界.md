# 04 Agent 服务边界

Agent 随本机 Ripplesight 实例交付，作为独立进程运行。工程由 Nest CLI 12.1.0 创建，采用 TypeScript ESM、NestJS 12、Fastify 5 和 Prisma 7。Pi Native 的应用入口是 `@earendil-works/pi-coding-agent` 1.12.0 的 `createAgentSession`。版本与依赖以 agent 目录中的锁文件为准。

## 构建与运行

在 agent 目录执行以下命令。首次安装需要生成 Prisma 客户端，生成目录无需提交。离线生成不需要数据库账号。

```sh
pnpm install --frozen-lockfile
pnpm prisma:validate
pnpm prisma:check
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

`prisma:check` 连续生成客户端并核对输出摘要。开发时修改 schema 后可单独运行 `pnpm prisma:generate`。单独运行 `pnpm start` 可观察缺配置状态。需要数据库时按[快速开始](00-项目使用指南.md#快速开始)初始化，在仓库根运行 `node scripts/local.mjs agent`。不要同时启动两个占用相同端口的进程。

Agent 的 Dockerfile 使用 Node.js 24 Debian Bookworm slim。实测 Prisma CLI 7.10.1 生成客户端时未识别系统库版本，构建阶段补充 libssl3 后告警消失。最终阶段单独复制生产依赖和构建产物，以 node 用户运行，通过 Prisma 的 pg 适配器访问数据库。迁移命令保留在宿主机。驱动与运行镜像的选择见 [Prisma 容器部署指南](https://www.prisma.io/docs/guides/deployment/docker)。

| 检查 | 当前含义 |
| --- | --- |
| `GET /health/live` | 默认在回环端口 8668 返回 200，标识进程为 agent |
| `GET /health/ready` | 未配置获准模型时返回 503 与 AGENT_NOT_READY，分别列出 pi、database 和 model |
| Go 诊断页 | 区分进程、Pi 运行时、Agent 数据库和模型状态。数据库或 SDK 就绪不能证明有权调用模型 |

## 隔离边界

- 入口在加载 Pi 前清理继承的环境变量，使用临时用户目录。Pi 运行时只使用显式内存凭据，禁用网络模型发现和预热。会话由 SDK 创建，使用空工具、空资源加载器、内存会话和指定模型。禁止自行实现第二套会话循环，禁止发现用户个人扩展、技能或系统命令。
- 固定样本检验会话创建、重载、拒绝未知模型和释放。模型推理、业务工具、对话记忆、飞书与企微连接以及周期报告尚未开放。真实服务需要部署者指定模型和授权范围。PI_OFFLINE 只是 SDK 设置，不能充当出站访问控制。
- Prisma 只使用 agent schema。运行角色不能迁移，迁移角色不能提供业务查询。新库显式执行 `node scripts/local.mjs migrate`。跨域访问通过 Go 的授权工具实现，禁止直接查询 business。验证两种迁移顺序和拒绝路径见[后端开发](02-后端开发.md#数据库)。
- 上报故障只记录状态与错误码，不附密钥、连接参数、原始材料或会话全文。进程正常关闭时释放客户端、会话与临时资源。通过本机启动器运行时，启动器还会在子进程关闭后清理专用临时目录，覆盖启动失败和 Windows 强制终止路径。

## 产品与验收

先核对[服务边界、身份与工具协议](../05-本地热点监测/design/02-内置Agent与渠道协议.md)和[Pi Native 预研与实现顺序](../05-本地热点监测/plan/02-助手与报告交付计划.md)。按[用户任务与报告范围](../05-本地热点监测/requirement/02-对话助手与周期报告.md)及[飞书和企业微信验收](../05-本地热点监测/prd/02-双端协作与报告验收.md)分别核实授权、事实引用与收件结果。工程验证和真实可用范围记录在 [BACKLOG](../../BACKLOG.md)。
