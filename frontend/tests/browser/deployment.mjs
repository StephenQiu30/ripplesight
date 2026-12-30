import assert from "node:assert/strict";
import { chromium } from "playwright";

const titles = {
  postgresql: "PostgreSQL",
  redis: "Redis",
  kafka: "Kafka",
  minio: "MinIO",
  worker: "Worker",
  scheduler: "Scheduler",
  agent: "Agent",
  pi: "Pi Native",
  agent_database: "Prisma",
  model: "推理模型",
};

function launchBrowser() {
  return chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  });
}

// Playwright can use a headless shell even when its full Chrome executable is absent.
export async function checkChromium() {
  const browser = await launchBrowser();
  await browser.close();
}

// Called only by the disposable runtime check.
export async function checkDeployment(origin, checks) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    );
    const status = origin + "/api/v1/system/status";
    await page.goto(origin + "/");
    await page.getByRole("link", { name: "打开工作台" }).click();
    await page.waitForURL(origin + "/workspace");
    await page.goto(origin + "/health");
    const rows = page.locator(".service-row");
    await rows.first().waitFor();
    assert.equal(await rows.count(), checks.length);
    for (const check of checks) {
      const title = page.getByText(titles[check.name], { exact: true });
      const badge = rows.filter({ has: title }).locator(".dot[data-state]");
      assert.equal(
        await badge.getAttribute("data-state"),
        check.state,
        check.name,
      );
    }
    const report = await page.request.get(status);
    assert.equal(report.status(), 200);
    assert.deepEqual((await report.json()).checks, checks);
    const ready = await page.request.get(origin + "/api/health/ready");
    assert.equal(ready.status(), 503);
    assert.equal((await ready.json()).code, "NOT_READY");
    console.log("PASS direct workspace, ten live checks and readiness");
  } finally {
    await browser.close();
  }
}
