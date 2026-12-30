"use client";
import { useState } from "react";
import {
  Activity,
  Boxes,
  BrainCircuit,
  CircleAlert,
  CircleHelp,
  Clock3,
  Database,
  DatabaseZap,
  FolderOpen,
  Inbox,
  Layers,
  ListFilter,
  LockKeyhole,
  MessageSquareText,
  RefreshCw,
  ServerCog,
  Unplug,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionTrigger,
  AccordionItem,
} from "./accordion";
import {
  Empty,
  EmptyMedia,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from "./empty";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardAction,
  CardDescription,
} from "./card";
import FadeContent from "./fade-content";

import { names, states } from "@/lib/snapshot";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";
import { Help } from "./help";
import { Button } from "./button";
import { Badge } from "./badge";
import { Skeleton } from "./skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

export type View =
  | { kind: "report"; report: API.Report }
  | { kind: "loading" | "empty" | "error" | "denied" };
type Filter = API.Check["state"] | "all";
const labels = {
  online: "正常",
  offline: "异常",
  unconfigured: "未配置",
  unknown: "待确认",
} as const;
const definitions: Record<
  API.Check["name"],
  [string, string, LucideIcon, string, string]
> = {
  worker: [
    "Worker",
    "任务执行",
    Layers,
    "检查执行进程是否响应存活探针。",
    "核对 RIPPLESIGHT_WORKER_ORIGIN 与执行进程监听地址。",
  ],
  scheduler: [
    "Scheduler",
    "计划调度",
    Clock3,
    "检查调度进程是否响应存活探针。",
    "核对 RIPPLESIGHT_SCHEDULER_ORIGIN 与调度进程监听地址。",
  ],
  agent: [
    "Agent",
    "智能体服务",
    MessageSquareText,
    "检查 NestJS 服务是否返回可识别的诊断结果。",
    "检查 Agent 进程和 RIPPLESIGHT_AGENT_ORIGIN。",
  ],
  pi: [
    "Pi Native",
    "会话运行时",
    Workflow,
    "检查 Agent 能否加载 Pi SDK 的隔离运行时。",
    "请先检查 Agent 服务，再核对 Pi 运行时依赖。",
  ],
  model: [
    "推理模型",
    "模型准入",
    BrainCircuit,
    "模型需配置并验证后才能用于分析。",
    "当前初始化版本未开放模型授权，暂时无法启动推理。",
  ],
  postgresql: [
    "PostgreSQL",
    "业务数据库",
    Database,
    "检查业务运行角色及其对 business 的访问权限。",
    "检查 RIPPLESIGHT_DATABASE_URL 和数据库角色授权。",
  ],
  agent_database: [
    "Prisma",
    "智能体数据库",
    DatabaseZap,
    "检查 Agent 运行角色及其对 agent 的访问权限。",
    "先确认 Agent 已启动，再检查 RIPPLESIGHT_AGENT_DATABASE_URL 和角色授权。",
  ],
  redis: [
    "Redis",
    "缓存与限流",
    Boxes,
    "检查 Redis 能否响应 PING。",
    "检查 RIPPLESIGHT_REDIS_ADDR 和 Redis 实例。",
  ],
  kafka: [
    "Kafka",
    "消息队列",
    ServerCog,
    "检查消息代理能否响应协议请求。",
    "检查 RIPPLESIGHT_KAFKA_ADDR 和消息代理。",
  ],
  minio: [
    "MinIO",
    "对象存储",
    FolderOpen,
    "检查 MinIO 服务的存活探针。",
    "检查 RIPPLESIGHT_MINIO_ORIGIN 和存储进程。",
  ],
};
const groups = ["应用服务", "基础设施"];
const list: Filter[] = ["all", ...states];

