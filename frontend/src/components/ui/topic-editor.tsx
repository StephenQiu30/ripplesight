"use client";
import { Alert, AlertDescription } from "./alert";
import {
  Item,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "./item";
import { createContext, useContext, useState, useRef } from "react";
import {
  Plus,
  Bookmark,
  Upload,
  Download,
  PenLine,
  Trash2,
  ScanSearch,
} from "lucide-react";
import { Button } from "./button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./dialog";
import { FieldGroup, Field, FieldLabel } from "./field";
import { Textarea } from "./textarea";
import { Input } from "./input";
import { Badge } from "./badge";
import {
  Empty,
  EmptyTitle,
  EmptyHeader,
  EmptyDescription,
  EmptyMedia,
} from "./empty";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";
const levels = ["词面匹配", "严格语义", "宽松语义"];
const blank = {
  topic: "",
  seeds: "",
  required: "",
  exclude: "",
  aliases: "",
  strictness: "词面匹配",
  period: "60",
};
type Rule = typeof blank;
export type Draft = Rule & { id: string; favorite?: boolean };
const fields = {
  topic: "主题名称",
  seeds: "种子词",
  aliases: "别名",
  required: "必含词",
  exclude: "排除词",
};
const periods: Record<string, string> = {
  "30": "每 30 分钟",
  "60": "每小时",
  "360": "每 6 小时",
  "1440": "每天",
};
const keys = Object.keys(fields) as (keyof typeof fields)[];
const split = (s: string) => [
  ...new Set(
    s
      .split(/[,，、\n]/)
      .map((t) => t.trim())
      .filter(Boolean),
  ),
];
function validate(rule: Rule) {
  if (!rule.topic.trim() || !split(rule.seeds).length)
    return "请输入名称和至少一个种子词。";
  const excludes = split(rule.exclude).map((s) => s.toLowerCase());
  const conflict = [
    ...split(rule.seeds),
    ...split(rule.required),
    ...split(rule.aliases),
  ].find((s) => excludes.includes(s.toLowerCase()));
  return conflict ? "排除词与监测词冲突：" + conflict : "";
}
const Context = createContext<{
  items: Draft[];
  notice: string;
  edit: (draft?: Draft) => void;
  start: (seeds: string) => void;
  remove: (draft: Draft) => void;
  load: () => void;
  toggle: (id: string) => void;
} | null>(null);
export function useDrafts() {
  const value = useContext(Context);
  if (!value) throw Error("Missing draft context");
  return value;
}
export function Drafts({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Draft[]>([]);
  const [rule, setRule] = useState<Draft | null>(null);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState<Draft | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  function edit(d?: Draft) {
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setRule(d ?? { ...blank, id: crypto.randomUUID() });
    setError("");
    setPreview(false);
    setNotice("");
  }
  async function loadFile(f: File) {
    try {
      if (f.size > 16384) throw Error();
      const data = {
        aliases: "",
        strictness: "词面匹配",
        ...JSON.parse(await f.text()),
      };
      if (!levels.includes(data.strictness)) throw Error();
      if (
        !keys.every(
          (k) =>
            typeof data[k] === "string" &&
            data[k].length <= (k === "topic" ? 60 : 300),
        ) ||
        typeof data.period !== "string" ||
        !Object.hasOwn(periods, data.period)
      )
        throw Error();
      edit({
        topic: data.topic,
        seeds: data.seeds,
        aliases: data.aliases,
        strictness: data.strictness,
        required: data.required,
        exclude: data.exclude,
        period: data.period,
        id: crypto.randomUUID(),
      });
    } catch {
      setNotice("无法导入，请选择本机导出的主题 JSON 文件。");
    }
  }
  return (
    <Context.Provider
      value={{
        items,
        notice,
        edit,
        start: (seeds) =>
          edit({
            ...blank,
            id: crypto.randomUUID(),
            seeds,
            topic: split(seeds)[0]?.slice(0, 60) ?? "",
          }),
        remove: setDeleting,
        toggle: (id) =>
          setItems((old) =>
            old.map((d) => (d.id === id ? { ...d, favorite: !d.favorite } : d)),
          ),
        load: () => file.current?.click(),
      }}
    >
      <input
        type="file"
        hidden
        accept=".json"
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadFile(f);
          e.target.value = "";
        }}
      />
      {children}
      <Dialog
        open={!!rule}
        onOpenChange={(v) => {
          if (!v) setRule(null);
        }}
      >
        {rule && (
          <DialogContent
            className="max-h-[92dvh] overflow-y-auto"
            onCloseAutoFocus={(event) => {
              const target = trigger.current;
              if (target?.isConnected) {
                event.preventDefault();
                target.focus();
              }
              trigger.current = null;
            }}
          >
            <DialogTitle>
              {preview
                ? "规则预览"
                : items.some((d) => d.id === rule.id)
                  ? "编辑主题"
                  : "新建主题"}
            </DialogTitle>
            <DialogDescription>
              多个词用逗号分隔。没有获准来源，当前只能保存草稿。
            </DialogDescription>
            <form
              className="editor"
              onSubmit={(e) => {
                e.preventDefault();
                const problem = validate(rule);
                if (problem) {
                  setError(problem);
                  return;
                }
                if (!preview) {
                  setPreview(true);
                  return;
                }
                setItems((old) => [
                  rule,
                  ...old.filter((d) => d.id !== rule.id),
                ]);
                setRule(null);
                setNotice("已保存到当前标签页。刷新前请下载草稿。");
              }}
            >
              {preview ? (
                <>
                  <dl className="facts">
                    <div>
                      <dt>匹配方式</dt>
                      <dd>{rule.strictness}</dd>
                    </div>
                    {keys.map((k) => (
                      <div key={k}>
                        <dt>{fields[k]}</dt>
                        <dd>
                          {k === "topic"
                            ? rule.topic
                            : split(rule[k]).join("、") || "不限"}
                        </dd>
                      </div>
                    ))}
                    <div>
                      <dt>检查周期</dt>
                      <dd>{periods[rule.period]}</dd>
                    </div>
                    <div>
                      <dt>外部搜索</dt>
                      <dd>未授权，不发送关键词</dd>
                    </div>
                  </dl>
                  <Trial rule={rule} />
                </>
              ) : (
                <FieldGroup className="gap-4">
                  {keys.map((k) => (
                    <Field key={k}>
                      <FieldLabel htmlFor={k}>
                        {fields[k]}
                        {(k === "aliases" ||
                          k === "required" ||
                          k === "exclude") &&
                          "（选填）"}
                      </FieldLabel>
                      <Input
                        id={k}
                        required={k === "topic" || k === "seeds"}
                        value={rule[k]}
                        maxLength={k === "topic" ? 60 : 300}
                        onChange={(e) => {
                          setRule({ ...rule, [k]: e.target.value });
                          setError("");
                        }}
                      />
                    </Field>
                  ))}
                  <Field>
                    <FieldLabel htmlFor="strict">匹配方式</FieldLabel>
                    <Select
                      value={rule.strictness}
                      onValueChange={(strictness) =>
                        setRule({ ...rule, strictness })
                      }
                    >
                      <SelectTrigger id="strict">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {levels.map((level) => (
                            <SelectItem value={level} key={level}>
                              {level}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="period">检查周期</FieldLabel>
                    <Select
                      value={rule.period}
                      onValueChange={(period) => setRule({ ...rule, period })}
                    >
                      <SelectTrigger id="period">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {Object.entries(periods).map(([k, v]) => (
                            <SelectItem key={k} value={k}>
                              {v}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </FieldGroup>
              )}
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => (preview ? setPreview(false) : setRule(null))}
                >
                  {preview ? "返回编辑" : "取消"}
                </Button>
                <Button type="submit">
                  {preview ? "保存草稿" : "预览规则"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
      <Dialog
        open={!!deleting}
        onOpenChange={(v) => {
          if (!v) setDeleting(null);
        }}
      >
        <DialogContent>
          <DialogTitle>删除草稿？</DialogTitle>
          <DialogDescription>
            将从当前标签页移除「{deleting?.topic}」。已下载的文件不受影响。
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button
              onClick={() => {
                setItems(items.filter((d) => d.id !== deleting?.id));
                setDeleting(null);
                setNotice("已删除草稿。");
              }}
            >
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Context.Provider>
  );
}
export function CreateTopic() {
  const { edit } = useDrafts();
  return (
    <Button onClick={() => edit()}>
      <Plus data-icon="inline-start" />
      新建主题
    </Button>
  );
}
export function TopicList({ favorites = false }: { favorites?: boolean }) {
  const { items: all, edit, remove, load, toggle } = useDrafts();
  const items = favorites ? all.filter((d) => d.favorite) : all;
  const [query, setQuery] = useState("");
  const visible = items.filter((d) =>
    [d.topic, d.seeds]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="tools">
        <Input
          aria-label="查找主题"
          placeholder="搜索主题或种子词"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {!favorites && (
          <Button variant="outline" onClick={load}>
            <Upload data-icon="inline-start" />
            导入草稿
          </Button>
        )}
      </div>
      <p className="hint">草稿仅保留在当前标签页，刷新或关闭前请下载到本机。</p>
      {!visible.length ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ScanSearch />
            </EmptyMedia>
            <EmptyTitle>
              {items.length
                ? "没有匹配的主题"
                : favorites
                  ? "尚未收藏主题"
                  : "尚未建立监测主题"}
            </EmptyTitle>
            <EmptyDescription>
              {items.length
                ? "尝试其他名称或种子词。"
                : favorites
                  ? "在监测主题中点击书签即可收藏草稿。"
                  : "先整理关注的关键词，确认来源后再启用监测。"}
            </EmptyDescription>
          </EmptyHeader>
          {items.length > 0 && (
            <Button variant="outline" onClick={() => setQuery("")}>
              清除搜索
            </Button>
          )}
        </Empty>
      ) : (
        visible.map((d) => (
          <Item variant="outline" key={d.id}>
            <ItemContent>
              <ItemTitle>{d.topic}</ItemTitle>
              <ItemDescription>
                {split(d.seeds).join("、")} · {periods[d.period]}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Badge className="hidden sm:inline-flex" variant="secondary">
                草稿
              </Badge>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => toggle(d.id)}
                aria-label={d.favorite ? "取消收藏" : "收藏主题"}
                aria-pressed={!!d.favorite}
              >
                <Bookmark fill={d.favorite ? "currentColor" : "none"} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="编辑主题"
                onClick={() => edit(d)}
              >
                <PenLine />
              </Button>
              <Button variant="ghost" size="icon" asChild>
                <a
                  aria-label="下载草稿"
                  href={
                    "data:application/json;charset=utf-8," +
                    encodeURIComponent(JSON.stringify(d))
                  }
                  download="topic.json"
                >
                  <Download />
                </a>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="删除草稿"
                onClick={() => remove(d)}
              >
                <Trash2 />
              </Button>
            </ItemActions>
          </Item>
        ))
      )}
    </>
  );
}
function Trial({ rule }: { rule: Rule }) {
  const [text, setText] = useState("");
  const result = matchText(rule, text);
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="trial">本机试匹配</FieldLabel>
        <Textarea
          id="trial"
          placeholder="粘贴一段文字，仅在此处核对词面规则"
          value={text}
          maxLength={5000}
          onChange={(e) => setText(e.target.value)}
        />
        <p role="status" className="hint">
          {text ? result : "优先检查排除词，再检查全部必含词。"}
        </p>
      </Field>
    </FieldGroup>
  );
}

function matchText(rule: Rule, text: string) {
  const has = (word: string) => text.toLowerCase().includes(word.toLowerCase());
  const blocked = split(rule.exclude).find(has);
  const missing = split(rule.required).filter((w) => !has(w));
  const hit = [...split(rule.seeds), ...split(rule.aliases)].find(has);
  const result = blocked
    ? "排除 · 含有「" + blocked + "」"
    : missing.length
      ? "排除 · 缺少必含词 " + missing.join("、")
      : hit
        ? "词面命中 · " + hit
        : rule.strictness === "词面匹配"
          ? "未命中种子词或别名"
          : "未命中词面，语义判定需要已验证的模型";
  return result;
}
export function previewSeeds(seeds: string, text: string) {
  return split(seeds).length && text.trim()
    ? matchText({ ...blank, seeds }, text)
    : null;
}

export function DraftNotice() {
  const { notice } = useDrafts();
  return notice ? (
    <Alert role="status">
      <AlertDescription>{notice}</AlertDescription>
    </Alert>
  ) : null;
}
