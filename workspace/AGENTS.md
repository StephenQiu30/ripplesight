# Ripplesight 代理协作规范

适用于整个仓库，对人和 AI 代理都有效。`CLAUDE.md` 通过导入加载本文件，规则只在 workspace/AGENTS.md 修改。技术架构见 [PROJECT](PROJECT.md)，产品能力见[文档工作区](content/index.mdx)，进度见 [BACKLOG](BACKLOG.md)。

## 当前约定

当前规格只在 [工作区](README.md) 的 content 维护。只发布有效合同，不留历史副本。

视觉以 Ripplesight 设计规范 `workspace/DESIGN.md` 和 [工作区专题](content/index.mdx) 的现行要求为准。已有页面用于核对接口、会话和权限依赖；缺失数据保留设计区块与真实空态，不编造样本。物理删表先验证消费者、备份恢复与迁移。提交与推送遵守 §7。

进入服务前读取本文末尾对应的实施合同。执行与恢复遵守 [代理合同](content/02-工程Harness/design/00-代理执行边界.md)。

## 1. 分工

| 角色         | 负责                                                                 |
| ------------ | -------------------------------------------------------------------- |
| 需求提出者   | 确定方向与优先级；提供账号、凭据和模型名；授权提交与推送             |
| 实施代理     | 按当前需求实现代码与测试，完成 §5 的检查并更新 workspace/BACKLOG.md  |
| 独立审查代理 | 只读核查需求、改动与验证结果，由实施代理修复；不能用自检替代独立审查 |

## 2. 开始改动前

1. 先读 [领域索引](content/index.mdx)、本次任务对应的详细需求、开发PRD、目标设计、包含SPEC开发合同的agent PLAN与当前 BACKLOG，再按实际需要查代码和测试。
2. 按 [SDD 开发规范](content/04-文档模板/00-编写规范.md) 和所属PLAN组织实施，确认本切片的US/FR/AC、输入合同、评审基线及就绪门槛，再按同文件任务开发。如果对应不上或规格冲突，先修所属文档并评审；具体切片和基线记录方式由PLAN说明，不在工程入口统一强制额外提交或固定工作流。提交与推送仍遵守§7，不能为了兼容旧实现保留错误方案。
3. 架构、目录或数据库有变化时，先更新 workspace/PROJECT.md。
4. 工作区里不属于本次任务的修改原样保留，不要覆盖或回退。

## 3. 代码规则

**后端**

- 遵守 PROJECT §5 的分层规则，以及 §6 的数据库规则。
- 按真实的业务切片建文件；没有使用方就不建模块，不预留空包。
- 外部系统的差异才定义 Adapter；复杂且需要复用的查询才拆出 Repository。
- 优先使用官方客户端和标准库；复用开源项目先核对许可及适用范围，改编代码须保留原许可证和作者署名。

### Go 与 Agent 实施要求

- 在 backend 使用 gofmt、go vet、Staticcheck 和标准库 testing。入口只装配进程，分层遵守 PROJECT §5。错误需在边界明确处理，禁止使用 panic 处理外部输入。上下文截止时间覆盖数据库和网络调用，所有连接、任务和临时资源要有可验证的释放路径。
- Gin 注解和 DTO 作为唯一接口生成源。go.mod 锁定工具，原生生成 OpenAPI 3.0.x。禁止中转 Swagger 2、生成后改规范、引入隐式 200 或弱化未知响应。路由、必填字段、状态和媒体类型先用反例验证。
- Agent 采用 NestJS、Fastify、Prisma 与 Pi 高层 SDK。TypeScript 开启 strict。模板、工具与会话生命周期尽量复用 Pi，禁止自行实现第二套模型路由或工具循环。默认空工具，隔离环境、用户目录、资源发现和凭据。未批准模型不能发起真实推理。
- 两侧使用独立运行角色与迁移角色。迁移前验证数据库、有效 schema 和身份。禁止运行时迁移、隐式跨域授权、自动重建旧库或从宿主环境静默读取旧配置。
- 前端与 Agent 各自维护 package.json、pnpm-lock.yaml 和冻结安装。生成物与输入一并核查。框架生成的缓存、临时密钥及本地状态禁止进仓库。

**Web**

- 业务请求只调用 `src/api` 里生成的函数，经由 `src/request.ts`；业务代码不直接导入 Axios，也不用 fetch / XHR。（ESLint 强制）
- 业务页面、复用组件和布局只组合 shadcn/Radix 组件和 `components/ui` 中的语义组件；原生小写 JSX 标签只能出现在 `components/ui`。（ESLint 强制）
- 测试只放在 `frontend/tests`，`src` 不导入测试库。（ESLint 强制）
- 视觉与交互规则见 [工作区专题](content/index.mdx)。
- 不建 `features`、`common`、`patterns`、`shared` 目录。

**接口契约**

- 修改接口时，先启动同一提交的 API，再生成客户端（`pnpm openapi:generate`），最后改前端。生成的文件不要手改。
- Web 按错误的 `code` 和 HTTP 状态分支处理，不靠匹配 `message` 文本；传输层不全局弹提示，也不自动重试写请求。

## 4. 数据、凭据与外部请求