function Overview({
  checks,
  filter,
  onFilter,
}: {
  checks: API.Check[];
  filter: Filter;
  onFilter: (f: Filter) => void;
}) {
  const count = (f: Filter) =>
    f === "all" ? checks.length : checks.filter((c) => c.state === f).length;
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>检查概览</CardTitle>
        <CardDescription>
          <span className="font-mono">
            {count("online")} / {checks.length}
          </span>{" "}
          项正常
        </CardDescription>
        <CardAction>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="统计口径">
                <CircleHelp className="text-muted-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>按最近一次检查的结果统计</TooltipContent>
          </Tooltip>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ToggleGroup
          type="single"
          orientation="vertical"
          spacing={1}
          size="lg"
          value={filter}
          onValueChange={(value) => {
            const next = list.find((item) => item === value);
            if (next) onFilter(next);
          }}
          className="w-full"
          aria-label="按状态筛选"
        >
          {list.map((f) => (
            <ToggleGroupItem
              key={f}
              value={f}
              className="w-full justify-start gap-2"
            >
              {f === "all" ? (
                <ListFilter data-icon="inline-start" />
              ) : (
                <span className="dot" data-state={f} />
              )}
              <span>{f === "all" ? "全部" : labels[f]}</span>
              <span className="ml-auto font-mono font-semibold tabular-nums">
                {count(f)}
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </CardContent>
    </Card>
  );
}

function Row({ check }: { check: API.Check }) {
  const [title, detail, Icon, scope, action] = definitions[check.name];
  return (
    <AccordionItem value={check.name} className="service-row">
      <AccordionTrigger className="items-center gap-3">
        <Icon aria-hidden size={16} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-mono">{title}</span>
          <span className="hint">{detail}</span>
        </span>
        <Badge variant="secondary">
          <span className="dot" data-state={check.state} />
          {labels[check.state]}
        </Badge>
      </AccordionTrigger>
      <AccordionContent className="pl-7">
        <p>{scope}</p>
        {check.state !== "online" && <p>{action}</p>}
      </AccordionContent>
    </AccordionItem>
  );
}

function Report({ report }: { report: API.Report }) {
  const [filter, setFilter] = useState<Filter>("all");
  const visible = names
    .map((n) => report.checks.find((c) => c.name === n))
    .filter(
      (c): c is API.Check => !!c && (filter === "all" || c.state === filter),
    );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[218px_minmax(0,1fr)] lg:gap-9">
      <Overview checks={report.checks} filter={filter} onFilter={setFilter} />
      <FadeContent
        key={filter}
        trigger="mount"
        duration={0.14}
        initialOpacity={0.82}
        role="region"
        className="grid min-w-0 gap-6"
        aria-label="检查明细"
        aria-live="polite"
      >
        {visible.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Inbox />
              </EmptyMedia>
              <EmptyTitle>暂无符合条件的检查项</EmptyTitle>
            </EmptyHeader>
            <Button variant="secondary" onClick={() => setFilter("all")}>
              查看全部
            </Button>
          </Empty>
        ) : (
          groups.map((group, i) => {
            const items = visible.filter(
              (c) => (names.indexOf(c.name) < 5 ? 0 : 1) === i,
            );
            if (!items.length) return null;
            return (
              <section key={group}>
                <div className="group-heading">
                  <h2>{group}</h2>
                  <Badge variant="secondary">{items.length}</Badge>
                </div>
                <Accordion type="multiple">
                  {items.map((c) => (
                    <Row key={c.name} check={c} />
                  ))}
                </Accordion>
              </section>
            );
          })
        )}
      </FadeContent>
    </div>
  );
}

const notices = {
  empty: [Inbox, "暂无检查结果", "服务尚未返回检查项，请稍后重新检查。"],
  denied: [LockKeyhole, "无权查看服务状态", "请检查上游诊断服务的访问限制。"],
  error: [
    Unplug,
    "无法获取服务状态",
    "请确认本机 API 已启动且地址配置正确，然后重新检查。",
  ],
} as const;

function Content({ view }: { view: View }) {
  if (view.kind === "report") return <Report report={view.report} />;
  if (view.kind === "loading")
    return (
      <div
        role="status"
        className="grid gap-5 lg:grid-cols-[218px_minmax(0,1fr)] lg:gap-9"
      >
        <span className="sr-only">正在检查</span>
        <Skeleton className="h-48 rounded-2xl md:h-112" />
        <div className="grid gap-5 p-6">
          {names.map((name) => (
            <Skeleton key={name} className="h-8" />
          ))}
        </div>
      </div>
    );
  const [Icon, title, detail] = notices[view.kind];
  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{title}</h2>
        </EmptyTitle>
        <EmptyDescription>{detail}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function StatusPanel({
  view,
  refresh,
}: {
  view: View;
  refresh: () => void;
}) {
  const stamp = view.kind === "report" ? view.report.checked_at : null;
  const loading = view.kind === "loading";
  return (
    <>
      <div className="page-heading">
        <div className="grid gap-1.5">
          <h1>服务状态</h1>
          <div className="text-muted-foreground flex items-center gap-1.5 text-xs sm:text-sm">
            {view.kind === "error" ? (
              <CircleAlert size={14} />
            ) : (
              <Activity size={14} />
            )}
            {stamp ? (
              <time className="font-mono" dateTime={stamp}>
                上次检查{" "}
                {new Date(stamp).toLocaleTimeString("zh-CN", { hour12: false })}
              </time>
            ) : loading ? (
              "正在检查本机服务…"
            ) : (
              "本机服务与依赖"
            )}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Help />
          <Button size="sm" disabled={loading} onClick={refresh}>
            <RefreshCw data-icon="inline-start" />
            {loading ? "检查中" : "重新检查"}
          </Button>
        </div>
      </div>
      <FadeContent
        key={view.kind}
        trigger="mount"
        duration={0.18}
        initialOpacity={0.8}
      >
        <Content view={view} />
      </FadeContent>
    </>
  );
}
