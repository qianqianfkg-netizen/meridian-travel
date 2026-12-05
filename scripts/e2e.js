const { chromium } = require("playwright-core");
const path = require("node:path");

const BASE = "http://127.0.0.1:3000";

async function main() {
  const browser = await chromium.launch({
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "light",
  });
  const results = [];
  const record = (name, ok, detail = "") => {
    results.push({ name, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
  };

  // ---------- Briefing ----------
  {
    const page = await context.newPage();
    await page.goto(`${BASE}/briefing`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    record("briefing loads", await page.locator("h1").isVisible());
    await page.getByTestId("briefing-pill-FR").click();
    await page.waitForTimeout(700);
    record(
      "briefing country switch",
      (await page.getByTestId("briefing-hero-title").textContent())?.includes(
        "法国",
      ) && page.url().includes("c=FR"),
    );
    const rate = await page.getByTestId("fx-rate-cny-local").textContent();
    record("fx converter loaded", Boolean(rate && !rate.includes("NaN")), rate);
    await page.getByRole("button", { name: "切换深浅色" }).click();
    await page.waitForTimeout(400);
    record(
      "theme switch",
      (await page.locator("html").getAttribute("class"))?.includes("dark") ??
        false,
    );
    await page.close();
  }

  // ---------- Studio ----------
  {
    const page = await context.newPage();
    await page.goto(`${BASE}/studio`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1200);
    record("studio loads", await page.getByText("多日时间轴").isVisible());
    const nodeCounter = page.getByText(/DAYS · \d+ NODES/).first();
    const initialCounterText = (await nodeCounter.textContent()) ?? "";
    const initialNodes = Number(/(\d+) NODES/.exec(initialCounterText)?.[1] ?? 0);
    record("studio seed item count", initialNodes > 0, initialCounterText.trim());

    const dropped = await page.evaluate(() => {
      const source = [...document.querySelectorAll("div[draggable]")].find(
        (el) => el.textContent?.includes("银阁寺"),
      );
      const target = document.querySelector('[data-day="1"] > div');
      if (!source || !target) return false;
      const dt = new DataTransfer();
      source.dispatchEvent(
        new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }),
      );
      target.dispatchEvent(
        new DragEvent("dragover", { bubbles: true, dataTransfer: dt }),
      );
      target.dispatchEvent(
        new DragEvent("drop", { bubbles: true, dataTransfer: dt }),
      );
      return true;
    });
    await page.waitForTimeout(800);
    const afterCounterText = (await nodeCounter.textContent()) ?? "";
    const afterNodes = Number(/(\d+) NODES/.exec(afterCounterText)?.[1] ?? 0);
    record(
      "drag entity into day",
      dropped && afterNodes === initialNodes + 1,
      `${initialNodes} → ${afterNodes}`,
    );

    await page.getByRole("button", { name: "保存行程" }).click();
    // The save confirmation is a sonner toast; the copy is "已同步云端" (or
    // "仅保存在本机" when Supabase is unavailable) — there is no "行程已保存"
    // string in the product.
    const saveToast = await page
      .getByText(/已同步云端|仅保存在本机/)
      .first()
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    record("save trip", saveToast);

    await page.getByRole("button", { name: /票据 OCR/ }).click();
    await page.waitForTimeout(400);
    await page.getByRole("tab", { name: "手动录入" }).click();
    await page.getByRole("button", { name: "创建空白票据" }).click();
    await page
      .getByPlaceholder("上海浦东 PVG · T1")
      .fill("东京羽田 HND · T3");
    await page
      .getByPlaceholder("大阪关西 KIX · T1")
      .fill("上海浦东 PVG · T1");
    await page.getByPlaceholder("MU515").fill("MU999");
    await page
      .getByRole("button", { name: "加入时间轴" })
      .evaluate((element) => element.click());
    await page.waitForTimeout(900);
    const ticketCounterText = (await nodeCounter.textContent()) ?? "";
    const ticketNodes = Number(/(\d+) NODES/.exec(ticketCounterText)?.[1] ?? 0);
    record(
      "manual ticket to timeline",
      ticketNodes === afterNodes + 1,
      `${afterNodes} → ${ticketNodes}`,
    );

    await page.waitForTimeout(4000);
    const attrib = await page.locator(".maplibregl-ctrl-attrib").first().textContent().catch(() => "");
    record(
      "map fallback renders",
      Boolean(attrib && /Esri|CARTO|OpenStreetMap/.test(attrib)),
      attrib?.replace(/\s+/g, " ").slice(0, 60),
    );
    await page.screenshot({ path: "screenshots/e2e-studio.png" });
    await page.close();
  }

  // ---------- Journeys ----------
  {
    const page = await context.newPage();
    await page.goto(`${BASE}/journeys`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1200);
    const cards = await page.locator("article").count();
    record("journeys shows three trips", cards === 3, `cards=${cards}`);
    const firstCard = page.locator("article").first();
    await firstCard.hover();
    await firstCard.locator('button[title="更换封面"]').click({ force: true });
    await page.waitForTimeout(500);
    record(
      "cover dialog opens",
      await page.getByText("三合一封面选择器", { exact: false }).isVisible(),
    );
    await page.getByRole("tab", { name: "图库" }).click();
    await page.waitForTimeout(300);
    const thumbs = page.locator('[role="dialog"] button.aspect-square');
    const thumbCount = await thumbs.count();
    record("gallery covers available", thumbCount > 0, `thumbs=${thumbCount}`);
    if (thumbCount > 1) await thumbs.nth(1).click();
    await page.getByRole("button", { name: "保存封面" }).click();
    await page.waitForTimeout(1000);
    record("cover saved", await page.getByText("封面已更新").isVisible());
    await page.screenshot({ path: "screenshots/e2e-journeys.png" });
    await page.close();
  }

  // ---------- Globe ----------
  {
    const page = await context.newPage();
    // `?e2e=1` arms the globe's debug bridge (`isDebugGlobe()` in
    // globe-client.tsx); without it `__GLOBE_MAP__` / `__GLOBE_DEBUG__` are
    // never installed and every waitForFunction below times out.
    await page.goto(`${BASE}/globe?e2e=1`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => Boolean(window.__GLOBE_MAP__) && window.__GLOBE_DEBUG__?.buckets.length === 7,
      null,
      { timeout: 30000 },
    );
    await page.waitForTimeout(3500);
    const clusters = await page.locator(".globe-cluster-card").count();
    record("globe clusters render", clusters > 0, `clusters=${clusters}`);

    await page.locator('.globe-cluster-card[aria-label^="土耳其"]').click();
    await page.waitForFunction(
      () => window.__GLOBE_MAP__.getZoom() >= 5.3,
      null,
      { timeout: 25000 },
    );
    await page.waitForFunction(
      () => window.__GLOBE_DEBUG__.markers.every((marker) => marker.kind === "album"),
      null,
      { timeout: 15000 },
    );
    await page.waitForTimeout(800);
    const albums = await page.locator(".globe-album-marker").count();
    record("globe splits city albums", albums >= 3, `albums=${albums}`);

    await page
      .locator('.globe-album-marker[aria-label^="区域相册 伊斯坦布尔 ·"]')
      .click({ force: true });
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-testid="album-drawer"]')
          ?.getAttribute("data-open") === "true",
      null,
      { timeout: 15000 },
    );
    await page.waitForTimeout(900);
    const drawer = page.getByTestId("album-drawer");
    const drawerText = (await drawer.textContent()) ?? "";
    record(
      "globe drawer opens",
      drawerText.includes("伊斯坦布尔") && drawerText.includes("4 张照片"),
      drawerText.replace(/\s+/g, " ").slice(0, 70),
    );
    const drawerImgs = await drawer.locator('[data-testid="album-photo"]').count();
    record("drawer photos", drawerImgs === 4, `photos=${drawerImgs}`);
    await drawer.locator('[data-testid="album-photo"]').first().click();
    const lightbox = page.getByTestId("photo-lightbox");
    await lightbox.waitFor({ state: "visible", timeout: 10000 });
    record(
      "lightbox opens",
      ((await lightbox.textContent()) ?? "").includes("伊斯坦布尔"),
    );
    await page.keyboard.press("Escape");
    await lightbox.waitFor({ state: "hidden", timeout: 5000 });
    await drawer.getByRole("button", { name: "关闭相册抽屉" }).click();
    await page.waitForTimeout(700);

    await page.getByTestId("globe-file-input").setInputFiles([
      path.join(__dirname, "fixtures", "globe", "kyoto-higashiyama.jpg"),
      path.join(__dirname, "fixtures", "globe", "kyoto-nakagyo.jpg"),
      path.join(__dirname, "fixtures", "globe", "no-gps.jpg"),
    ]);
    await page
      .getByTestId("globe-import-overlay")
      .waitFor({ state: "hidden", timeout: 120000 });
    // 3 images in: 2 with GPS + 1 GPS-less camera frame. The camera frame is
    // absorbed into the neighbouring Kyoto anchor (same city, within ±4h), so
    // all 3 land in the album instead of being parked in the unplaced panel.
    await page.waitForFunction(
      () => window.__GLOBE_DEBUG__?.photos === 3,
      null,
      { timeout: 30000 },
    );
    await page.waitForTimeout(1200);
    const status = (await page.getByTestId("globe-scan-stats").textContent()) ?? "";
    const framesText = (await page.getByTestId("globe-frame-count").textContent()) ?? "";
    record(
      "local import",
      framesText.trim().startsWith("3") &&
        status.includes("已扫描 3 张") &&
        status.includes("成功定位 2 张"),
      `${framesText.trim()} · ${status.replace(/\s+/g, " ")}`,
    );
    await page.screenshot({ path: "screenshots/e2e-globe-import.png" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => window.__GLOBE_DEBUG__?.photos === 3,
      null,
      { timeout: 30000 },
    );
    await page.waitForTimeout(1200);
    const persisted = (await page.getByTestId("globe-frame-count").textContent()) ?? "";
    record(
      "import persists in IndexedDB",
      persisted.trim().startsWith("3"),
      persisted.trim(),
    );
    await page.close();
  }

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
