import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseEnv } from "node:util";
import { settings, start, buildGo, migrate } from "./local.mjs";

const id = randomBytes(8).toString("hex");
const project = "ripplesight-check-" + id;
const dir = mkdtempSync(join(tmpdir(), "ripplesight-runtime-"));
const file = join(dir, ".env.ripplesight");
const children = [];
const ports = new Set();
async function port() {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port: value } = socket.address();
  socket.close();
  if (ports.has(value)) return port();
  ports.add(value);
  return value;
}
const vars = parseEnv(readFileSync(".env.example", "utf8"));
for (const name in vars)
  vars[name] = name.endsWith("_PORT")
    ? String(await port())
    : randomBytes(name.endsWith("_USER") ? 8 : 24).toString("hex");
vars.RIPPLESIGHT_DB_NAME = "hotkey_test_" + id;
writeFileSync(
  file,
  Object.entries(vars)
    .map(([k, v]) => k + "=" + v)
    .join("\n") + "\n",
  { mode: 0o600 },
);
// Only this disposable cluster can skip the expensive sync of the initial empty database.
const testOverrides = join(dir, "disposable.json");
writeFileSync(
  testOverrides,
  JSON.stringify({
    services: {
      postgres: { environment: { POSTGRES_INITDB_ARGS: "--no-sync" } },
    },
  }),
);
const config = settings(file);
config.services.web.RIPPLESIGHT_WEB_HOME = join(dir, "test-web-home");
function compose(manifest, ...args) {
  const env = { ...process.env, ...vars, RIPPLESIGHT_ENV_FILE: file };
  const result = spawnSync(
    "docker",
    [
      "compose",
      "--env-file",
      file,
      "--project-name",
      project,
      "-f",
      manifest,
      ...(manifest === "docker-compose-env.yml" ? ["-f", testOverrides] : []),
      ...args,
    ],
    { env, encoding: "utf8", windowsHide: true },
  );
  if (result.status !== 0) {
    const safe = Object.values(vars).reduce(
      (text, v) => text.replaceAll(v, "[redacted]"),
      result.stderr,
    );
    console.error(
      result.error?.code ?? result.status,
      safe.split("\n").slice(-7).join("\n"),
    );
    const overview = safe
      .split("\n")
      .filter(
        (line) =>
          line.includes(project) && /unhealthy|Error|failed|exited/.test(line),
      );
    console.error(
      "Compose stage failed",
      args[0],
      overview.map((s) => s.match(/ripplesight-check-[\w-]+/g)),
    );
    throw Error("Compose failed: " + args[0]);
  }
  return result.stdout;
}

async function snapshot() {
  for (let i = 0; i < 90; i++) {
    if (children.some((c) => c.exitCode !== null))
      throw new Error("A service exited");
    try {
      const result = await fetch(
        config.origin("API") + "/api/v1/system/status",
        { signal: AbortSignal.timeout(6500) },
      );
      if (result.ok) {
        const web = await fetch(
          config.origin("WEB") + "/api/v1/system/status",
          { signal: AbortSignal.timeout(5000) },
        );
        if (web.status !== 401) throw Error("expected browser login");
        const data = await result.json();
        if (
          data.checks?.length === 10 &&
          data.checks.filter((c) => c.state === "online").length === 9
        )
          return data;
        if (i % 10 === 0)
          console.log(
            "Waiting for",
            data.checks?.filter((c) => c.state !== "online").map((c) => c.name),
          );
      }
    } catch {}
    await delay(1000);
  }
  throw Error("Local dependencies did not become available");
}
const infra = "docker-compose-env.yml";
try {
  assert.match(config.db, /^hotkey_test_[0-9a-f]+$/);
  const plan = JSON.parse(
    compose("docker-compose.yml", "config", "--format", "json"),
  );
  assert.equal(plan.name, project);
  for (const [name, service] of Object.entries(plan.services)) {
    assert.ok((service.ports ?? []).every((p) => p.host_ip === "127.0.0.1"));
    if (["postgres", "redis", "kafka", "minio"].includes(name)) continue;
    const raw = JSON.stringify(service.environment);
    for (const key of Object.keys(vars).filter((k) => k.endsWith("PASSWORD"))) {
      const allow =
        name === "agent"
          ? "RIPPLESIGHT_AGENT_PASSWORD"
          : name === "web"
            ? ""
            : "RIPPLESIGHT_BUSINESS_PASSWORD";
      assert.equal(
        raw.includes(vars[key]),
        key === allow,
        "wrong credentials in " + name,
      );
    }
  }
  assert.ok(
    Object.values(plan.volumes).every((v) => v.name.startsWith(project + "_")),
  );
  assert.ok(!plan.services.worker);
  console.log("PASS isolated volumes, loopback ports, runtime credentials");
  buildGo();
  compose(infra, "up", "-d", "--wait", "--wait-timeout", "900");
  console.log("PASS PostgreSQL Redis Kafka MinIO health");
  migrate(file, config, project);
  for (const name of Object.keys(config.services))
    children.push(start(name, config));
  const report = await snapshot();
  assert.equal(report.code, "NOT_READY");
  assert.deepEqual(
    report.checks.filter((c) => c.state !== "online"),
    [{ name: "model", state: "unconfigured" }],
  );
  const ready = await fetch(config.origin("API") + "/health/ready");
  assert.equal(ready.status, 503);
  assert.equal((await ready.json()).code, "NOT_READY");
  for (const service of ["API", "AGENT", "WORKER", "SCHEDULER"]) {
    const live = await fetch(config.origin(service) + "/health/live");
    assert.deepEqual(await live.json(), {
      service: service.toLowerCase(),
      status: "up",
    });
  }
  console.log(
    "PASS anonymous Web boundary, Go API, Agent/Pi, PostgreSQL schema isolation, Redis, Kafka, MinIO, worker and scheduler. Model gate closed.",
  );
} finally {
  try {
    await Promise.all(
      children.map(async (child) => {
        if (child.exitCode !== null) return;
        const exit = once(child, "exit");
        child.kill("SIGTERM");
        await exit;
      }),
    );
  } finally {
    compose(infra, "down", "--volumes", "--timeout", "15");
    rmSync(dir, { recursive: true, force: true });
    for (const scope of [
      ["ps", "-aq"],
      ["volume", "ls", "-q"],
      ["network", "ls", "-q"],
    ]) {
      const r = spawnSync(
        "docker",
        [...scope, "--filter", "label=com.docker.compose.project=" + project],
        { encoding: "utf8", windowsHide: true },
      );
      assert.equal(r.status, 0);
      assert.equal(r.stdout.trim(), "", "incomplete cleanup: " + project);
    }
    console.log("Temporary runtime and volumes removed");
  }
}
