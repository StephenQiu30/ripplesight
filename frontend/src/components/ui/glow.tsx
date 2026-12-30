"use client";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import SpotlightCard from "./spotlight-card";
const query =
  "(hover:hover) and (pointer:fine) and (forced-colors:none) and (prefers-reduced-motion:no-preference)";
function subscribe(update: () => void) {
  const m = window.matchMedia(query);
  m.addEventListener("change", update);
  return () => m.removeEventListener("change", update);
}
export function Glow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const enabled = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
  return (
    <div className={cn("relative isolate", className)}>
      {children}
      {enabled && (
        <SpotlightCard
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          spotlightColor="var(--color-ring)"
          intensity={0.13}
          spotlightSize={320}
          borderGlow={0.22}
          proximity={60}
          flare={false}
        />
      )}
    </div>
  );
}
