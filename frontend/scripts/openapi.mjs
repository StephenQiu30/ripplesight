import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import {
  readFile,
  readdir,
  mkdir,
  mkdtemp,
  writeFile,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { format, resolveConfig } from "prettier";
import { validate, responseTypes } from "./contract.mjs";
const require = createRequire(import.meta.url);
const converter = createRequire(require.resolve("@umijs/openapi"))(
  "swagger2openapi",
);
let conversions = 0;
converter.convertObj = () => {
  conversions++;
  throw new Error("Swagger 2 conversion forbidden");
};
const { generateService } = require("@umijs/openapi");
const action = process.argv[2];
assert.ok(["generate", "check"].includes(action));
const base = new URL(
  process.env.RIPPLESIGHT_API_ORIGIN ?? "http://127.0.0.1:8667",
);
assert.ok(
  base.protocol === "http:" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname) &&
    !base.username &&
    !base.password,
);
const response = await fetch(new URL("/openapi.json", base), {
  redirect: "error",
  signal: AbortSignal.timeout(5000),
});
assert.equal(response.status, 200);
const bytes = Buffer.from(await response.arrayBuffer());
const local = await readFile("../backend/internal/server/openapi.json");
assert.ok(
  local.equals(bytes),
  "Start the Go API built from this workspace before generating.",
);
await validate(JSON.parse(bytes.toString()));
const temp = await mkdtemp(join(tmpdir(), "ripplesight-openapi-"));
try {
  const schemaPath = join(temp, "openapi.json");
  await writeFile(schemaPath, bytes);
  await generateService({
    schemaPath,
    serversPath: temp,
    projectName: "api",
    requestLibPath: "../request",
    namespace: "API",
    enumStyle: "string-literal",
    isCamelCase: true,
    declareType: "type",
    nullable: false,
    templatesFolder: resolve("scripts/templates"),
    hook: {
      customOptionsDefaultValue: responseTypes,
      customType(schema, ns, defaultType) {
        if (schema?.nullable) return defaultType(schema, ns) + " | null";
      },
    },
  });
  assert.ok((await readFile(schemaPath)).equals(bytes));
  assert.equal(conversions, 0);
  const generated = join(temp, "api");
  const files = (await readdir(generated)).sort();
  assert.deepEqual(files, ["index.ts", "system.ts", "typings.d.ts"]);
  const out = "src/api";
  if (action === "generate") await mkdir(out, { recursive: true });
  for (const file of files) {
    const content = await format(
      await readFile(join(generated, file), "utf8"),
      { ...(await resolveConfig("package.json")), filepath: file },
    );
    const dest = join(out, file);
    if (action === "generate") await writeFile(dest, content);
    else
      assert.equal(
        (await readFile(dest, "utf8")).replaceAll("\r\n", "\n"),
        content,
        "Regenerate " + dest,
      );
  }
  assert.deepEqual((await readdir(out)).sort(), files);
  console.log(
    "OpenAPI SHA-256",
    createHash("sha256").update(bytes).digest("hex"),
  );
} finally {
  await rm(temp, { recursive: true, force: true });
}
