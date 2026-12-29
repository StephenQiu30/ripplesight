"use client";
import { useSyncExternalStore } from "react";
import SpotlightCard from "./spotlight-card";

const query =
  "(forced-colors:none) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)";
function subscribe(update: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function SignalFooter() {
  const animate = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
  return (
    <footer className="relative isolate mx-auto max-w-[1152px] overflow-hidden px-5 sm:px-9">
      <div className="flex h-14 items-center justify-between">
        <span className="font-semibold tracking-tight">Ripplesight</span>
        <span className="text-muted-foreground text-xs">
          本地实例 · 只读诊断
        </span>
      </div>
      <svg width="0" height="0" aria-hidden className="absolute">
        <defs>
          <clipPath id="ripplesight-letters" clipPathUnits="objectBoundingBox">
            <text
              transform="scale(0.001 0.005)"
              x="-4"
              y="155"
              textLength="1000"
              lengthAdjust="spacingAndGlyphs"
              fontSize="195"
              fontWeight="800"
              letterSpacing="-7"
            >
              Ripplesight
            </text>
          </clipPath>
        </defs>
      </svg>
      <div aria-hidden className="signal-field">
        {animate && (
          <SpotlightCard
            className="signal-glow"
            proximity={0}
            spotlightColor="currentColor"
            borderGlow={0}
            intensity={0.55}
            spotlightSize={210}
            grain={0}
            flare={false}
            ambient={false}
          />
        )}
      </div>
    </footer>
  );
}