- 测试只用独立的 `hotkey_test_<后缀>` 库，成功或失败后都要删除；绝不能连业务库 `hotkey` 跑测试。
- Token、Cookie、密码、连接字符串不进代码、日志、数据库明文、测试快照或提交；只放在本机受控的 `.env` 类文件或独立的浏览器配置目录里。
- 只采公开内容或本人账号能看到的内容；遇到验证码或风控就停下，不绕过。不调用任何收费接口。
- 测试中的外部请求一律用固定样本代替；真实请求只在验收时由本人授权后进行。

## 5. 完成前必须通过的检查

| 范围       | 命令（在对应目录执行）                                                                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Go         | backend 运行 `gofmt -l cmd internal` 无输出、`go mod verify`、`go mod tidy -diff`、`go vet ./...`、`go run honnef.co/go/tools/cmd/staticcheck@v0.8.2 ./...`、`go test ./...`、支持环境的 `go test -race ./...` 和 `go build -mod=readonly ./cmd/...`                                  |
| Agent      | 在 agent 依次执行 `pnpm install --frozen-lockfile`、`pnpm prisma:validate`、`pnpm prisma:check`、`pnpm lint`、`pnpm format:check`、`pnpm typecheck`、`pnpm test`、`pnpm build`                                                                                                        |
| Web        | `pnpm lint`、`pnpm typecheck`、`pnpm format:check`、`pnpm test`、`pnpm build`                                                                                                                                                                                                         |
| 契约       | backend 执行 `go generate ./internal/server`，核对生成物无差异。启动同版本 API 后在 frontend 执行 `pnpm openapi:check` 和 `pnpm test:browser`                                                                                                                                         |
| 数据库     | 根目录执行 `node scripts/check-isolation.mjs`。验证两种迁移顺序、事务回滚、错误角色、跨 schema 拒绝、撤权及恢复。普通单测跳过的真实驱动测试由该脚本独立运行                                                                                                                           |
| 服务与部署 | 先运行 `node --test scripts/local.test.mjs`。构建两个 Node 服务后执行 `node scripts/check-runtime.mjs`，核验工作台直达和诊断转发时加 `--browser`。变更镜像时按[镜像联调](content/06-工程手册/02-后端开发.md#应用镜像联调)验证网络和启动。临时数据库、卷和运行目录须在成功和失败时清理 |
| 页面       | 修改了 UI 时，在桌面和 390px 宽的窄屏下分别检查正常、空、加载、错误、无权限五种状态，以及键盘操作                                                                                                                                                                                     |
| 文档       | 在 workspace/ 依次执行 pnpm install --frozen-lockfile、pnpm lint、pnpm format:check、pnpm test、pnpm build、pnpm typecheck、pnpm test:standalone，再在 frontend/ 执行 pnpm docs:check。按领域同编号分职责命名，规则见 [编写规范](content/04-文档模板/00-编写规范.md)。                |

检查失败就照实报告，不能把跳过当作通过。

## 6. 什么算“完成”

- **代码完成**：§5 的检查全部通过，并经独立审查。
- **能力可用**：用本机真实数据跑通对应编号需求的验收标准，在 BACKLOG 记录结果、证据和仍未验证的范围。模板按需使用，不要求为每项任务新建能力、决策或验收文件。
- 单元测试、模拟数据或健康检查通过，只能算代码完成，不能算可用。

## 7. 提交与推送

- 未经本人明确授权，不提交、不推送、不创建或合并 PR、不删除远端分支。
- 提交信息格式：`type(scope):中文动宾描述`（冒号后不加空格，≤72 字符）。type 只能是 feat/fix/test/refactor/docs/chore/perf/build/ci/revert；scope 用稳定的小写英文；正文用中文写清改了什么、为什么改、怎么验证的。
- 一个提交只做一件可以独立验收的事；生成物和它的源文件放在同一个提交里。

## 后端实施合同

遵守本文 §3–5 和 [架构](PROJECT.md) §5–6。先核对真实消费者、事务归属、权限与重试边界。使用 go.mod 和 go.sum 锁定的 Go 工具链，测试只连接可销毁的独立库，外部请求使用固定样本。结构变更先验证全新库和恢复路径。

## Agent 实施合同

核对[会话设计](content/05-本地热点监测/design/02-内置Agent与渠道协议.md)和[服务手册](content/06-工程手册/04-Agent服务边界.md)。真实提供方、授权和证据回执分开验收。模拟推理不能计入业务可用性。

## Web 实施合同

遵守本文 §3 和 §5。核对专题和设计后先写 frontend/tests 回归。仅调用生成客户端，页面使用语义组件。变更 API 先核对同版本服务与生成物。交付记录需区分受控样本、真实数据、桌面与 390px 状态。

## Workspace 实施合同

从 [领域索引](content/index.mdx) 定位主 PRD 和设计，再核对需求、计划与证据。按 [编写规范](content/04-文档模板/00-编写规范.md) 更新所属原文和元数据，排期与阻塞写在 workspace/BACKLOG.md。

保持官方 Fumadocs 布局、搜索和内容加载器。修改路由时同时验证原文、协商、模型索引、静态输出与窄屏导航。检查命令见 [验证](README.md#验证)。MDX 只接收可信源码，不把外部内容直接作为可执行组件。
