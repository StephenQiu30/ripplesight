import { spawn } from "node:child_process";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
const home = await mkdtemp(join(tmpdir(), "ripplesight-ui-test-"));
process.env.RIPPLESIGHT_SCREENSHOT_DIR ??= join(home, "shots");
await mkdir(process.env.RIPPLESIGHT_SCREENSHOT_DIR, { recursive: true });
import { createServer } from "node:net";
const probe = createServer().listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const server = spawn(process.execPath, ["scripts/start.mjs"], {
  env: { ...process.env, PORT: String(port) },
  stdio: ["ignore", "pipe", "inherit"],
});
const exited = once(server, "exit");
try {
  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server timeout")), 30000);
    server.stdout.on("data", (data) => {
      const address = data.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (address) {
        clearTimeout(timer);
        resolve(address);
      }
    });
    server.once("exit", () => {
      clearTimeout(timer);
      reject(Error("Server stopped"));
    });
  });
  process.env.RIPPLESIGHT_WEB_ORIGIN = origin;
  await import("./workbench.mjs");
  await import("./status.mjs");
} finally {
  server.kill();
  await exited;
  await rm(home, { recursive: true, force: true });
}
