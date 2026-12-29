"use client";

import { useEffect, useState } from "react";
import { getSystemStatus } from "@/api";
import { ApiRequestError } from "@/request";
import { StatusPanel, type View } from "@/components/ui/status-panel";

export function useStatus() {
  const [revision, setRevision] = useState(0);
  const [view, setView] = useState<View>({ kind: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    getSystemStatus(controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        const report = data;
        setView(
          report.checks.length ? { kind: "report", report } : { kind: "empty" },
        );
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (
          error instanceof ApiRequestError &&
          error.status === 401 &&
          error.code === "SESSION_REQUIRED"
        ) {
          location.replace("/login");
          return;
        }
        const denied =
          error instanceof ApiRequestError && [401, 403].includes(error.status);
        setView({ kind: denied ? "denied" : "error" });
      });
    return () => controller.abort();
  }, [revision]);
  function refresh() {
    setView({ kind: "loading" });
    setRevision((n) => n + 1);
  }
  return { view, refresh };
}
export function Diagnostics() {
  const { view, refresh } = useStatus();
  return <StatusPanel view={view} refresh={refresh} />;
}
