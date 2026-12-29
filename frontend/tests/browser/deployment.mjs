import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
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

// Called only by the disposable runtime check. Never fall back to an existing local account.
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
    assert.equal((await page.request.get(status)).status(), 401);
    await page.goto(origin + "/login");
    await page.locator("#confirm").waitFor();
    const password = randomBytes(24).toString("hex");
    // A Playwright error during fill can include the value in the call log.
    try {
      await page.getByLabel("用户名").fill("isolated-check");
      await page.locator("#password").fill(password);
      await page.locator("#confirm").fill(password);
      await page.keyboard.press("Enter");
    } catch {
      throw new Error("Cannot initialize the temporary Web account");
    }
    await page.waitForURL(origin + "/workspace");
    await page.goto(origin + "/health");
    const rows = page.locator(".service-row");
    await rows.first().waitFor();
    assert.equal(await rows.count(), checks.length);
    for (const check of checks) {
      const title = page.getByText(titles[check.name], { exact: true });
      const badge = rows.filter({ has: title }).locator(".state-label");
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
    await page.context().clearCookies();
    assert.equal((await page.request.get(status)).status(), 401);
    console.log(
      "PASS temporary Web account, ten live checks, readiness and session boundary",
    );
  } finally {
    await browser.close();
  }
}
