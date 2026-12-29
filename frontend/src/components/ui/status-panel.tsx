"use client";
import { useState } from "react";
import {
  Activity,
  Boxes,
  BrainCircuit,
  ChevronDown,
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
import { Accordion } from "radix-ui";
import { cn } from "@/lib/utils";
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
    "模型需经管理员配置并验证后才能用于分析。",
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
  const ordered = states.flatMap((s) => checks.filter((c) => c.state === s));
  const count = (f: Filter) =>
    f === "all" ? checks.length : checks.filter((c) => c.state === f).length;
  return (
    <aside className="p-1 md:sticky md:top-6 md:pr-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">检查概览</h2>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="统计口径">
              <CircleHelp className="text-muted-foreground" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>按最近一次检查的结果统计</TooltipContent>
        </Tooltip>
      </div>
      <div className="overview">
        <div className="relative mx-auto grid aspect-square w-full max-w-[158px] place-items-center">
          <svg
            viewBox="0 0 120 120"
            className="absolute inset-0 w-full -rotate-90"
            aria-hidden="true"
          >
            {ordered.map((c, i) => (
              <circle
                key={c.name}
                className="arc"
                data-state={c.state}
                cx="60"
                cy="60"
                r="53"
                fill="none"
                strokeWidth="6"
                pathLength="100"
                strokeDasharray={`${100 / checks.length - 1.15} 100`}
                strokeDashoffset={(-100 * i) / checks.length}
              />
            ))}
          </svg>
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-baseline gap-1.5 font-semibold tabular-nums">
              <span className="text-4xl sm:text-[42px]">{count("online")}</span>
              <span className="text-muted-foreground text-base font-medium">
                / {checks.length}
              </span>
            </div>
            <span className="text-muted-foreground text-xs sm:text-sm">
              检查正常
            </span>
          </div>
        </div>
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
            <ToggleGroupItem key={f} value={f} className="filter-button">
              {f === "all" ? (
                <ListFilter data-icon="inline-start" />
              ) : (
                <span className="dot" data-state={f} />
              )}
              <span>{f === "all" ? "全部" : labels[f]}</span>
              <span className="ml-auto font-semibold tabular-nums">
                {count(f)}
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </aside>
  );
}

function Row({ check }: { check: API.Check }) {
  const [title, detail, Icon, scope, action] = definitions[check.name];
  return (
    <Accordion.Item value={check.name} className="service-row">
      <Accordion.Header>
        <Accordion.Trigger className="service-trigger group">
          <span className="service-icon">
            <Icon size={17} aria-hidden />
          </span>
          <span className="service-label">
            <span>{title}</span>
            <span>{detail}</span>
          </span>
          <Badge className="state-label" data-state={check.state}>
            <span className="dot" />
            {labels[check.state]}
          </Badge>
          <ChevronDown
            size={15}
            className="text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            aria-hidden
          />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Content className="service-detail">
        <p>{scope}</p>
        {check.state !== "online" && <p>{action}</p>}
      </Accordion.Content>
    </Accordion.Item>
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
    <div className="grid items-start gap-5 md:grid-cols-[260px_1fr] lg:grid-cols-[252px_1fr] lg:gap-6">
      <Overview checks={report.checks} filter={filter} onFilter={setFilter} />
      <section
        className="panel overflow-hidden"
        aria-label="检查明细"
        aria-live="polite"
      >
        {visible.length === 0 ? (
          <div className="notice">
            <Inbox />
            暂无符合条件的检查项
            <Button variant="outline" onClick={() => setFilter("all")}>
              查看全部
            </Button>
          </div>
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
                  <span>{items.length}</span>
                </div>
                <Accordion.Root type="multiple">
                  {items.map((c) => (
                    <Row key={c.name} check={c} />
                  ))}
                </Accordion.Root>
              </section>
            );
          })
        )}
      </section>
    </div>
  );
}

const notices = {
  empty: [Inbox, "暂无检查结果", "服务尚未返回检查项，请稍后重新检查。"],
  denied: [LockKeyhole, "无权查看服务状态", "请向实例管理员确认访问权限。"],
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
        className="grid gap-5 md:grid-cols-[260px_1fr] lg:grid-cols-[252px_1fr] lg:gap-6"
      >
        <span className="sr-only">正在检查</span>
        <Skeleton className="h-48 rounded-2xl md:h-112" />
        <div className="panel grid gap-5 p-6">
          {names.map((name) => (
            <Skeleton key={name} className="h-8" />
          ))}
        </div>
      </div>
    );
  const [Icon, title, detail] = notices[view.kind];
  return (
    <div className="panel notice" role="alert">
      <Icon className="size-8" />
      <h2 className="text-foreground text-lg font-semibold">{title}</h2>
      <p>{detail}</p>
    </div>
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
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="grid gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[32px]">
            服务状态
          </h1>
          <div className="text-muted-foreground flex items-center gap-1.5 text-xs sm:text-sm">
            {view.kind === "error" ? (
              <CircleAlert size={14} />
            ) : (
              <Activity size={14} />
            )}
            {stamp ? (
              <time dateTime={stamp}>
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
          <Button size="lg" disabled={loading} onClick={refresh}>
            <RefreshCw
              data-icon="inline-start"
              className={cn(
                loading && "animate-spin motion-reduce:animate-none",
              )}
            />
            {loading ? "检查中" : "重新检查"}
          </Button>
        </div>
      </div>
      <Content view={view} />
    </>
  );
}
