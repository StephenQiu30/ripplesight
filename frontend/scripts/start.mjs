import { cpSync } from "node:fs";
import { resolve } from "node:path";

// Next.js does not copy static chunks into standalone automatically.
process.env.HOSTNAME = "127.0.0.1";
process.env.PORT ??= "8666";
cpSync(resolve(".next/static"), resolve(".next/standalone/.next/static"), {
  recursive: true,
});
await import("../.next/standalone/server.js");
