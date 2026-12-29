import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { environment, settings, start } from "./local.mjs";

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "ripplesight-launch-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  return dir;
}

test("initialization is exclusive, assigns each role separately and rejects previous databases", (t) => {
  const dir = scratch(t);
  const file = join(dir, ".env.ripplesight");
  writeFileSync(join(dir, ".env.example"), readFileSync(".env.example"));
  const init = () =>
    execFileSync(process.execPath, [resolve("scripts/init-local.mjs")], {
      cwd: dir,
      env: environment({}),
      windowsHide: true,
    });
  init();
  const first = readFileSync(file);
  init();
  assert.ok(
    first.equals(readFileSync(file)),
    "second initialization changed settings",
  );
  const config = settings(file);
  const business = new URL(config.services.api.RIPPLESIGHT_DATABASE_URL);
  const agent = new URL(config.services.agent.RIPPLESIGHT_AGENT_DATABASE_URL);
  const migrator = new URL(config.agentMigration);
  assert.equal(business.username, "ripplesight_business_runtime");
  assert.equal(agent.username, "ripplesight_agent_runtime");
  assert.equal(migrator.username, "ripplesight_agent_migrator");
  assert.equal(
    new Set([business.password, agent.password, migrator.password]).size,
    3,
  );
  assert.ok(
    !Object.keys(config.services.web).some((key) => key.includes("DATABASE")),
  );
  writeFileSync(file, "RIPPLESIGHT_DB_NAME=hotkey\n");
  assert.throws(() => settings(file), /Invalid database/);
});

for (const mode of ["failed startup", "termination"]) {
  test(
    "Agent temporary files are reclaimed on " + mode,
    { timeout: 30000 },
    async (t) => {
      const root = scratch(t);
      const dir = join(root, "agent", "dist");
      const marker = join(root, "ready");
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "main.js"),
        `
      const fs = require('node:fs');
      const tmp = require('node:os').tmpdir();
      const path = require('node:path');
      fs.writeFileSync(path.join(tmp,'sentinel'), 'temporary');
      fs.writeFileSync(process.env.PROBE_PATH, tmp);
      if (process.env.PROBE_MODE === 'failed startup') process.exit(7);
      setInterval(() => {}, 1000);
    `,
      );
      const previous = process.cwd();
      const config = {
        services: { agent: { PROBE_MODE: mode, PROBE_PATH: marker } },
      };
      let child;
      try {
        process.chdir(root);
        child = start("agent", config);
      } finally {
        process.chdir(previous);
      }
      const closed = once(child, "close");
      try {
        for (let i = 0; i < 400 && !existsSync(marker); i++) await delay(25);
        assert.ok(existsSync(marker));
        const path = readFileSync(marker, "utf8");
        assert.ok(path.startsWith(join(tmpdir(), "ripplesight-child-")));
        if (mode === "termination") {
          assert.ok(existsSync(join(path, "sentinel")));
          child.kill("SIGTERM");
        }
        const [status] = await closed;
        if (mode === "failed startup") assert.equal(status, 7);
        assert.ok(!existsSync(path));
      } finally {
        if (child.exitCode === null && child.signalCode === null)
          child.kill("SIGKILL");
        await closed;
      }
    },
  );
}

test("a missing browser fails before reading settings or starting Docker", (t) => {
  const dir = scratch(t);
  const result = spawnSync(
    process.execPath,
    [resolve("scripts/check-runtime.mjs"), "--browser"],
    {
      cwd: dir,
      env: environment({
        PLAYWRIGHT_CHROMIUM_EXECUTABLE: join(dir, "absent-browser"),
      }),
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Chromium preflight failed/);
  assert.deepEqual(readdirSync(dir), []);
});

test("runtime checks remove temporary credentials when Compose is unavailable", (t) => {
  const dir = scratch(t);
  writeFileSync(join(dir, ".env.example"), readFileSync(".env.example"));
  const env = environment({});
  for (const key in env) {
    if (/^(path|temp|tmp|tmpdir)$/i.test(key)) delete env[key];
  }
  const result = spawnSync(
    process.execPath,
    [resolve("scripts/check-runtime.mjs")],
    {
      cwd: dir,
      env: { ...env, TMP: dir, TEMP: dir, TMPDIR: dir, PATH: dir },
      windowsHide: true,
      encoding: "utf8",
      timeout: 15000,
    },
  );
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes("Compose failed: config"));
  assert.ok(!result.stderr.includes("Compose failed: down"));
  assert.deepEqual(readdirSync(dir), [".env.example"]);
});

