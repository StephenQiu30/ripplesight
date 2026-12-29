import assert from "node:assert/strict";
import SwaggerParser from "@apidevtools/swagger-parser";

// Only this read-only subset passed P0. New success codes and media types need their own replay tests.
const allowed = {
  "/health/live": ["getLiveness", "Heartbeat", ["200"]],
  "/health/ready": ["getReadiness", "Report", ["200", "503"]],
  "/api/v1/system/status": ["getSystemStatus", "Report", ["200"]],
};
const localRef = /^#\/components\/schemas\/[A-Za-z][A-Za-z0-9.]*$/;

export async function validate(spec) {
  assert.match(spec.openapi, /^3\.0\.\d+$/);
  assert.ok(!("swagger" in spec));
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(allowed).sort());
  for (const [path, [id, model, codes]] of Object.entries(allowed)) {
    const resource = spec.paths[path];
    assert.deepEqual(Object.keys(resource), ["get"]);
    const op = resource.get;
    assert.equal(op.operationId, id);
    assert.deepEqual(op.tags, ["system"]);
    assert.ok(!op.requestBody && !op.parameters && !op.security);
    assert.deepEqual(Object.keys(op.responses), codes);
    for (const response of Object.values(op.responses)) {
      assert.deepEqual(Object.keys(response.content), ["application/json"]);
      const ref = response.content["application/json"].schema.$ref;
      assert.match(ref, localRef);
      assert.equal(ref.split(/[./]/).at(-1), model);
    }
  }
  function check(obj) {
    if (!obj || typeof obj !== "object") return;
    if ("$ref" in obj) assert.match(obj.$ref, localRef);
    if (obj.type === "object" && obj.properties) {
      assert.deepEqual(
        [...obj.required].sort(),
        Object.keys(obj.properties).sort(),
      );
    }
    for (const value of Object.values(obj)) check(value);
  }
  check(spec);
  const names = Object.keys(spec.components.schemas).map((s) =>
    s.split(".").at(-1),
  );
  assert.equal(new Set(names).size, names.length, "Conflicting short names");
  assert.ok(!spec.security);
  await SwaggerParser.validate(structuredClone(spec), {
    resolve: { external: false },
  });
}

export function responseTypes(op) {
  assert.ok(Object.hasOwn(allowed, op.path));
  const results = Object.entries(op.responses).map(([code, res]) => {
    const ref = res.content["application/json"].schema.$ref;
    assert.match(ref, localRef);
    return (
      "{ status: " + code + "; data: API." + ref.split(/[./]/).at(-1) + " }"
    );
  });
  return {
    path: op.path,
    results: results.join(" | "),
    statuses: Object.keys(op.responses).join(","),
  };
}
