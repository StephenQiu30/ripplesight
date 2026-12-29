import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validate } from "../../scripts/contract.mjs";

const contract = () =>
  JSON.parse(
    readFileSync(
      new URL("../../../backend/internal/server/openapi.json", import.meta.url),
      "utf8",
    ),
  );

describe("Go to Umi contract", () => {
  it("accepts the generated read-only subset", async () => {
    await expect(validate(contract())).resolves.toBeUndefined();
  });
  it.each([
    "legacy",
    "unknownRef",
    "missingError",
    "unsupportedStatus",
    "weakField",
    "duplicateOperation",
    "unsafePath",
  ])("rejects %s", async (bad) => {
    const spec = contract();
    const ready = spec.paths["/health/ready"].get;
    switch (bad) {
      case "legacy":
        spec.swagger = "2.0";
        break;
      case "unknownRef":
        ready.responses["200"].content["application/json"].schema.$ref =
          "https://fixture.invalid/schema";
        break;
      case "missingError":
        delete ready.responses["503"];
        break;
      case "unsupportedStatus":
        ready.responses["202"] = ready.responses["200"];
        break;
      case "weakField":
        spec.components.schemas[
          ready.responses["200"].content["application/json"].schema.$ref
            .split("/")
            .at(-1)
        ].required = [];
        break;
      case "duplicateOperation":
        ready.operationId = "getLiveness";
        break;
      case "unsafePath":
        spec.paths["/other"] = spec.paths["/health/live"];
        break;
    }
    await expect(validate(spec)).rejects.toThrow();
  });
});