for (const scenario of [
  "unsafe volume",
  "unsafe infrastructure",
  "unsafe bootstrap source",
  "startup and teardown errors",
]) {
  test("runtime isolation protects existing data on " + scenario, (t) => {
    const dir = scratch(t);
    writeFileSync(join(dir, ".env.example"), readFileSync(".env.example"));
    // Exercise the CLI in a separate process. No real Docker project or binary is involved.
    const script = `
      import cp from 'node:child_process';
      import { syncBuiltinESMExports } from 'node:module';
      import { pathToFileURL } from 'node:url';
      import { appendFileSync } from 'node:fs';
      cp.spawnSync = (cmd, args) => {
        if (cmd === 'go' || args[0] === 'logs') return {status:0, stdout:''};
        if (cmd !== 'docker' || args[0] !== 'compose') throw Error('Unexpected command');
        const name = args[args.indexOf('--project-name')+1];
        const action = args.find(arg => ['config','up','down'].includes(arg));
        const infra = args.includes('docker-compose-env.yml');
        appendFileSync('operations', action+'\\n');
        if (action !== 'config') return {status:1, stderr:'simulated failure'};
        const unsafe = process.env.SCENARIO === 'unsafe volume' ||
          (process.env.SCENARIO === 'unsafe infrastructure' && infra);
        const plan = {
          name, services:{postgres:{}},
          networks:{default:{name:name+'_default'}},
          volumes:{pg_data:{name:unsafe?'existing_pg_data':name+'_pg_data'}},
        };
        if (process.env.SCENARIO === 'unsafe bootstrap source') {
          plan.services.postgres.volumes = [{
            type:'bind', read_only:true, source:'unrelated.sql',
            target:'/docker-entrypoint-initdb.d/10-roles.sql',
          }];
        }
        return {status:0, stdout:JSON.stringify(plan)};
      };
      syncBuiltinESMExports();
      await import(pathToFileURL(process.env.CHECK_SCRIPT));
    `;
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd: dir,
        env: environment({
          TMP: dir,
          TEMP: dir,
          TMPDIR: dir,
          CHECK_SCRIPT: resolve("scripts/check-runtime.mjs"),
          SCENARIO: scenario,
        }),
        windowsHide: true,
        encoding: "utf8",
        timeout: 15000,
      },
    );
    assert.equal(result.status, 1);
    const actions = readFileSync(join(dir, "operations"), "utf8")
      .trim()
      .split("\n");
    const writes = actions.filter((a) => a !== "config");
    if (scenario.startsWith("unsafe")) {
      assert.deepEqual(writes, []);
      assert.deepEqual(readdirSync(dir).sort(), [".env.example", "operations"]);
      assert.match(
        result.stderr,
        scenario === "unsafe bootstrap source"
          ? /Unsafe test mount/
          : /Unsafe test volume/,
      );
    } else {
      assert.deepEqual(writes, ["up", "down"]);
      // The launcher creates a build directory before invoking Go.
      assert.deepEqual(readdirSync(dir).sort(), [
        ".env.example",
        ".tmp",
        "operations",
      ]);
      assert.deepEqual(readdirSync(join(dir, ".tmp", "bin")), []);
      assert.match(result.stderr, /Compose failed: up/);
      assert.match(result.stderr, /Compose failed: down/);
    }
  });
}

test("all checks the Web build before starting Agent or compiling Go", (t) => {
  const dir = scratch(t);
  const env = environment({ TMP: dir, TEMP: dir, TMPDIR: dir });
  writeFileSync(join(dir, ".env.example"), readFileSync(".env.example"));
  execFileSync(process.execPath, [resolve("scripts/init-local.mjs")], {
    cwd: dir,
    env,
    windowsHide: true,
  });
  mkdirSync(join(dir, "agent", "dist"), { recursive: true });
  mkdirSync(join(dir, "frontend", "scripts"), { recursive: true });
  writeFileSync(
    join(dir, "agent", "dist", "main.js"),
    "require('node:fs').writeFileSync('unexpected', 'started')",
  );
  writeFileSync(join(dir, "frontend", "scripts", "start.mjs"), "");
  const result = spawnSync(
    process.execPath,
    [resolve("scripts/local.mjs"), "all"],
    { cwd: dir, env, encoding: "utf8", windowsHide: true, timeout: 10000 },
  );
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes("Build web first"));
  assert.equal(existsSync(join(dir, "agent", "unexpected")), false);
  assert.equal(existsSync(join(dir, ".tmp", "bin")), false);
  assert.equal(
    readdirSync(dir).some((name) => name.startsWith("ripplesight-child-")),
    false,
  );
});
