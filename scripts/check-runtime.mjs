import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { once } from "node:events";
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseEnv } from "node:util";
import { settings, start, buildGo, migrate } from "./local.mjs";

const id = randomBytes(8).toString("hex");
const project = "ripplesight-check-" + id;
const args = process.argv.slice(2);
const browser = args[0] === "--browser";
if (browser) args.shift();
const images = args[0] === "--images";
if (
  args.length &&
  (!images ||
    args.length !== 4 ||
    args.slice(1).some((tag) => !/^[a-z0-9][a-z0-9._:/-]*$/.test(tag)))
)
  throw new Error(
    "Expected [--browser] [--images BACKEND AGENT WEB] with local image tags",
  );

async function prepareBrowser() {
  try {
    const deployment = await import("../frontend/tests/browser/deployment.mjs");
    await deployment.checkChromium();
    return deployment.checkDeployment;
  } catch (cause) {
    throw new Error(
      "Chromium preflight failed. Install frontend dependencies and run pnpm --dir frontend exec playwright install chromium --only-shell, or set PLAYWRIGHT_CHROMIUM_EXECUTABLE.",
      { cause },
    );
  }
}

const checkDeployment = browser ? await prepareBrowser() : undefined;

async function verify(dir) {
  const file = join(dir, ".env.ripplesight");
  const children = [];
  const ports = new Set();
  async function port() {
    // Windows can recycle an ephemeral port while Compose is still starting.
    for (let attempt = 0; attempt < 64; attempt++) {
      const candidate =
        process.platform === "win32" ? randomInt(22000, 32000) : 0;
      if (ports.has(candidate)) continue;
      const socket = createServer();
      try {
        socket.listen(candidate, "127.0.0.1");
        await once(socket, "listening");
      } catch (error) {
        if (["EADDRINUSE", "EACCES"].includes(error.code)) continue;
        throw error;
      }
      const { port: value } = socket.address();
      const closed = once(socket, "close");
      socket.close();
      await closed;
      if (ports.has(value)) continue;
      ports.add(value);
      return value;
    }
    throw new Error("No free test port on loopback");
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
  const application = "docker-compose.yml";
  const imageOverrides = join(dir, "images.json");
  if (images) {
    const [, backend, agent, web] = args;
    writeFileSync(
      imageOverrides,
      JSON.stringify({
        services: {
          api: { image: backend },
          scheduler: { image: backend },
          agent: { image: agent },
          web: { image: web },
        },
      }),
    );
  }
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
        ...(images && manifest === application ? ["-f", imageOverrides] : []),
        ...args,
      ],
      { env, encoding: "utf8", windowsHide: true },
    );
    if (result.status !== 0) {
      const safe = Object.values(vars).reduce(
        (text, v) => text.replaceAll(v, "[redacted]"),
        result.stderr ?? "",
      );
      console.error(
        result.error?.code ?? result.status,
        safe.split("\n").slice(-7).join("\n"),
      );
      const overview = safe
        .split("\n")
        .filter(
          (line) =>
            line.includes(project) &&
            /unhealthy|Error|failed|exited/.test(line),
        );
      console.error(
        "Compose stage failed",
        args[0],
        overview.map((s) => s.match(/ripplesight-check-[\w-]+/g)),
      );
      if (args[0] === "up") {
        // Keep driver output private. Only surface known bootstrap milestones.
        const logs = spawnSync("docker", ["logs", project + "-postgres-1"], {
          encoding: "utf8",
          windowsHide: true,
          timeout: 20000,
        });
        const detail = (logs.stdout ?? "") + (logs.stderr ?? "");
        const reached = [
          "running bootstrap script",
          "CREATE SCHEMA",
          "checkpoint starting",
          "checkpoint complete",
          "server does not shut down",
          "init process complete",
          "database system is ready to accept connections",
        ].filter((text) => detail.includes(text));
        console.error("PostgreSQL milestones", reached);
      }
      throw Error("Compose failed: " + args[0]);
    }
    return result.stdout;
  }

  async function snapshot() {
    for (let i = 0; i < 90; i++) {
      if (
        children.some(
          ({ child }) =>
            child.exitCode !== null ||
            child.signalCode !== null ||
            child.pid === undefined,
        )
      )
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
          assert.equal(web.status, 401, "expected browser login");
          const data = await result.json();
          if (
            Array.isArray(data.checks) &&
            data.checks.length === 10 &&
            data.checks.every(
              (c) =>
                c.name === "model" ||
                c.state === "online" ||
                (images &&
                  i >= 8 &&
                  c.name === "worker" &&
                  c.state === "offline"),
            )
          )
            return data;
          if (i % 10 === 0)
            console.log(
              "Waiting for",
              data.checks
                ?.filter((c) => c.state !== "online")
                .map((c) => c.name),
            );
        }
      } catch (error) {
        if (error instanceof assert.AssertionError) throw error;
        if (i % 10 === 0) console.log("Waiting for API and Web", error.name);
      }
      await delay(1000);
    }
    throw Error("Local dependencies did not become available");
  }
  const infra = "docker-compose-env.yml";
  function isBootstrap(source) {
    const sql = join("backend", "database", "bootstrap.sql");
    return (
      typeof source === "string" &&
      resolve(source) === resolve(sql) &&
      realpathSync(source) === join(realpathSync("."), sql) &&
      statSync(source).isFile()
    );
  }
  function checkedPlan(manifest) {
    const plan = JSON.parse(compose(manifest, "config", "--format", "json"));
    assert.equal(plan.name, project);
    for (const [key, volume] of Object.entries(plan.volumes)) {
      assert.ok(
        volume.name === project + "_" + key &&
          !volume.external &&
          !volume.driver_opts,
        "Unsafe test volume",
      );
    }
    for (const [key, network] of Object.entries(plan.networks)) {
      assert.ok(
        network.name === project + "_" + key && !network.external,
        "Unsafe test network",
      );
    }
    for (const [name, service] of Object.entries(plan.services)) {
      assert.ok(!service.container_name && !service.network_mode);
      assert.ok((service.ports ?? []).every((p) => p.host_ip === "127.0.0.1"));
      for (const mount of service.volumes ?? []) {
        assert.ok(
          (mount.type === "volume" &&
            Object.hasOwn(plan.volumes, mount.source)) ||
            (name === "postgres" &&
              mount.type === "bind" &&
              mount.read_only &&
              isBootstrap(mount.source) &&
              mount.target === "/docker-entrypoint-initdb.d/10-roles.sql"),
          "Unsafe test mount",
        );
      }
      if (["postgres", "redis", "kafka", "minio"].includes(name)) continue;
      if (name === "web") {
        assert.equal(service.environment.RIPPLESIGHT_WEB_HOME, "/app/.local");
        assert.ok(
          service.volumes.some(
            (mount) =>
              mount.type === "volume" &&
              mount.source === "web_state" &&
              mount.target === "/app/.local",
          ),
        );
      }
      const raw = JSON.stringify(service.environment);
      for (const key of Object.keys(vars).filter((k) =>
        k.endsWith("PASSWORD"),
      )) {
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
    assert.ok(!plan.services.worker);
  }

  async function teardown() {
    try {
      await Promise.all(
        children.map(({ child, closed }) => {
          if (
            child.pid !== undefined &&
            child.exitCode === null &&
            child.signalCode === null
          )
            child.kill("SIGTERM");
          return closed;
        }),
      );
    } finally {
      compose(
        images ? application : infra,
        "down",
        "--volumes",
        "--timeout",
        "15",
      );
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

  // Even 'down --volumes' can remove an existing explicitly named volume.
  // Check both the manifest we start and the one we tear down before arming cleanup.
  assert.match(config.db, /^hotkey_test_[0-9a-f]+$/);
  checkedPlan(application);
  checkedPlan(infra);
  console.log(
    "PASS isolated volumes, loopback ports, runtime credentials",
    project,
  );
  buildGo();
  let failure;
  try {
    compose(infra, "up", "-d", "--wait", "--wait-timeout", "900");
    console.log("PASS PostgreSQL Redis Kafka MinIO health");
    migrate(file, config, project);
    for (const name of images ? ["worker"] : Object.keys(config.services)) {
      const child = start(name, config);
      child.on("error", () => console.error("Service failed to start:", name));
      const closed = new Promise((resolve) => child.once("close", resolve));
      children.push({ child, closed });
    }
    if (images)
      compose(
        application,
        "up",
        "-d",
        "--wait",
        "--wait-timeout",
        "900",
        "--no-build",
        "--pull",
        "never",
        "--no-deps",
        "api",
        "scheduler",
        "agent",
        "web",
      );
    const report = await snapshot();
    assert.equal(report.service, "api");
    assert.equal(report.code, "NOT_READY");
    assert.deepEqual(
      report.checks.map((c) => c.name),
      [
        "postgresql",
        "redis",
        "kafka",
        "minio",
        "worker",
        "scheduler",
        "agent",
        "pi",
        "agent_database",
        "model",
      ],
    );
    const workerUnavailable =
      images &&
      report.checks.some((c) => c.name === "worker" && c.state === "offline");
    if (workerUnavailable)
      console.warn(
        "LIMIT: The container cannot reach the host-only Worker. Verify the host deployment separately.",
      );
    assert.deepEqual(
      report.checks.filter(
        (c) =>
          c.state !== "online" && !(workerUnavailable && c.name === "worker"),
      ),
      [{ name: "model", state: "unconfigured" }],
    );
    if (images) {
      // An anonymous 401 only validates the Web gate. Check its own network namespace too.
      compose(
        application,
        "exec",
        "-T",
        "web",
        "node",
        "-e",
        `
        const { accessSync, constants } = require("node:fs");
        const origin = process.env.RIPPLESIGHT_API_ORIGIN;
        if (origin !== "http://api:8667" || process.getuid() === 0) process.exit(1);
        accessSync(process.env.RIPPLESIGHT_WEB_HOME, constants.W_OK | constants.X_OK);
        fetch(origin + "/api/v1/system/status", {redirect:"error",signal:AbortSignal.timeout(10000)})
          .then(async response => {
            const report = await response.json();
            if (!response.ok || report.service !== "api" || report.checks?.length !== 10) process.exit(1);
          }).catch(() => process.exit(1));
      `,
      );
      console.log(
        "PASS non-root Web, writable private state and Web-to-API network",
      );
    }
    const ready = await fetch(config.origin("API") + "/health/ready", {
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(ready.status, 503);
    assert.equal((await ready.json()).code, "NOT_READY");
    for (const service of images
      ? ["API", "WORKER"]
      : ["API", "AGENT", "WORKER", "SCHEDULER"]) {
      const live = await fetch(config.origin(service) + "/health/live", {
        signal: AbortSignal.timeout(10000),
      });
      assert.equal(live.status, 200);
      assert.deepEqual(await live.json(), {
        service: service.toLowerCase(),
        status: "up",
      });
    }
    if (checkDeployment) {
      await checkDeployment(config.origin("WEB"), report.checks);
    }
    console.log(
      "PASS",
      images ? "container applications" : "host applications",
      "anonymous Web boundary, Go API, Agent/Pi, PostgreSQL permissions, Redis, Kafka, MinIO, host Worker and scheduler. Model gate closed.",
    );
    if (images && !workerUnavailable)
      console.log("PASS container-to-host Worker reachability");
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    try {
      await teardown();
    } catch (cleanupError) {
      if (failure)
        throw new AggregateError(
          [failure, cleanupError],
          "Runtime verification and cleanup both failed for " + project,
        );
      throw cleanupError;
    }
  }
}
const directory = mkdtempSync(join(tmpdir(), "ripplesight-runtime-"));
try {
  await verify(directory);
} finally {
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
