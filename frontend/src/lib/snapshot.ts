export const states = [
  "online",
  "offline",
  "unconfigured",
  "unknown",
] as const satisfies readonly API.Check["state"][];
export const names = [
  "worker",
  "scheduler",
  "agent",
  "pi",
  "model",
  "postgresql",
  "agent_database",
  "redis",
  "kafka",
  "minio",
] as const satisfies readonly API.Check["name"][];

export function diagnosticPath(path: string) {
  switch (path) {
    case "/health/live":
    case "/health/ready":
    case "/api/v1/system/status":
      return path;
    default:
      throw new Error("UNKNOWN_PATH");
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function includes<T extends string>(
  items: readonly T[],
  value: unknown,
): value is T {
  return items.some((item) => item === value);
}

// Bound the fields sent to the browser. Never forward arbitrary upstream payloads or connection details.
export function decodeDiagnostic(
  path: string,
  status: number,
  value: unknown,
): API.Report | API.Heartbeat {
  diagnosticPath(path);
  if (!record(value) || value.service !== "api")
    throw new Error("INVALID_SERVICE");
  if (path === "/health/live") {
    if (status !== 200 || value.status !== "up")
      throw new Error("INVALID_HEARTBEAT");
    return { service: value.service, status: value.status };
  }
  const { code, checked_at } = value;
  if (
    !includes(["READY", "NOT_READY"] as const, code) ||
    typeof checked_at !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(checked_at) ||
    !Number.isFinite(Date.parse(checked_at)) ||
    !Array.isArray(value.checks) ||
    status !== (path === "/health/ready" && code === "NOT_READY" ? 503 : 200)
  )
    throw new Error("INVALID_REPORT");
  const seen = new Set<string>();
  const checks: API.Check[] = value.checks.map((c: unknown) => {
    if (
      !record(c) ||
      !includes(names, c.name) ||
      !includes(states, c.state) ||
      seen.has(c.name)
    )
      throw new Error("INVALID_CHECK");
    seen.add(c.name);
    return { name: c.name, state: c.state };
  });
  if (!checks.length && (code === "READY" || path !== "/api/v1/system/status"))
    throw new Error("MISSING_RESULTS");
  if (
    checks.length &&
    (seen.size !== names.length ||
      (code === "READY") !== checks.every(({ state }) => state === "online"))
  )
    throw new Error("INCOMPLETE_REPORT");
  return { service: value.service, checked_at, code, checks };
}
