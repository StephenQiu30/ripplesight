"use client";
import { Alert, AlertDescription } from "./alert";
import { Item, ItemGroup, ItemContent, ItemTitle } from "./item";
import { Badge } from "./badge";
import { useState } from "react";
import { FieldGroup, Field, FieldLabel } from "./field";
import { Input } from "./input";
import { Button } from "./button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from "./select";
import { useDrafts } from "./topic-editor";

export function Period({ label }: { label: string }) {
  const [date, setDate] = useState("");
  const period =
    label === "日报" ? "date" : label === "周报" ? "week" : "month";
  return (
    <div className="tools">
      <FieldGroup>
        <Field orientation="horizontal">
          <FieldLabel htmlFor="archive">{label}归档</FieldLabel>
          <Input
            type={period}
            id="archive"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {date && (
            <Button variant="ghost" onClick={() => setDate("")}>
              清除
            </Button>
          )}
        </Field>
      </FieldGroup>
    </div>
  );
}
export function AlertPreview() {
  const { items } = useDrafts();
  const [text, setText] = useState("");
  return (
    <form
      className="editor py-5"
      onChange={() => setText("")}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const d = items.find((d) => d.id === f.get("topic"));
        setText(
          (d?.topic ?? "未选择主题") +
            " · " +
            f.get("window") +
            " 分钟内样本不少于 " +
            f.get("minimum") +
            " 条且负面占比达到 " +
            f.get("threshold") +
            "% 时提醒，冷却 " +
            f.get("cooldown") +
            " 分钟。没有验证收件人，不会发送。",
        );
      }}
    >
      <Alert role="note">
        <AlertDescription>
          即时提醒默认关闭。此处仅在本机预览条件，不写入监测规则。
        </AlertDescription>
      </Alert>
      <FieldGroup className="grid grid-cols-2 gap-4">
        <Field className="col-span-2">
          <FieldLabel htmlFor="scope">主题草稿</FieldLabel>
          <Select
            name="topic"
            disabled={!items.length}
            required={!!items.length}
            onValueChange={() => setText("")}
          >
            <SelectTrigger id="scope">
              <SelectValue
                placeholder={items.length ? "选择主题" : "暂无草稿"}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {items.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.topic}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        {(
          [
            ["window", "窗口（分钟）", 60],
            ["minimum", "最少样本量", 10],
            ["threshold", "负面占比（%）", 30],
            ["cooldown", "冷却（分钟）", 120],
          ] as const
        ).map(([k, label, n]) => (
          <Field key={k}>
            <FieldLabel htmlFor={k}>{label}</FieldLabel>
            <Input
              id={k}
              name={k}
              type="number"
              required
              min={1}
              max={k === "threshold" ? 100 : 10080}
              defaultValue={n}
            />
          </Field>
        ))}
      </FieldGroup>
      <Button className="self-start">预览提醒</Button>
      {text && <p role="status">{text}</p>}
    </form>
  );
}
export function Capabilities() {
  return (
    <section className="setup py-4">
      <h2>来源能力与额度</h2>
      <p>尚未接入来源。授权按能力单独核对，额度未知时不发起请求。</p>
      <ItemGroup>
        {["榜单读取", "关键词搜索", "原帖详情", "评论与父链"].map((k) => (
          <Item key={k} variant="outline">
            <ItemContent>
              <ItemTitle>{k}</ItemTitle>
            </ItemContent>
            <Badge variant="secondary">未验证 · 额度未知</Badge>
          </Item>
        ))}
      </ItemGroup>
    </section>
  );
}
