"use client";
import { useActionState } from "react";
import { Orbit, ArrowRight, LockKeyhole } from "lucide-react";
import { signIn } from "@/app/access-actions";
import { FieldGroup, Field, FieldLabel, FieldDescription } from "./field";
import { Button } from "./button";
import { Input } from "./input";
export function Brand() {
  return (
    <span className="brand">
      <Orbit aria-hidden />
      Ripplesight
    </span>
  );
}
export function AccessForm({ setup }: { setup: boolean }) {
  const [error, action, pending] = useActionState(signIn, "");
  return (
    <main className="access">
      <Brand />
      <form action={action} className="access-form">
        <div>
          <h1>{setup ? "创建本机管理员" : "登录 Ripplesight"}</h1>
          <p>
            {setup
              ? "设置管理账户，开始配置你的监测工作台。"
              : "使用本机管理员账户继续。"}
          </p>
        </div>
        <input type="hidden" name="setup" value={setup ? "yes" : "no"} />
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="name">用户名</FieldLabel>
            <Input
              id="name"
              name="name"
              autoComplete="username"
              required
              maxLength={48}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">密码</FieldLabel>
            <Input
              type="password"
              id="password"
              name="password"
              required
              minLength={12}
              maxLength={128}
              autoComplete={setup ? "new-password" : "current-password"}
            />
            {setup && <FieldDescription>至少 12 个字符</FieldDescription>}
          </Field>
          {setup && (
            <Field>
              <FieldLabel htmlFor="confirm">确认密码</FieldLabel>
              <Input
                id="confirm"
                name="confirm"
                type="password"
                required
                maxLength={128}
                autoComplete="new-password"
              />
            </Field>
          )}
        </FieldGroup>
        {error && <p role="alert">{error}</p>}
        <Button size="lg" disabled={pending}>
          {pending ? "正在验证…" : setup ? "创建管理员" : "登录"}
          <ArrowRight data-icon="inline-end" />
        </Button>
      </form>
      <small>
        <LockKeyhole size={14} />
        账户仅保存在本机
      </small>
    </main>
  );
}
