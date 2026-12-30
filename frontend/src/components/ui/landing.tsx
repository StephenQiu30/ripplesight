"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowDown, AudioLines, ScanText } from "lucide-react";
import { Brand } from "./brand";
import { Badge } from "./badge";
import { Button } from "./button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardAction,
  CardFooter,
} from "./card";
import { Field, FieldLabel, FieldGroup } from "./field";
import { Input } from "./input";
import { Textarea } from "./textarea";
import { Separator } from "./separator";
import { DraftNotice, previewSeeds, useDrafts } from "./topic-editor";
import FadeContent from "./fade-content";
import LineWaves from "./line-waves";

const preference = "(prefers-reduced-motion: reduce)";
function subscribe(update: () => void) {
  const media = window.matchMedia(preference);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
function Signal() {
  const reduced = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(preference).matches,
    () => true,
  );
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute top-0 -right-36 bottom-0 left-[20%] -z-10 opacity-15 sm:left-[41%] sm:opacity-40 lg:opacity-80"
    >
      <LineWaves
        key={String(reduced)}
        color1="#96bbdf"
        color2="#52a8ff"
        color3="#0070f3"
        lineCount={54}
        warpIntensity={2.1}
        warpScale={1.35}
        speed={reduced ? 0 : 0.11}
        rotation={-12}
        glow={0.35}
        highlight={0.75}
        edgeFade={0.68}
        mouseInfluence={0.4}
        enableMouseInteraction={!reduced}
        clickRipple={false}
        intro={false}
        maxDevicePixelRatio={1.25}
      />
    </div>
  );
}
function Matcher() {
  const [seeds, setSeeds] = useState("");
  const [text, setText] = useState("");
  const { start } = useDrafts();
  const result = previewSeeds(seeds, text);
  return (
    <Card id="match" className="scroll-mt-6 gap-5 sm:p-4 sm:py-8">
      <CardHeader>
        <CardTitle>
          <h2 className="flex items-center gap-2 text-base">
            <ScanText aria-hidden size={18} />
            关键词试匹配
          </h2>
        </CardTitle>
        <CardAction>
          <Badge variant="outline">仅在本机运行</Badge>
        </CardAction>
      </CardHeader>
      <Separator />
      <CardContent>
        <FieldGroup className="grid items-start gap-5 md:grid-cols-[2fr_3fr]">
          <Field>
            <FieldLabel htmlFor="keywords">关注词</FieldLabel>
            <Input
              id="keywords"
              placeholder="输入关键词，多个词用逗号分隔"
              value={seeds}
              onChange={(e) => setSeeds(e.target.value)}
              maxLength={300}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="sample">待匹配文本</FieldLabel>
            <Textarea
              id="sample"
              placeholder="粘贴一段文章、动态或评论"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={5000}
            />
          </Field>
        </FieldGroup>
      </CardContent>
      <CardFooter className="flex flex-wrap justify-between gap-4">
        <output aria-live="polite" className="text-muted-foreground min-w-0">
          {result ?? "输入关注词和文本，查看哪些词被命中。"}
        </output>
        <Button
          disabled={!/[^,，、\s]/.test(seeds)}
          onClick={() => start(seeds)}
        >
          用这些词新建主题
          <ArrowRight data-icon="inline-end" />
        </Button>
      </CardFooter>
    </Card>
  );
}
export function Landing() {
  const { edit, items } = useDrafts();
  return (
    <main data-landing="" className="min-h-svh overflow-clip">
      <div className="mx-auto max-w-6xl px-5 sm:px-10">
        <header className="flex h-16 items-center justify-between gap-4">
          <Brand />
          <nav aria-label="首页导航" className="flex items-center gap-3">
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link href="/topics">监测主题</Link>
            </Button>
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link href="/sources">来源中心</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/workspace">
                打开工作台
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </nav>
        </header>
        <Separator />
        <DraftNotice />
        <section className="relative isolate flex min-h-[480px] flex-col items-start justify-center gap-7 py-20 sm:min-h-[570px] lg:py-28">
          <Signal />
          <p className="text-ring flex items-center gap-2 font-mono text-xs tracking-widest">
            <AudioLines size={16} aria-hidden />
            本地热点监测
          </p>
          <h1 className="text-[clamp(2.5rem,6vw,4.75rem)] leading-[1.14] font-semibold tracking-[-0.055em]">
            你关心的事，
            <br />
            有了哪些新变化？
          </h1>
          <p className="text-muted-foreground max-w-[23em] text-base leading-relaxed sm:text-lg">
            把关键词整理成监测主题，试试哪些文章和评论会被选中，再决定接入哪些来源。
          </p>
          <div className="flex flex-wrap gap-3">
            {items.length ? (
              <Button asChild size="lg">
                <Link href="/topics">
                  查看主题草稿
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            ) : (
              <Button size="lg" onClick={() => edit()}>
                新建监测主题
                <ArrowRight data-icon="inline-end" />
              </Button>
            )}
            <Button asChild variant="ghost" size="lg">
              <a href="#match">
                试试关键词匹配
                <ArrowDown data-icon="inline-end" />
              </a>
            </Button>
          </div>
        </section>
        <FadeContent
          trigger="mount"
          effect="focus"
          blur={1.5}
          duration={0.25}
          initialOpacity={0.85}
        >
          <Matcher />
        </FadeContent>
        <footer className="flex flex-wrap items-center justify-between gap-4 py-8">
          <span className="text-muted-foreground">
            草稿仅保留在当前标签页，刷新前请下载。
          </span>
          <Button asChild variant="link">
            <Link href="/health">
              服务状态
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </footer>
      </div>
    </main>
  );
}
