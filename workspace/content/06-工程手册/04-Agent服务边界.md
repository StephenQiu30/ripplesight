# 04 Agent服务边界

独立 agent/ 服务随本机实例交付。技术路线为 TypeScript、NestJS、Fastify、Prisma 与 Pi Native，详见[全栈选型](../05-本地热点监测/design/07-全栈选型与契约生成.md)。Prisma 只读写 Agent 自有 schema，业务工具经 Go API 授权。本文只描述设计，尚无运行实现或已核验的 Pi Native 包。

- [用户任务与报告范围](../05-本地热点监测/requirement/02-对话助手与周期报告.md)
- [服务边界、身份与工具协议](../05-本地热点监测/design/02-内置Agent与渠道协议.md)
- [飞书和企业微信验收](../05-本地热点监测/prd/02-双端协作与报告验收.md)
- [Pi Native 预研与实现顺序](../05-本地热点监测/plan/02-助手与报告交付计划.md)

开发前读取[代理规范](../../AGENTS.md)和[系统架构](../../PROJECT.md)。当前进度见 [BACKLOG](../../BACKLOG.md)。
