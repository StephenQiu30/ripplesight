// Run from the repository root. Only fresh throw-away clusters are admitted.
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const secret = () => randomBytes(24).toString("hex");
function exec(
  cmd,
  args,
  { cwd, env = {}, input, expectedFailure = false, step = cmd } = {},
) {
  const result = spawnSync(cmd, args, {
    cwd,
    input,
    encoding: "utf8",
    timeout: 150000,
    env: { ...process.env, ...env },
    windowsHide: true,
  });
  if (result.error || result.status === null)
    throw new Error(step + " could not run");
  if (expectedFailure) {
    assert.ok(
      result.status !== 0 &&
        /permission denied|already exists|Unexpected migration identity/.test(
          result.stderr,
        ),
      step + " did not deny access as expected",
    );
  } else if (result.status !== 0) {
    // Database tools can include a DSN in stderr. Only report the failed stage and SQL errors without literals.
    const reason =
      result.stderr.match(
        /(?:P\d{4}|permission denied for schema \w+|ERROR:  [A-Za-z ]+)/,
      )?.[0] ?? "nonzero exit";
    throw new Error(step + " failed (" + reason + ")");
  }
  return result.stdout.trim();
}

async function verify(agentFirst) {
  const id = secret().slice(0, 12);
  const db = "hotkey_test_" + id;
  const env = {
    POSTGRES_DB: db,
    POSTGRES_INITDB_ARGS: "--no-sync",
    POSTGRES_PASSWORD: secret(),
    RIPPLESIGHT_BUSINESS_PASSWORD: secret(),
    RIPPLESIGHT_BUSINESS_MIGRATION_PASSWORD: secret(),
    RIPPLESIGHT_AGENT_PASSWORD: secret(),
    RIPPLESIGHT_AGENT_MIGRATION_PASSWORD: secret(),
  };
  const container = exec(
    "docker",
    [
      "run",
      "-d",
      "--rm",
      "--tmpfs",
      "/var/lib/postgresql",
      "--name",
      "ripplesight-test-" + id,
      "-p",
      "127.0.0.1::5432",
      ...Object.keys(env).flatMap((k) => ["-e", k]),
      "postgres:18.6",
    ],
    { env, step: "disposable PostgreSQL" },
  );
  assert.match(container, /^[a-f0-9]{64}$/);
  try {
    const docker = (...args) => exec("docker", ["exec", container, ...args]);
    for (let n = 0; ; n++) {
      try {
        docker("pg_isready", "-h", "127.0.0.1", "-U", "postgres", "-d", db);
        break;
      } catch (e) {
        if (n === 90) throw e;
        if (n === 12) console.log("waiting for first initialization");
        await delay(500);
      }
    }
    console.log("PostgreSQL ready");
    const endpoint = exec("docker", ["port", container, "5432/tcp"]);
    assert.match(endpoint, /^127\.0\.0\.1:\d+$/);
    const sql = (role, input, step, expectedFailure = false) =>
      exec(
        "docker",
        [
          "exec",
          "-i",
          container,
          "psql",
          "-X",
          "-qAt",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          role,
          "-d",
          db,
        ],
        { input, step, expectedFailure },
      );
    const dsn = (role, password) => {
      const url = new URL("postgresql://" + endpoint + "/" + db);
      url.username = role;
      url.password = password;
      url.searchParams.set("sslmode", "disable");
      return url.href;
    };
    const bootstrap = readFileSync("backend/database/bootstrap.sql", "utf8");
    const permissions = readFileSync(
      "backend/database/migrations/0001_permissions.sql",
      "utf8",
    );
    sql("postgres", bootstrap, "bootstrap");
    sql(
      "ripplesight_business_runtime",
      permissions,
      "wrong migration role",
      true,
    );
    const wrongPath = "SET search_path TO missing_schema;\n";
    sql(
      "ripplesight_business_migrator",
      wrongPath + permissions,
      "missing business schema",
      true,
    );
    sql(
      "ripplesight_agent_migrator",
      wrongPath +
        readFileSync(
          "agent/prisma/migrations/0001_permissions/migration.sql",
          "utf8",
        ),
      "missing agent schema",
      true,
    );
    const migrateBusiness = () =>
      sql("ripplesight_business_migrator", permissions, "business migration");
    const migrateAgent = () =>
      exec(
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
          env: {
            RIPPLESIGHT_AGENT_MIGRATION_URL: dsn(
              "ripplesight_agent_migrator",
              env.RIPPLESIGHT_AGENT_MIGRATION_PASSWORD,
            ),
          },
          step: "Prisma migration",
        },
      );
    const sequence = agentFirst
      ? [migrateAgent, migrateBusiness]
      : [migrateBusiness, migrateAgent];
    for (const migrate of [...sequence, ...sequence]) {
      migrate();
      console.log(migrate.name, "ok");
    }
    assert.equal(
      sql(
        "postgres",
        "SELECT count(*) FROM agent._prisma_migrations WHERE finished_at IS NOT NULL;",
        "migration state",
      ),
      "1",
    );
    for (const schema of ["agent", "business"]) {
      const other = schema === "business" ? "agent" : "business";
      const runtime = "ripplesight_" + schema + "_runtime",
        owner = "ripplesight_" + schema + "_migrator";
      const foreign = "ripplesight_" + other + "_runtime";
      sql(owner, "BEGIN; CREATE TABLE rolled(id int); ROLLBACK;", "rollback");
      assert.equal(
        sql(
          owner,
          "SELECT to_regclass('rolled') IS NULL;",
          "rollback visibility",
        ),
        "t",
      );
      sql(
        owner,
        "CREATE TABLE acl_probe (id int); INSERT INTO acl_probe VALUES (1);",
        "owner create",
      );
      sql(runtime, "CREATE TABLE denied (id int);", "runtime DDL", true);
      sql(
        runtime,
        "SELECT * FROM acl_probe;",
        "no implicit table access",
        true,
      );
      sql(owner, "GRANT SELECT ON acl_probe TO " + runtime + ";", "grant");
      assert.equal(
        sql(runtime, "SELECT id FROM acl_probe;", "granted read"),
        "1",
      );
      sql(
        foreign,
        "SELECT * FROM " + schema + ".acl_probe;",
        "cross read",
        true,
      );
      sql(
        foreign,
        "INSERT INTO " + schema + ".acl_probe VALUES (2);",
        "cross write",
        true,
      );
      sql(
        owner,
        "CREATE TABLE " + other + ".denied(id int);",
        "cross DDL",
        true,
      );
      sql(owner, "REVOKE SELECT ON acl_probe FROM " + runtime + ";", "revoke");
      sql(runtime, "SELECT * FROM acl_probe;", "revoked read", true);
      sql(owner, "GRANT SELECT ON acl_probe TO " + runtime + ";", "restore");
      assert.equal(
        sql(runtime, "SELECT id FROM acl_probe;", "restored access"),
        "1",
      );
    }
    exec(
      "go",
      [
        "test",
        "-count=1",
        "-run",
        "^TestIntegrationRuntime$",
        "./internal/diagnostic",
      ],
      {
        cwd: "backend",
        env: {
          RIPPLESIGHT_TEST_DATABASE_URL: dsn(
            "ripplesight_business_runtime",
            env.RIPPLESIGHT_BUSINESS_PASSWORD,
          ),
        },
        step: "GORM probe",
      },
    );
    exec(
      process.execPath,
      ["node_modules/vitest/vitest.mjs", "run", "test/database.spec.ts"],
      {
        cwd: "agent",
        env: {
          RIPPLESIGHT_TEST_AGENT_URL: dsn(
            "ripplesight_agent_runtime",
            env.RIPPLESIGHT_AGENT_PASSWORD,
          ),
        },
        step: "Prisma runtime probe",
      },
    );
    console.log(
      "PASS",
      agentFirst ? "Agent then Go" : "Go then Agent",
      "repeat, rollback, ACL, revocation, recovery, runtime probes",
    );
  } finally {
    exec("docker", ["rm", "-f", "-v", container], {
      step: "remove disposable test cluster",
    });
    console.log("Temporary cluster removed");
  }
}
await verify(false);
await verify(true);
