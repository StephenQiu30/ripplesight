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
    timeout:
      cmd === "docker" && ["run", "rm"].includes(args[0]) ? 1800000 : 150000,
    env: { ...process.env, ...env },
    windowsHide: true,
  });
  if (result.error || result.status === null)
    throw new Error(step + " could not run");
  if (expectedFailure) {
    assert.ok(
      result.status !== 0 &&
        /permission denied|Unexpected migration identity/.test(result.stderr),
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
    PGCTLTIMEOUT: "360",
    POSTGRES_PASSWORD: secret(),
    RIPPLESIGHT_BUSINESS_PASSWORD: secret(),
    RIPPLESIGHT_BUSINESS_MIGRATION_PASSWORD: secret(),
    RIPPLESIGHT_AGENT_PASSWORD: secret(),
    RIPPLESIGHT_AGENT_MIGRATION_PASSWORD: secret(),
  };
  const label = "ripplesight.isolation=" + id;
  const owned = () =>
    exec("docker", ["ps", "-aq", "--no-trunc", "--filter", "label=" + label], {
      step: "find test cluster",
    });
  let failure;
  try {
    // A daemon outage can interrupt removal. Leave a precise, non-secret identifier for recovery.
    console.log("Checking disposable PostgreSQL", label);
    const container = exec(
      "docker",
      [
        "run",
        "-d",
        "--health-cmd",
        "pg_isready -h 127.0.0.1 -U postgres -d " + db,
        "--health-interval=4s",
        "--health-timeout=15s",
        "--health-start-period=360s",
        "--health-retries=20",
        "--label",
        label,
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
    assert.equal(owned(), container);
    const deadline = Date.now() + 600000;
    for (;;) {
      const state = exec(
        "docker",
        [
          "inspect",
          "--format",
          "{{.State.Status}} {{.State.Health.Status}} {{.State.ExitCode}}",
          container,
        ],
        { step: "inspect test cluster" },
      );
      if (state === "running healthy 0") break;
      if (state !== "running starting 0" || Date.now() >= deadline)
        throw new Error("PostgreSQL startup failed (" + state + ")");
      await delay(2000);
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
    const agentPermissions = readFileSync(
      "agent/prisma/migrations/0001_permissions/migration.sql",
      "utf8",
    );
    sql(
      "ripplesight_agent_runtime",
      agentPermissions,
      "wrong Agent migration role",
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
      wrongPath + agentPermissions,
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
        owner,
        "CREATE TYPE acl_kind AS ENUM ('probe'); CREATE FUNCTION acl_fn() RETURNS int LANGUAGE SQL AS 'SELECT 1';",
        "owner creates type and function",
      );
      assert.equal(
        sql(
          runtime,
          "SELECT NOT has_type_privilege('acl_kind','USAGE') AND NOT has_function_privilege('acl_fn()','EXECUTE');",
          "default type and function privileges",
        ),
        "t",
      );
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
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    try {
      // A failed 'docker run' can still leave a container behind. Only remove this invocation's label.
      const remaining = owned();
      if (remaining) {
        assert.match(remaining, /^[a-f0-9]{64}$/);
        exec("docker", ["rm", "-f", "-v", remaining], {
          step: "remove disposable test cluster",
        });
      }
      assert.equal(owned(), "", "test cluster remained after cleanup");
      console.log("Temporary cluster removed");
    } catch (cleanupError) {
      if (failure)
        throw new AggregateError(
          [failure, cleanupError],
          "Test and cleanup both failed",
        );
      throw cleanupError;
    }
  }
}
await verify(false);
await verify(true);
