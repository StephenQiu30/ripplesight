import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { cn } from "@/lib/utils";
import { Drafts } from "./topic-editor";
import { TooltipProvider } from "./tooltip";

export function Document({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className={cn(GeistSans.variable, GeistMono.variable)}>
      <body>
        <TooltipProvider delayDuration={300}>
          <Drafts>{children}</Drafts>
        </TooltipProvider>
      </body>
    </html>
  );
}
