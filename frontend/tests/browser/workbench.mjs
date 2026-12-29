import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { join } from "node:path";
const url = process.env.RIPPLESIGHT_WEB_ORIGIN;
assert.equal(new URL(url).hostname, "127.0.0.1");
assert.ok(process.env.RIPPLESIGHT_WEB_HOME?.includes("ui-test-"));
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
});
const password = process.env.RIPPLESIGHT_TEST_SECRET;
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
      timezoneId: "Europe/London",
      viewport: { width, height: width === 390 ? 844 : 960 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    async function shot(id) {
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        id,
      );
      await page.screenshot({
        path: join(
          process.env.RIPPLESIGHT_SCREENSHOT_DIR,
          width + "-" + id + ".png",
        ),
        fullPage: true,
      });
    }
    await page.goto(url + "/topics");
    await page.waitForURL(url + "/login");
    assert.equal(
      (await page.request.get(url + "/api/v1/system/status")).status(),
      401,
    );
    await shot("login");
    await page.getByLabel("用户名").fill("local-test");
    await page.locator("#password").fill(password);
    if (width === 1440) await page.locator("#confirm").fill(password);
    await page.keyboard.press("Enter");
    await page.waitForURL(url + "/workspace");
    for (const id of [
      "workspace",
      "topics",
      "discover",
      "favorites",
      "leaderboard",
      "sources",
      "jobs",
      "events",
      "content",
      "alerts",
      "reports",
      "agent",
      "data",
      "team",
      "settings",
      "health",
    ]) {
      await page.goto(url + "/" + id);
      await page.locator("h1").first().waitFor();
      if (id === "health") await page.locator(".service-row").first().waitFor();
      if (id !== "health") await page.locator(".probe a").waitFor();
      await shot(id);
      if (id !== "health") {
        const api = url + "/api/v1/system/status";
        const real = await (await page.request.get(api)).json();
        let state = "loading";
        let release;
        const pending = new Promise((done) => {
          release = done;
        });
        await page.route(api, async (route) => {
          if (state === "loading") await pending;
          const status =
            { error: 502, denied: 403, unauthorized: 401 }[state] ?? 200;
          await route.fulfill({
            status,
            json:
              status === 200
                ? { ...real, code: "NOT_READY", checks: [] }
                : { code: "ACCESS_DENIED" },
          });
        });
        const refresh = () =>
          page.getByRole("button", { name: "刷新实例状态" }).click();
        await refresh();
        await page.getByRole("status", { name: "正在读取实例状态" }).waitFor();
        await shot("states/" + id + "-loading");
        state = "empty";
        release();
        await page.getByText("暂无检查结果").waitFor();
        await shot("states/" + id + "-empty");
        state = "error";
        await refresh();
        await page.getByText("无法读取实例状态").waitFor();
        await shot("states/" + id + "-error");
        state = "denied";
        await refresh();
        await page.getByText("无权读取实例状态").waitFor();
        await shot("states/" + id + "-denied");
        await page.unroute(api);
        await page.getByRole("button", { name: "重新检查" }).click();
        await page.locator(".probe a").waitFor();
        for (const tab of await page.getByRole("tab").all()) {
          await tab.click();
          assert.equal(await tab.getAttribute("aria-selected"), "true");
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            id,
          );
        }
        if (id === "workspace") {
          await page.route(api, (route) =>
            route.fulfill({ status: 401, json: { code: "ACCESS_DENIED" } }),
          );
          await refresh();
          await page.getByText("无权读取实例状态").waitFor();
          await page.unroute(api);
        }
      }
      await page.keyboard.press("Tab");
      assert.ok(
        await page.evaluate(() => document.activeElement !== document.body),
      );
    }
    await page.goto(url + "/topics");
    await page.getByRole("button", { name: "新建主题" }).first().click();
    await page.locator("#topic").fill("测试主题");
    await page.locator("#seeds").fill("风能，光伏");
    await page.locator("#exclude").fill("风能");
    await page.getByRole("button", { name: "预览规则" }).click();
    await page.getByText(/排除词与监测词冲突/).waitFor();
    await page.locator("#exclude").fill("广告");
    await page.getByRole("button", { name: "预览规则" }).click();
    await page.locator("#trial").fill("风能 广告");
    await page.getByText("排除 · 含有「广告」").waitFor();
    await page.locator("#trial").fill("风能");
    await page.getByText("词面命中 · 风能").waitFor();
    await shot("preview");
    await page.getByRole("button", { name: "保存草稿" }).click();
    await page.getByText("测试主题", { exact: true }).first().waitFor();
    await shot("draft");
    await page.getByRole("button", { name: "收藏主题" }).click();
    await page.getByRole("button", { name: "取消收藏" }).waitFor();
    await page.keyboard.press("Control+k");
    await page.getByLabel("页面名称").fill("兴趣工作台");
    await page.keyboard.press("Enter");
    await page.waitForURL(url + "/workspace");
    await page.getByText("查看主题草稿").click();
    await page.getByText("测试主题", { exact: true }).waitFor();
    const peer = await page.context().newPage();
    await peer.goto(url + "/settings");
    await peer.locator(".probe a").waitFor();
    if (width === 390)
      await page.getByRole("button", { name: "打开导航" }).click();
    await page.getByRole("button", { name: "退出登录" }).click();
    await page.waitForURL(url + "/login");
    await peer.waitForURL(url + "/login");
    await peer.close();
    assert.equal(
      (await page.request.get(url + "/api/v1/system/status")).status(),
      401,
    );
    assert.deepEqual(errors, []);
    console.log("PASS", width);
    await context.close();
  }
} finally {
  await browser.close();
}
