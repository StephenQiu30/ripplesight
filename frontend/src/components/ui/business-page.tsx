"use client";
import { AlertPreview, Period, Capabilities } from "./planning";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  ChevronRight,
  Check,
  Minus,
  RefreshCw,
} from "lucide-react";
import { pages, type Section } from "@/lib/pages";
import { useStatus } from "@/app/diagnostics";
import { icons } from "./workspace";
import { useDrafts, TopicList, CreateTopic } from "./topic-editor";
import { Button } from "./button";
import { Badge } from "./badge";
import { Skeleton } from "./skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./tabs";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "./empty";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from "./select";

type Area = Exclude<Section, "health">;
type Panel = [string, string, string, Section];
const panels: Partial<Record<Area, Panel[]>> = {
  leaderboard: [
    [
      "模型榜",
      "暂无模型评测结果",
      "还没有可用于比较质量、耗时与成本的评测记录。",
      "settings",
    ],
    [
      "综合榜",
      "综合榜已关闭",
      "默认只关注监测主题，综合热点不参与兴趣分析。",
      "topics",
    ],
  ],
  events: [
    [
      "最近变化",
      "尚无事件时间线",
      "监测尚未启用，无法判断近期变化。",
      "topics",
    ],
    [
      "机会",
      "暂无机会信号",
      "需要先取得可用证据，再评估增长与传播。",
      "content",
    ],
    ["风险", "暂无风险判断", "没有已完成分析的事件，风险水平未知。", "alerts"],
  ],
  content: [
    ["原帖", "暂无原帖版本", "尚未从获准的来源采集材料。", "sources"],
    ["评论链", "暂无评论记录", "采集评论后可查看原帖与父级回复。", "jobs"],
    ["更正", "暂无更正记录", "更正将关联原始证据版本和事件修订。", "events"],
  ],
  sources: [
    [
      "来源授权",
      "尚未接入来源",
      "当前实例没有可验证的来源授权，无法启动监测。",
      "settings",
    ],
    [
      "能力与额度",
      "暂无能力清单",
      "搜索、榜单、评论和详情需要分别验证访问许可和限额。",
      "health",
    ],
  ],
  jobs: [
    [
      "运行记录",
      "尚未执行采集",
      "先确认主题和来源。没有任务记录时，命中数未知。",
      "topics",
    ],
    [
      "覆盖缺口",
      "尚无覆盖窗口",
      "需要实际执行记录才能定位漏轮和补采范围。",
      "sources",
    ],
    [
      "操作回执",
      "暂无操作回执",
      "提交任务后才能核对执行结果和实际用量。",
      "health",
    ],
  ],
  alerts: [
    [
      "待处置",
      "没有可认领的提醒",
      "提醒规则尚未启用，当前无法判断风险。",
      "events",
    ],
    ["规则预览", "", "", "topics"],
    ["已解决", "暂无结案记录", "处置记录与消息的送达状态分别保存。", "reports"],
    [
      "通知目标",
      "尚未绑定通知目标",
      "当前没有已验证的飞书或企业微信会话。",
      "agent",
    ],
  ],
  reports: [
    ["日报", "尚无日报", "启用监测后才有可汇总的每日材料。", "topics"],
    ["周报", "尚无周报", "暂无可回顾的事件变化与处置记录。", "alerts"],
    ["月报", "尚无月报", "尚无可核对的月度覆盖范围与证据。", "jobs"],
  ],
  agent: [
    [
      "会话",
      "尚未开放对话",
      "当前没有获准的模型会话。请核对助手服务与模型配置。",
      "settings",
    ],
    [
      "渠道绑定",
      "尚未绑定渠道",
      "飞书与企业微信均未连接，消息不会外发。",
      "team",
    ],
    [
      "待确认",
      "暂无待确认操作",
      "涉及搜索、发送和修改规则的请求需要单独确认。",
      "topics",
    ],
  ],
  data: [
    ["共享", "暂无共享记录", "当前主题草稿仅在本机编辑。", "team"],
    [
      "导出",
      "暂无导出任务",
      "尚未接入证据导出服务。主题草稿可在主题页单独下载。",
      "topics",
    ],
    ["清理", "暂无清理记录", "尚未开放删除预览与清理操作。", "settings"],
    ["审计", "暂无审计回执", "当前没有可核对的服务端操作记录。", "jobs"],
  ],
};
const checks: Record<API.Check["name"], string> = {
  worker: "任务执行",
  scheduler: "计划调度",
  agent: "助手服务",
  pi: "Pi 会话",
  model: "推理模型",
  postgresql: "业务数据库",
  agent_database: "助手数据库",
  redis: "缓存",
  kafka: "消息队列",
  minio: "对象存储",
};
const states = {
  online: "正常",
  offline: "异常",
  unknown: "待确认",
  unconfigured: "未配置",
};
function Go({ to }: { to: Section }) {
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={"/" + to}>
        {pages[to]}
        <ArrowRight data-icon="inline-end" />
      </Link>
    </Button>
  );
}
const subscribeZone = () => () => {};
function Scope() {
  const zone = useSyncExternalStore(
    subscribeZone,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "本地时间",
  );
  const { items } = useDrafts();
  const [range, setRange] = useState("今天");
  return (
    <div className="tools">
      <Select defaultValue="all">
        <SelectTrigger aria-label="主题">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="all">全部主题</SelectItem>
            {items.map((d) => (
              <SelectItem key={d.id} disabled value={d.id}>
                {d.topic}（草稿）
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Select value={range} onValueChange={setRange}>
        <SelectTrigger aria-label="时间范围">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {["今天", "近 24 小时", "近 7 天", "近 30 天"].map((t) => (
              <SelectItem value={t} key={t}>
                {t}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <span className="hint">
        {zone} · {range}无覆盖记录
      </span>
    </div>
  );
}
function Start() {
  const { items } = useDrafts();
  const steps: [Section, string, string][] = [
    [
      "topics",
      items.length ? "查看主题草稿" : "建立监测主题",
      items.length ? items.length + " 份草稿，均未启用" : "添加种子词与排除词",
    ],
    ["sources", "核对来源权限", "尚无获准来源"],
    ["settings", "检查分析能力", "核对处理位置和模型状态"],
  ];
  const targets: [Section, string][] = [
    ["events", "热点事件"],
    ["alerts", "待处置"],
    ["jobs", "监测覆盖"],
    ["reports", "最新报告"],
  ];
  return (
    <>
      <Scope />
      <div className="metrics">
        {targets.map(([id, title]) => (
          <Link href={"/" + id} key={id}>
            <span>
              {title}
              <ChevronRight size={14} />
            </span>
            <strong aria-label="未知">—</strong>
          </Link>
        ))}
      </div>
      <section className="setup">
        <h2>开始监测</h2>
        {steps.map(([id, title, detail], i) => (
          <Link key={id} href={"/" + id}>
            <span className="step">
              {i === 0 && items.length ? <Check size={14} /> : i + 1}
            </span>
            <div>
              <strong>{title}</strong>
              <p>{detail}</p>
            </div>
            <ChevronRight size={16} />
          </Link>
        ))}
      </section>
      <section className="setup">
        <h2>最新信号</h2>
        <p>监测尚未启用，暂时无法判断机会与风险。</p>
      </section>
    </>
  );
}
function Discover() {
  const { items, edit } = useDrafts();
  const terms = Array.from(
    new Set(
      items.flatMap((d) =>
        [d.seeds, d.aliases]
          .join(",")
          .split(/[,，、\n]/)
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    ),
  );
  return (
    <Tabs defaultValue="terms">
      <TabsList variant="line">
        <TabsTrigger value="terms">关注词</TabsTrigger>
        <TabsTrigger value="candidates">扩散候选</TabsTrigger>
      </TabsList>
      <TabsContent value="terms">
        <p className="hint">
          来自当前主题草稿，仅在本机整理。点击词条查看关联主题。
        </p>
        {terms.length ? (
          terms.map((term) => (
            <details key={term} className="border-b py-3 text-sm">
              <summary className="cursor-pointer">{term}</summary>
              {items
                .filter((d) =>
                  [d.seeds, d.aliases]
                    .join(",")
                    .split(/[,，、\n]/)
                    .some((w) => w.trim() === term),
                )
                .map((d) => (
                  <Button key={d.id} variant="link" onClick={() => edit(d)}>
                    {d.topic}
                  </Button>
                ))}
            </details>
          ))
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>尚未添加关注词</EmptyTitle>
              <EmptyDescription>
                从主题的种子词和别名开始探索。
              </EmptyDescription>
            </EmptyHeader>
            <CreateTopic />
          </Empty>
        )}
      </TabsContent>
      <TabsContent value="candidates">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>暂无候选词</EmptyTitle>
            <EmptyDescription>
              需要获准的本地材料才能生成关联路径。外搜默认关闭。
            </EmptyDescription>
          </EmptyHeader>
          <Go to="sources" />
        </Empty>
      </TabsContent>
    </Tabs>
  );
}
function Collection({ section, rows }: { section: Area; rows: Panel[] }) {
  const Icon = icons[section];
  return (
    <>
      {["events", "jobs", "content", "alerts"].includes(section) && <Scope />}
      <Tabs defaultValue={rows[0][0]}>
        <TabsList variant="line">
          {rows.map(([label]) => (
            <TabsTrigger key={label} value={label}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {rows.map(([label, title, detail, to]) => (
          <TabsContent key={label} value={label}>
            {section === "reports" && <Period label={label} />}
            {label === "规则预览" ? (
              <AlertPreview />
            ) : label === "能力与额度" ? (
              <Capabilities />
            ) : (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Icon />
                  </EmptyMedia>
                  <EmptyTitle>{title}</EmptyTitle>
                  <EmptyDescription>{detail}</EmptyDescription>
                </EmptyHeader>
                <Go to={to} />
              </Empty>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
export function BusinessPage({
  section,
  name,
}: {
  section: Area;
  name: string;
}) {
  const { view, refresh } = useStatus();
  const rows = panels[section];
  const settings = section === "settings";
  const related: Partial<Record<Area, API.Check["name"][]>> = {
    jobs: ["worker", "scheduler", "kafka"],
    agent: ["agent", "pi", "model"],
    data: ["postgresql", "minio"],
    sources: ["worker", "redis"],
    reports: ["scheduler", "model"],
    events: ["model"],
    content: ["postgresql", "minio"],
    alerts: ["scheduler", "worker"],
  };
  const dependencies = related[section];
  const report = view.kind === "report" ? view.report : null;
  const denied = view.kind === "denied";
  return (
    <>
      <div className="page-heading">
        <h1>{pages[section]}</h1>
        {!denied && (section === "workspace" || section === "topics") && (
          <CreateTopic />
        )}
      </div>
      {denied ? (
        <Empty role="alert">
          <EmptyHeader>
            <EmptyTitle>无权读取实例状态</EmptyTitle>
            <EmptyDescription>请核对本机账户权限。</EmptyDescription>
          </EmptyHeader>
          <Button onClick={refresh}>重新检查</Button>
        </Empty>
      ) : (
        <>
          {section === "workspace" && <Start />}
          {section === "topics" && <TopicList />}
          {section === "favorites" && (
            <>
              <TopicList favorites />
              <div>
                <Go to="topics" />
              </div>
            </>
          )}
          {section === "discover" && <Discover />}
          {rows && <Collection section={section} rows={rows} />}
          {section === "team" && (
            <>
              <div className="record">
                <div>
                  <h2>{name}</h2>
                  <p>本机管理员</p>
                </div>
                <Badge variant="secondary">当前账户</Badge>
              </div>
              <p className="hint">
                成员邀请和团队授权尚未接入，当前仅允许本机账户访问。
              </p>
            </>
          )}
          {settings && (
            <>
              <dl className="facts">
                <div>
                  <dt>访问范围</dt>
                  <dd>仅本机</dd>
                </div>
                <div>
                  <dt>会话有效期</dt>
                  <dd>8 小时</dd>
                </div>
                <div>
                  <dt>模型处理位置</dt>
                  <dd>未经验证</dd>
                </div>
                <div>
                  <dt>外部搜索</dt>
                  <dd>未授权</dd>
                </div>
              </dl>
              {report && (
                <section className="setup">
                  <h2>服务与依赖</h2>
                  {report.checks.map((c) => (
                    <Link key={c.name} href="/health">
                      {checks[c.name]}
                      <span className="ml-auto">{states[c.state]}</span>
                      <ChevronRight size={14} />
                    </Link>
                  ))}
                </section>
              )}
            </>
          )}
          {dependencies && report && (
            <section className="setup">
              <h2>相关服务</h2>
              {dependencies.map((k) => {
                const c = report.checks.find((check) => check.name === k);
                return (
                  c && (
                    <Link key={k} href="/health">
                      {checks[k]}
                      <span className="ml-auto">{states[c.state]}</span>
                      <ChevronRight size={14} />
                    </Link>
                  )
                );
              })}
            </section>
          )}
          <div className="probe" aria-live="polite">
            {view.kind === "loading" ? (
              <Skeleton
                role="status"
                aria-label="正在读取实例状态"
                className="h-4 w-44"
              />
            ) : report ? (
              <Link href="/health">
                <span className="probe-dot" />
                {
                  report.checks.filter((c) => c.state === "online").length
                } / {report.checks.length} 项服务正常 ·{" "}
                {new Date(report.checked_at).toLocaleTimeString("zh-CN", {
                  hour12: false,
                })}{" "}
                检查
              </Link>
            ) : (
              <span>
                <Minus size={14} />
                {view.kind === "empty" ? "暂无检查结果" : "无法读取实例状态"}
              </span>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={view.kind === "loading"}
              aria-label="刷新实例状态"
              onClick={refresh}
            >
              <RefreshCw />
            </Button>
          </div>
        </>
      )}
    </>
  );
}
