import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { parseEnv } from "node:util";
import { pathToFileURL } from "node:url";

export function settings(file) {
  const config = parseEnv(readFileSync(file, "utf8"));
  const db = config.RIPPLESIGHT_DB_NAME ?? "ripplesight";
  if (db !== "ripplesight" && !/^hotkey_test_[a-z0-9_]+$/.test(db))
    throw Error("Invalid database");
  const get = (name) => {
    const value = config["RIPPLESIGHT_" + name];
    if (!value) throw Error("Missing RIPPLESIGHT_" + name);
    return value;
  };
  function port(service) {
    const value = get(service + "_PORT");
    if (!/^\d+$/.test(value) || Number(value) > 65535 || Number(value) < 1)
      throw Error("Invalid port for " + service);
    return value;
  }
  const addr = (name) => "127.0.0.1:" + port(name);
  const origin = (name) => "http://" + addr(name);
  const database = (domain, migration = false) => {
    const url = new URL("postgresql://" + addr("DB") + "/" + db);
    url.username =
      "ripplesight_" + domain + (migration ? "_migrator" : "_runtime");
    url.password = get(
      domain.toUpperCase() + (migration ? "_MIGRATION" : "") + "_PASSWORD",
    );
    url.searchParams.set("sslmode", "disable");
    return url.href;
  };
  const business = {
    RIPPLESIGHT_DATABASE_URL: database("business"),
    RIPPLESIGHT_REDIS_ADDR: addr("REDIS"),
    RIPPLESIGHT_KAFKA_ADDR: addr("KAFKA"),
    RIPPLESIGHT_MINIO_ORIGIN: origin("MINIO"),
  };
  const services = {
    api: {
      ...business,
      RIPPLESIGHT_API_ADDR: addr("API"),
      RIPPLESIGHT_AGENT_ORIGIN: origin("AGENT"),
      RIPPLESIGHT_WORKER_ORIGIN: origin("WORKER"),
      RIPPLESIGHT_SCHEDULER_ORIGIN: origin("SCHEDULER"),
    },
    worker: { ...business, RIPPLESIGHT_WORKER_ADDR: addr("WORKER") },
    scheduler: { ...business, RIPPLESIGHT_SCHEDULER_ADDR: addr("SCHEDULER") },
    agent: {
      RIPPLESIGHT_AGENT_DATABASE_URL: database("agent"),
      RIPPLESIGHT_AGENT_PORT: port("AGENT"),
    },
    web: {
      PORT: port("WEB"),
      RIPPLESIGHT_API_ORIGIN: origin("API"),
      NEXT_TELEMETRY_DISABLED: "1",
    },
  };
  return { db, origin, services, agentMigration: database("agent", true) };
}

// Do not inherit provider tokens, database credentials, NODE_OPTIONS or a previous instance's settings.
export function environment(values) {
  const safe = Object.fromEntries(
    Object.entries(process.env).filter(([name]) =>
      /^(path|pathext|systemroot|windir|comspec|tmp|temp|tmpdir|lang|tz|home|userprofile|localappdata|appdata)$/i.test(
        name,
      ),
    ),
  );
  return { ...safe, ...values };
}

export function buildGo() {
  mkdirSync(".tmp/bin", { recursive: true });
  const result = spawnSync(
    "go",
    ["build", "-mod=readonly", "-o", "../.tmp/bin/", "./cmd/..."],
    { cwd: "backend", stdio: "inherit", windowsHide: true },
  );
  if (result.status !== 0) throw Error("Go build failed");
}

