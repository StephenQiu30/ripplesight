import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { join } from "node:path";
const url = process.env.RIPPLESIGHT_WEB_ORIGIN;
assert.equal(new URL(url).hostname, "127.0.0.1");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
});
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
      await page.waitForFunction(() =>
        [...document.querySelectorAll("[data-reveal]")].every(
          (el) =>
            getComputedStyle(el).filter === "none" &&
            getComputedStyle(el).opacity === "1",
        ),
      );
      await page.screenshot({
        path: join(
          process.env.RIPPLESIGHT_SCREENSHOT_DIR,
          width + "-" + id + ".png",
        ),
        fullPage: true,
      });
    }
    await page.goto(url + "/");
    await page.getByRole("heading", { level: 1 }).waitFor();
    async function checkSurfaces() {
      const lines = await page
        .locator(
          'header,[data-slot="sidebar-inner"],[data-slot="item"],[data-slot="badge"],[data-slot="alert"][role="status"],[data-slot="sidebar-inset"],[data-slot="card"],[data-slot="card-footer"],[data-slot="accordion-item"]',
        )
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => {
              const style = getComputedStyle(node);
              return (
                ["Top", "Bottom", "Left", "Right"].some(
                  (side) =>
                    parseFloat(style["border" + side + "Width"]) > 0 &&
                    style["border" + side + "Color"] !== "rgba(0, 0, 0, 0)",
                ) || style.boxShadow !== "none"
              );
            })
            .map((node) => node.dataset.slot || node.tagName),
        );
      assert.deepEqual(lines, []);
      assert.equal(
        await page
          .locator(
            "header [data-slot=separator],main > [data-slot=separator],[data-slot=card] [data-slot=separator],[data-landing] [data-slot=separator]",
          )
          .count(),
        0,
      );
    }
    await checkSurfaces();
    const keywords = page.getByLabel("关注词");
    await page.keyboard.press("Tab");
    await keywords.focus();
    assert.ok(
      await keywords.evaluate((node) => {
        const style = getComputedStyle(node);
        return (
          parseFloat(style.borderTopWidth) > 0 &&
          parseFloat(style.outlineWidth) > 0
        );
      }),
    );
    await keywords.blur();
    await shot("landing");
    await page.getByLabel("关注词").fill("光伏，储能");
    await page.getByLabel("待匹配文本").fill("储能项目");
    await page.getByText("词面命中 · 储能").waitFor();
    const create = page.getByRole("button", { name: "用这些词新建主题" });
    await create.focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#seeds").inputValue(), "光伏，储能");
    await page.keyboard.press("Escape");
    await page
      .locator("button:focus")
      .filter({ hasText: "用这些词新建主题" })
      .waitFor();
    await page.getByRole("link", { name: "打开工作台" }).click();
    await page.waitForURL(url + "/workspace");
    assert.equal(
      (await page.request.get(url + "/api/v1/system/status")).status(),
      200,
    );
    for (const path of ["/team", "/login", "/api/not-allowed"])
      assert.equal((await page.request.get(url + path)).status(), 404);
    assert.equal(await page.locator("input[type=password]").count(), 0);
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
      "settings",
      "health",
    ]) {
      await page.goto(url + "/" + id);
      await page.locator("h1").first().waitFor();
      if (id === "health") await page.locator(".service-row").first().waitFor();
      if (id !== "health") await page.locator(".probe a").waitFor();
      if (id === "workspace") {
        if (width === 390)
          await page.getByRole("button", { name: "打开导航" }).click();
        const nav = page.getByRole("navigation", { name: "主导航" });
        await nav
          .locator('[data-sidebar="menu-button"][aria-current="page"]')
          .waitFor();
        assert.equal(await nav.getByRole("link").count(), 15);
        if (width === 390) {
          await page.keyboard.press("Escape");
          await page.locator('[data-slot="sidebar-trigger"]:focus').waitFor();
        } else {
          await page.getByRole("button", { name: "收起导航" }).click();
          assert.equal(
            await nav.evaluate((el) => !!el.closest("[inert]")),
            true,
          );
          await page.keyboard.press("Shift+Tab");
          assert.equal(
            await nav.evaluate((el) => el.contains(document.activeElement)),
            false,
          );
          await page.getByRole("button", { name: "打开导航" }).click();
        }
        await page.emulateMedia({
          colorScheme: "dark",
          reducedMotion: "reduce",
        });
        await page.locator('[data-reveal][data-reduced="true"]').waitFor();
        await shot("dark");
        await page.emulateMedia({
          colorScheme: "light",
          reducedMotion: "no-preference",
        });
        await page.locator('[data-reveal][data-reduced="false"]').waitFor();
      }
      await checkSurfaces();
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
    await checkSurfaces();
    await shot("draft");
    await page.getByRole("button", { name: "收藏主题" }).click();
    await page.getByRole("button", { name: "取消收藏" }).waitFor();
    await page.keyboard.press("Control+k");
    await page.getByLabel("页面名称").fill("兴趣工作台");
    await page.keyboard.press("Enter");
    await page.waitForURL(url + "/workspace");
    await page.getByText("查看主题草稿").click();
    await page.getByText("测试主题", { exact: true }).waitFor();
    const download = page.waitForEvent("download");
    await page.getByLabel("下载草稿").click();
    assert.equal(await (await download).failure(), null);
    const peer = await context.newPage();
    await peer.goto(url + "/topics");
    await peer.getByText("尚未建立监测主题").waitFor();
    await peer.close();
    await page.goto(url + "/settings");
    await page.locator(".probe a").waitFor();
    assert.equal(
      await page.getByText(/退出登录|会话有效期|团队成员/).count(),
      0,
    );
    assert.deepEqual(errors, []);
    console.log("PASS", width);
    await context.close();
  }
} finally {
  await browser.close();
}
