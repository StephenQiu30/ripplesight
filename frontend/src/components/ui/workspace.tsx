"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Compass,
  Bookmark,
  ChartNoAxesColumn,
  Layers3,
  Library,
  Bell,
  FileText,
  MessageSquare,
  ScanSearch,
  Radio,
  ListChecks,
  Database,
  Users,
  Settings,
  Activity,
  PanelLeft,
  LogOut,
  Search,
  ChevronRight,
} from "lucide-react";
import { signOut } from "@/app/access-actions";
import { pages, isSection, type Section } from "@/lib/pages";
import { Brand } from "./access-form";
import { Button } from "./button";
import { Input } from "./input";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "./sheet";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./dialog";
import { Drafts } from "./topic-editor";

export const icons = {
  workspace: LayoutDashboard,
  events: Layers3,
  discover: Compass,
  favorites: Bookmark,
  leaderboard: ChartNoAxesColumn,
  content: Library,
  alerts: Bell,
  reports: FileText,
  agent: MessageSquare,
  topics: ScanSearch,
  sources: Radio,
  jobs: ListChecks,
  data: Database,
  team: Users,
  settings: Settings,
  health: Activity,
};
const sections = Object.keys(pages) as Section[];
const groups = [
  ["工作空间", sections.slice(0, 9)],
  ["监测", sections.slice(9, 12)],
  ["管理", sections.slice(12)],
] as const;
function Jump() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setOpen((v) => !v);
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const matches = sections.filter(
    (s) => pages[s].includes(query.trim()) || s.includes(query.toLowerCase()),
  );
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setQuery("");
        setOpen(v);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="查找页面">
          <Search data-icon="inline-start" />
          <span className="hidden sm:inline">查找页面</span>
          <kbd className="hidden sm:inline">Ctrl K</kbd>
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>查找页面</DialogTitle>
        <Input
          aria-label="页面名称"
          placeholder="输入页面名称"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing)
              e.currentTarget.nextElementSibling?.querySelector("a")?.click();
          }}
        />
        <nav className="nav-list max-h-[50dvh] overflow-auto">
          {matches.map((s) => (
            <Link key={s} href={"/" + s} onClick={() => setOpen(false)}>
              {pages[s]}
            </Link>
          ))}
          {!matches.length && <p>没有匹配的页面</p>}
        </nav>
      </DialogContent>
    </Dialog>
  );
}
export function Workspace({
  user,
  children,
}: {
  user: { name: string; expires: number };
  children: React.ReactNode;
}) {
  const path = usePathname().slice(1);
  const section = isSection(path) ? path : "workspace";
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(
      () => location.replace("/login"),
      Math.max(0, user.expires - Date.now()),
    );
    const channel = new BroadcastChannel("ripplesight-session");
    channel.onmessage = () => location.replace("/login");
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      clearTimeout(timer);
      channel.close();
      window.removeEventListener("pageshow", restore);
    };
  }, [user.expires]);
  const nav = (
    <div className="rail">
      <Brand />
      <nav aria-label="主导航" className="nav-list">
        {groups.map(([label, items]) => (
          <div key={label}>
            <h2>{label}</h2>
            {items.map((id) => {
              const Icon = icons[id];
              return (
                <Link
                  key={id}
                  href={"/" + id}
                  prefetch={false}
                  aria-current={id === section ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <Icon aria-hidden />
                  {pages[id]}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <form
        action={async () => {
          await signOut();
          const c = new BroadcastChannel("ripplesight-session");
          c.postMessage("logout");
          c.close();
          location.replace("/login");
        }}
      >
        <span className="truncate">{user.name}</span>
        <Button aria-label="退出登录" size="icon-sm" variant="ghost">
          <LogOut />
        </Button>
      </form>
    </div>
  );
  return (
    <div className="console">
      <aside className="desktop-nav">{nav}</aside>
      <div className="min-w-0">
        <header className="toolbar">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                aria-label="打开导航"
                className="md:hidden"
                size="icon-sm"
                variant="ghost"
              >
                <PanelLeft />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" aria-describedby={undefined}>
              <SheetTitle className="sr-only">主导航</SheetTitle>
              {nav}
            </SheetContent>
          </Sheet>
          <span>本机实例</span>
          <ChevronRight size={14} />
          <span>{pages[section]}</span>
          <div className="ml-auto">
            <Jump />
          </div>
        </header>
        <main className="desk">
          <Drafts>{children}</Drafts>
        </main>
      </div>
    </div>
  );
}