export function migrate(file, config, project) {
  const args = ["compose", "--env-file", file, "-f", "docker-compose-env.yml"];
  if (project) args.push("--project-name", project);
  args.push(
    "exec",
    "-T",
    "postgres",
    "psql",
    "-X",
    "-q",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "ripplesight_business_migrator",
    "-d",
    config.db,
  );
  const sql = readFileSync(
    "backend/database/migrations/0001_permissions.sql",
    "utf8",
  );
  if (spawnSync("docker", args, { input: sql, windowsHide: true }).status !== 0)
    throw Error("Go migration failed");
  const prisma = spawnSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--config",
      "prisma.config.ts",
    ],
    {
      cwd: "agent",
      env: environment({
        RIPPLESIGHT_AGENT_MIGRATION_URL: config.agentMigration,
        CHECKPOINT_DISABLE: "1",
        PRISMA_HIDE_UPDATE_MESSAGE: "true",
      }),
      windowsHide: true,
    },
  );
  if (prisma.status !== 0) throw Error("Prisma migration failed");
  console.log("Schema permissions applied");
}

function serviceEntry(name) {
  const ui = name === "web";
  const node = ui || name === "agent";
  const cwd = ui ? "frontend" : node ? "agent" : ".";
  const entry = node
    ? ui
      ? "scripts/start.mjs"
      : "dist/main.js"
    : ".tmp/bin/" + name + (process.platform === "win32" ? ".exe" : "");
  if (
    !existsSync(resolve(cwd, entry)) ||
    (ui && !existsSync("frontend/.next/standalone/server.js"))
  )
    throw Error("Build " + name + " first");
  return { node, cwd, entry };
}

export function start(name, config) {
  if (!Object.hasOwn(config.services, name)) throw Error("Unknown service");
  const env = environment(config.services[name]);
  if (name === "agent") {
    for (const key of Object.keys(env)) {
      if (/^(home|userprofile|appdata|localappdata)$/i.test(key))
        delete env[key];
    }
  }
  const { node, cwd, entry } = serviceEntry(name);
  // Windows may terminate a child without running its JS shutdown hooks.
  const scratch =
    name === "agent"
      ? mkdtempSync(join(tmpdir(), "ripplesight-child-"))
      : undefined;
  if (scratch) env.TEMP = env.TMP = env.TMPDIR = scratch;
  const cleanup = () => {
    if (scratch)
      rmSync(scratch, { recursive: true, force: true, maxRetries: 4 });
  };
  try {
    const child = spawn(node ? process.execPath : entry, node ? [entry] : [], {
      cwd,
      env,
      stdio: "inherit",
      windowsHide: true,
    });
    child.once("close", cleanup);
    return child;
  } catch (error) {
    cleanup();
    throw error;
  }
}

function main() {
  const job = process.argv[2];
  const file = resolve(process.env.RIPPLESIGHT_ENV_FILE || ".env.ripplesight");
  if (job === "build-go") return buildGo();
  if (!existsSync(file)) throw Error("Run node scripts/init-local.mjs first");
  const config = settings(file);
  if (job === "migrate") return migrate(file, config);
  const names = job === "all" ? Object.keys(config.services) : [job];
  if (!names.every((n) => Object.hasOwn(config.services, n)))
    throw Error(
      "Specify all, api, worker, scheduler, agent, web, migrate or build-go",
    );
  // Validate the complete Node build before spawning any sibling.
  for (const name of names) {
    if (name === "agent" || name === "web") serviceEntry(name);
  }
  if (names.some((n) => !["web", "agent"].includes(n))) buildGo();
  const children = [];
  let stopping = false;
  const stop = (code) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    for (const p of children) if (p.exitCode === null) p.kill("SIGTERM");
  };
  process.once("SIGINT", () => stop(0));
  process.once("SIGTERM", () => stop(0));
  try {
    for (const name of names) {
      const child = start(name, config);
      children.push(child);
      child.once("error", () => stop(1));
      child.once("exit", (code) => stop(code ?? 1));
      console.log(name, config.origin(name.toUpperCase()));
    }
  } catch {
    // Keep the event loop alive for the children's close handlers, including Agent cleanup.
    console.error("Service startup failed. Stopping the other processes.");
    stop(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
