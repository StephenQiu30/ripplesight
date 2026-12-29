import { TooltipProvider } from "./tooltip";

export function Document({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
      </body>
    </html>
  );
}
