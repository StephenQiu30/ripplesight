import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const origin = process.env.RIPPLESIGHT_WEB_ORIGIN ?? "http://127.0.0.1:8666";
const api = process.env.RIPPLESIGHT_API_ORIGIN ?? "http://127.0.0.1:8667";
for (const value of [api, origin]) {
  const url = new URL(value);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.origin, value);
}
const directory = process.env.RIPPLESIGHT_SCREENSHOT_DIR;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
});
const errors = [];
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 1000 },
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(error.message));
    const capture = async (name) => {
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        "horizontal overflow " + name,
      );
      if (directory)
        await page.screenshot({
          path: join(directory, `web-${width}-${name}.png`),
          fullPage: true,
        });
    };
    await page.goto(origin + "/login");
    await page.getByLabel("用户名").fill("local-test");
    await page.locator("#password").fill(process.env.RIPPLESIGHT_TEST_SECRET);
    await page.keyboard.press("Enter");
    await page.waitForURL(origin + "/workspace");
    await page.goto(origin + "/health");
    const worker = page.getByRole("button", { name: /Worker/ });
    await worker.waitFor();
    assert.equal(await page.locator(".service-row").count(), 10);

    await capture("live");
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await capture("dark");
    await page.emulateMedia({
      colorScheme: "light",
      reducedMotion: "no-preference",
    });
    await page.getByRole("button", { name: "诊断说明" }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => document.activeElement?.getAttribute("aria-label") === "诊断说明",
    );
    await worker.focus();
    await page.keyboard.press("Space");
    await page.getByText(/检查执行进程/).waitFor();
    assert.equal(await worker.getAttribute("aria-expanded"), "true");
    await page.keyboard.press("Enter");
    const snapshot = await (
      await page.request.get(origin + "/api/v1/system/status")
    ).json();
    const request = origin + "/api/v1/system/status";
    let pending;
    const wait = new Promise((resolve) => {
      pending = resolve;
    });
    let next = "loading";
    await page.route(request, async (route) => {
      if (next === "loading") await wait;
      const status = next === "denied" ? 403 : next === "error" ? 502 : 200;
      await route.fulfill({
        status,
        json:
          status !== 200
            ? { code: next.toUpperCase() }
            : next === "empty"
              ? { ...snapshot, code: "NOT_READY", checks: [] }
              : {
                  ...snapshot,
                  code: "READY",
                  checks: snapshot.checks.map((c) => ({
                    ...c,
                    state: "online",
                  })),
                },
      });
    });
    const refresh = () =>
      page.getByRole("button", { name: "重新检查" }).click();
    await refresh();
    await page.getByText("正在检查", { exact: true }).waitFor();
    await capture("loading");
    next = "normal";
    pending();
    await worker.waitFor();
    await capture("normal");
    const all = page.getByRole("radio", { name: /全部/ });
    await all.focus();
    await page.keyboard.press("ArrowDown");
    await page.waitForFunction(() =>
      document.activeElement?.textContent?.includes("正常"),
    );
    await page.keyboard.press("Space");
    await page.getByRole("radio", { name: /正常/, checked: true }).waitFor();
    await page.getByRole("radio", { name: /异常/ }).click();
    await page.getByText("暂无符合条件的检查项").waitFor();
    await page.getByRole("button", { name: "查看全部" }).click();
    await worker.waitFor();
    for (const [state, title] of [
      ["empty", "暂无检查结果"],
      ["error", "无法获取服务状态"],
      ["denied", "无权查看服务状态"],
    ]) {
      next = state;
      await refresh();
      await page.getByRole("heading", { name: title }).waitFor();
      assert.equal(await worker.count(), 0);
      await capture(state);
    }
    assert.equal(
      (await page.request.get(origin + "/api/private")).status(),
      404,
    );
    next = "normal";
    await refresh();
    await worker.waitFor();
    await page.close();
    console.log(
      "PASS",
      width,
      "live, keyboard, filters, normal, loading, empty, error, denied, recovery",
    );
  }
  const docs = await browser.newPage();
  const requests = [];
  docs.on("request", (r) => requests.push(r.url()));
  const fetched = docs.waitForResponse(api + "/openapi.json");
  await docs.goto(api + "/docs");
  const expected = await readFile("../backend/internal/server/openapi.json");
  assert.ok(expected.equals(await (await fetched).body()));
  await docs.locator(".opblock").first().waitFor({ timeout: 8000 });
  assert.equal(await docs.locator(".opblock").count(), 3);
  assert.ok(
    requests.every(
      (url) => url.startsWith(api + "/") || url.startsWith("data:"),
    ),
  );
  assert.deepEqual(errors, []);
  console.log("PASS Swagger UI local assets, contract bytes and 3 operations");
} finally {
  await browser.close();
}
