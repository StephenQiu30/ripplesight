# 04 Agent服务边界

独立 agent/ 服务随本机实例交付。NestJS 以 Fastify 提供本机接口，TypeScript 嵌入 `@earendil-works/pi-coding-agent`。通过 Pi 原生会话、模型、工具、扩展与提示模板实现问答和周期报告。Prisma 仅管理 Agent 自有 schema，业务授权归 Go。具体选型见[全栈设计](../05-本地热点监测/design/07-全栈选型与契约生成.md)。开发前区分预研样本、工程接入和业务验收。

- [用户任务与报告范围](../05-本地热点监测/requirement/02-对话助手与周期报告.md)
- [服务边界、身份与工具协议](../05-本地热点监测/design/02-内置Agent与渠道协议.md)
- [飞书和企业微信验收](../05-本地热点监测/prd/02-双端协作与报告验收.md)
- [Pi Native 预研与实现顺序](../05-本地热点监测/plan/02-助手与报告交付计划.md)

开发前读取[代理规范](../../AGENTS.md)和[系统架构](../../PROJECT.md)。当前进度见 [BACKLOG](../../BACKLOG.md)。
