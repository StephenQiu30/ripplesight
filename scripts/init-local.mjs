import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";

const vars = parseEnv(readFileSync(".env.example", "utf8"));
const output = Object.entries(vars).map(([key, value]) => {
  const generated = key.endsWith("_USER")
    ? randomBytes(8).toString("hex")
    : randomBytes(24).toString("hex");
  return key + "=" + (value || generated);
});
try {
  writeFileSync(".env.ripplesight", output.join("\n") + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  console.log("Created .env.ripplesight. Keep this file private.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("Existing .env.ripplesight left unchanged.");
}
