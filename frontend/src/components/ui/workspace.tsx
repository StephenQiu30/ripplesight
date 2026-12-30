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
  Settings,
  Activity,
  Search,
  ChevronRight,
} from "lucide-react";
import { pages, isSection, type Section } from "@/lib/pages";
import { Button } from "./button";
import { Input } from "./input";
import {
  Sidebar,
  SidebarProvider,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarInset,
  SidebarTrigger,
  useSidebar,
} from "./sidebar";
import { Kbd } from "./kbd";
import { Separator } from "./separator";
import { Item, ItemGroup, ItemTitle } from "./item";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./dialog";
import { DraftNotice } from "./topic-editor";
import { Brand } from "./brand";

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
          <Kbd className="hidden sm:inline">⌘ / Ctrl K</Kbd>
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
        <ItemGroup className="max-h-[50dvh] overflow-auto">
          {matches.map((s) => (
            <Item asChild key={s} size="xs">
              <Link href={"/" + s} onClick={() => setOpen(false)}>
                <ItemTitle>{pages[s]}</ItemTitle>
              </Link>
            </Item>
          ))}
          {!matches.length && <p>没有匹配的页面</p>}
        </ItemGroup>
      </DialogContent>
    </Dialog>
  );
}
export function Workspace(props: Parameters<typeof Shell>[0]) {
  return (
    <SidebarProvider
      style={{ "--sidebar-width": "14rem" } as React.CSSProperties}
    >
      <Shell {...props} />
    </SidebarProvider>
  );
}
function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname().slice(1);
  const section = isSection(path) ? path : "workspace";
  const { setOpenMobile, isMobile, open } = useSidebar();
  const Icon = icons[section];
  return (
    <>
      <Sidebar variant="inset">
        <SidebarHeader className="px-4 py-4">
          <Brand />
        </SidebarHeader>
        <SidebarContent>
          <nav aria-label="主导航">
            {groups.map(([label, items]) => (
              <SidebarGroup key={label}>
                <SidebarGroupLabel>{label}</SidebarGroupLabel>
                <SidebarMenu>
                  {items.map((id) => {
                    const Glyph = icons[id];
                    return (
                      <SidebarMenuItem key={id}>
                        <SidebarMenuButton asChild isActive={id === section}>
                          <Link
                            href={"/" + id}
                            prefetch={false}
                            aria-current={id === section ? "page" : undefined}
                            onClick={() => setOpenMobile(false)}
                          >
                            <Glyph aria-hidden />
                            <span>{pages[id]}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroup>
            ))}
          </nav>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="flex h-12 items-center gap-2 px-3 md:px-5">
          <SidebarTrigger
            aria-label={isMobile || !open ? "打开导航" : "收起导航"}
          />
          <Separator orientation="vertical" className="mx-1 h-4" />
          <span className="text-muted-foreground hidden text-sm sm:inline">
            本机实例
          </span>
          <ChevronRight size={14} className="hidden sm:inline" />
          <Icon size={16} />
          <span className="text-sm font-medium">{pages[section]}</span>
          <div className="ml-auto">
            <Jump />
          </div>
        </header>
        <Separator />
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 lg:px-12 lg:py-10">
          <DraftNotice />
          {children}
        </div>
      </SidebarInset>
    </>
  );
}
