/**
 * Module 3 acceptance — 造物工作台原子素材库 (`/studio`).
 *
 * Covers, in demo mode (no LLM key) plus a local mock LLM for the cache path:
 *   1. destination input backspace-to-empty + clear button (no auto-refill)
 *   2. destination search → attraction + restaurant atoms into the library
 *   3. attraction dossier drawer (history / best time / tickets / route / tips)
 *   4. restaurant Google rating + green/red signed sentiment tags
 *   5. wishlist star → wishlist tab → unstar
 *   6. single-card import into a chosen Day
 *   7. checkbox A/B/C → bulk import into Day 5
 *   8. paste-mode guide decomposition (attractions + restaurants)
 *   9. manual add → complete-single → edit → save / save-and-import
 *  10. Japan-only default scope, full-cache toggle, multi-country chips
 *  11. three-level granularity: country / city / district / exact POI pinning
 *  12. blocked CDN → in-house SVG art fallback (no broken images)
 *  13. API contracts: archive data, half-step durations, ticket/history fields,
 *      scope alignment, legacy v0.3 compatibility, `.data/atoms.json` cache.
 *
 * Usage:
 *   pnpm build && pnpm start      # or pnpm dev
 *   node scripts/e2e-atoms.js
 */

const { chromium } = require("playwright-core");
const { createE2eSandbox, cleanupE2eSandbox } = require("./e2e-sandbox");
const path = require("node:path");

const SANDBOX = (() => {
  if (process.env.MERIDIAN_DATA_DIR) {
    return {
      dir: path.dirname(process.env.MERIDIAN_DATA_DIR),
      dataDir: process.env.MERIDIAN_DATA_DIR,
      env: process.env,
    };
  }
  if (process.env.MERIDIAN_E2E_SANDBOX) {
    return {
      dir: process.env.MERIDIAN_E2E_SANDBOX,
      dataDir: path.join(process.env.MERIDIAN_E2E_SANDBOX, ".data"),
      env: process.env,
    };
  }
  return createE2eSandbox("atoms");
})();
const { spawn } = require("node:child_process");
const fs = require("node:fs");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const MOCK_PORT = Number(process.env.MOCK_LLM_PORT ?? 4021);
const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}/v1`;

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(fn, timeout = 10_000, interval = 150) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      if (await fn()) return true;
    } catch {
      /* keep polling */
    }
    await sleep(interval);
  }
  return false;
}

async function textOf(page, testId) {
  return (await page.getByTestId(testId).textContent().catch(() => "")) ?? "";
}

async function countOf(page, testId) {
  const raw = await textOf(page, testId);
  const value = Number(raw.replace(/[^\d]/g, ""));
  return Number.isFinite(value) ? value : 0;
}

async function api(pathname, method = "GET", body) {
  const response = await fetch(`${BASE}${pathname}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

async function waitForMock() {
  for (let index = 0; index < 50; index += 1) {
    try {
      const response = await fetch(`${MOCK_URL}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [] }),
      });
      if (response.ok) return true;
    } catch {
      /* not ready */
    }
    await sleep(120);
  }
  return false;
}

function halfStep(value) {
  return Math.abs(value * 2 - Math.round(value * 2)) < 1e-6;
}

async function runUi(page) {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto(`${BASE}/studio`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("atom-destination-input").waitFor({ timeout: 20_000 });
  await page.waitForTimeout(700);

  const initialDestination = await page
    .getByTestId("atom-destination-input")
    .inputValue();
  record(
    "destination auto-filled from trip / briefing",
    /京都|日本/.test(initialDestination),
    initialDestination,
  );

  /* ---------------- 0. input can be fully cleared (no bounce) ---------- */
  const queryInput = page.getByTestId("atom-destination-input");
  await queryInput.click();
  for (let index = 0; index < 4; index += 1) {
    await queryInput.press("Backspace");
  }
  await page.waitForTimeout(900);
  const afterBackspace = await queryInput.inputValue();
  record(
    "destination input can be deleted to empty without bouncing back",
    afterBackspace === "",
    `value=${JSON.stringify(afterBackspace)}`,
  );
  await page.waitForTimeout(900);
  record(
    "empty destination stays empty (no effect refill)",
    (await queryInput.inputValue()) === "",
  );

  await queryInput.fill("日本");
  await page.waitForTimeout(200);
  const clearVisible = await page
    .getByTestId("atom-destination-clear")
    .isVisible()
    .catch(() => false);
  await page.getByTestId("atom-destination-clear").click();
  await page.waitForTimeout(400);
  record(
    "destination clear button empties the input",
    clearVisible && (await queryInput.inputValue()) === "",
    `value=${JSON.stringify(await queryInput.inputValue())}`,
  );

  /* ---------------- 1. destination search ---------------- */
  await queryInput.fill("京都");
  await page.getByTestId("atom-search-button").click();
  const searched = await waitFor(async () => {
    const attractions = await countOf(page, "atom-count-attraction");
    const restaurants = await countOf(page, "atom-count-restaurant");
    return attractions >= 6 && restaurants >= 6;
  }, 15_000);
  const attractionCount = await countOf(page, "atom-count-attraction");
  const restaurantCount = await countOf(page, "atom-count-restaurant");
  record(
    "destination search fills attraction + restaurant library",
    searched,
    `attractions=${attractionCount}, restaurants=${restaurantCount}`,
  );
  const notice = await textOf(page, "atom-notice");
  record(
    "offline archive notice is explicit",
    notice.includes("离线") && notice.includes("零 Token"),
    notice.slice(0, 120),
  );

  await page.waitForTimeout(5_000);
  const fallbackOnHealthyNetwork = await page
    .locator('[data-testid="atom-cover-fallback"]')
    .count();
  const resolvedCovers = await page
    .locator('[data-cover-state="loaded"], [data-cover-state="fallback"]')
    .count();
  const visibleCards = await page.locator('[data-testid="atom-card"]').count();
  record(
    "every cover resolves to a loaded image or SVG fallback",
    visibleCards > 0 && resolvedCovers === visibleCards,
    `cards=${visibleCards}, resolved=${resolvedCovers}, fallback=${fallbackOnHealthyNetwork}`,
  );

  /* ---------------- 2. attraction dossier drawer ---------------- */
  const firstAttraction = page
    .locator('[data-testid="atom-card"][data-atom-kind="attraction"]')
    .first();
  const firstAttractionName = await firstAttraction.getAttribute("data-atom-name");
  await firstAttraction.click();
  await page
    .locator('[data-testid="atom-detail-drawer"]')
    .waitFor({ timeout: 8_000 });
  const history = await textOf(page, "atom-detail-history");
  const bestTime = await textOf(page, "atom-detail-best-time");
  const tickets = await textOf(page, "atom-detail-tickets");
  const route = await textOf(page, "atom-detail-route");
  const precautions = await textOf(page, "atom-detail-precautions");
  record(
    "attraction drawer opens with deep history",
    history.length > 80,
    `${firstAttractionName} · history ${history.length} chars`,
  );
  record(
    "attraction drawer has best time + tickets + route + precautions",
    bestTime.length > 6 &&
      tickets.length > 10 &&
      route.length > 10 &&
      precautions.length > 10,
    `${bestTime.slice(0, 24)} · ${tickets.slice(0, 20)}`,
  );
  await page.getByTestId("atom-detail-close").click();
  await page.waitForTimeout(250);

  /* ---------------- 3. restaurant sentiment tags ---------------- */
  await page.getByTestId("atom-tab-restaurant").click();
  await page.waitForTimeout(350);
  const positiveTags = page.locator('[data-testid="atom-sentiment-positive"]');
  const negativeTags = page.locator('[data-testid="atom-sentiment-negative"]');
  const positiveCount = await positiveTags.count();
  const negativeCount = await negativeTags.count();
  const positiveClass = (await positiveTags.first().getAttribute("class")) ?? "";
  const negativeClass = (await negativeTags.first().getAttribute("class")) ?? "";
  const positiveText = (await positiveTags.first().textContent()) ?? "";
  const negativeText = (await negativeTags.first().textContent()) ?? "";
  record(
    "restaurant cards render green + red sentiment tags",
    positiveCount > 0 &&
      negativeCount > 0 &&
      positiveClass.includes("moss") &&
      negativeClass.includes("clay"),
    `positive=${positiveCount}, negative=${negativeCount}`,
  );
  record(
    "sentiment tags carry concrete magnitudes",
    /\d/.test(positiveText) && /\d/.test(negativeText),
    `${positiveText.trim()} / ${negativeText.trim()}`,
  );

  const firstRestaurant = page
    .locator('[data-testid="atom-card"][data-atom-kind="restaurant"]')
    .first();
  const restaurantName = await firstRestaurant.getAttribute("data-atom-name");
  await firstRestaurant.click();
  await page
    .locator('[data-testid="atom-detail-drawer"]')
    .waitFor({ timeout: 8_000 });
  const drawerPos = await page
    .locator('[data-testid="atom-detail-sentiment-positive"]')
    .count();
  const drawerNeg = await page
    .locator('[data-testid="atom-detail-sentiment-negative"]')
    .count();
  record(
    "restaurant drawer shows signed sentiment statistics",
    drawerPos > 0 && drawerNeg > 0,
    `${restaurantName} · +${drawerPos}/-${drawerNeg}`,
  );
  await page.getByTestId("atom-detail-close").click();
  await page.waitForTimeout(250);

  /* ---------------- 4. wishlist ---------------- */
  await page.getByTestId("atom-tab-attraction").click();
  await page.waitForTimeout(300);
  const wishlistCard = page
    .locator('[data-testid="atom-card"][data-atom-kind="attraction"]')
    .first();
  const wishlistName = await wishlistCard.getAttribute("data-atom-name");
  await wishlistCard.locator('[data-testid="atom-wishlist-toggle"]').click();
  await page.waitForTimeout(300);
  await page.getByTestId("atom-tab-wishlist").click();
  await page.waitForTimeout(350);
  const wishlistCount = await countOf(page, "atom-count-wishlist");
  const wishlistCards = await page.locator('[data-testid="atom-card"]').count();
  record(
    "star adds atom to wishlist pool",
    wishlistCount === 1 && wishlistCards === 1,
    `${wishlistName} · count=${wishlistCount}`,
  );
  await page
    .locator('[data-testid="atom-card"]')
    .first()
    .locator('[data-testid="atom-wishlist-toggle"]')
    .click();
  await page.waitForTimeout(350);
  record(
    "unstar empties the wishlist pool",
    (await countOf(page, "atom-count-wishlist")) === 0 &&
      (await page.locator('[data-testid="atom-empty-state"]').count()) === 1,
  );

  /* ---------------- 5. single-card import ---------------- */
  await page.getByTestId("atom-tab-attraction").click();
  await page.waitForTimeout(300);
  const importCard = page
    .locator('[data-testid="atom-card"][data-atom-kind="attraction"]')
    .first();
  const importName = await importCard.getAttribute("data-atom-name");
  await importCard.locator('[data-testid="atom-import-toggle"]').click();
  await page.waitForTimeout(200);
  await page.getByTestId("atom-import-day-0").click();
  await page.waitForTimeout(700);
  const dayOneHasName = await waitFor(
    async () =>
      (await page.locator('[data-day="0"]').getByText(importName, { exact: false }).count()) > 0,
    5_000,
  );
  record(
    "single card imports into Day 1",
    dayOneHasName,
    `${importName} → Day 1`,
  );

  /* ---------------- 6. Turkey search + bulk import ---------------- */
  const totalBeforeTurkey = await countOf(page, "atom-scope-all-count");
  await page.getByTestId("atom-scope-all").click();
  await page.getByTestId("atom-quick-土耳其").click();
  await page.getByTestId("atom-search-button").click();
  const turkeyReady = await waitFor(
    async () =>
      (await page
        .locator('[data-testid="atom-card"][data-atom-name="圣索菲亚大教堂"]')
        .count()) > 0,
    15_000,
  );
  const totalAfterTurkey = await countOf(page, "atom-scope-all-count");
  record(
    "second destination appends to the existing library",
    turkeyReady && totalAfterTurkey > totalBeforeTurkey,
    `total ${totalBeforeTurkey} → ${totalAfterTurkey}`,
  );

  const bulkNames = ["圣索菲亚大教堂", "托普卡帕宫", "蓝色清真寺"];
  for (const name of bulkNames) {
    const card = page.locator(
      `[data-testid="atom-card"][data-atom-name="${name}"]`,
    );
    await card.waitFor({ timeout: 8_000 });
    await card.locator('[data-testid="atom-select-toggle"]').click();
  }
  await page.getByTestId("atom-bulk-bar").waitFor({ timeout: 5_000 });
  const bulkText = (await page.getByTestId("atom-bulk-bar").textContent()) ?? "";
  record(
    "selecting A/B/C opens the bulk action bar",
    bulkText.includes("已选 3 项"),
    bulkText.replace(/\s+/g, " ").slice(0, 80),
  );

  await page.getByTestId("atom-bulk-day").selectOption("4");
  await page.getByTestId("atom-bulk-import").click();
  const bulkImported = await waitFor(
    async () =>
      (await page.locator('[data-day="4"]').getByText("圣索菲亚大教堂", { exact: false }).count()) > 0 &&
      (await page.locator('[data-day="4"]').getByText("托普卡帕宫", { exact: false }).count()) > 0,
    6_000,
  );
  const nodesText =
    (await page.getByText(/DAYS · \d+ NODES/).first().textContent().catch(() => "")) ?? "";
  record(
    "bulk import writes A/B/C into Day 5",
    bulkImported,
    nodesText.replace(/\s+/g, " "),
  );

  /* ---------------- 7. paste-mode decomposition ---------------- */
  await page.getByTestId("atom-mode-search").click();
  await page.getByTestId("atom-destination-input").fill("柬埔寨 暹粒");
  await page.getByTestId("atom-mode-paste").click();
  await page.waitForTimeout(200);
  const beforePasteAttractions = await countOf(page, "atom-count-attraction");
  const beforePasteRestaurants = await countOf(page, "atom-count-restaurant");
  const guide = `吴哥窟日出之后，去巴戎寺看高棉微笑，下午到塔布隆寺看树根缠绕。
晚上在 Cuisine Wat Damnak 吃现代高棉料理，记得提前订位。`;
  await page.getByTestId("atom-paste-input").fill(guide);
  await page.getByTestId("atom-paste-button").click();
  const pasteReady = await waitFor(
    async () =>
      (await countOf(page, "atom-count-attraction")) >= beforePasteAttractions + 3,
    12_000,
  );
  const pasteNotice = await textOf(page, "atom-notice");
  record(
    "paste guide decomposes into new attraction atoms",
    pasteReady &&
      (await countOf(page, "atom-count-restaurant")) >= beforePasteRestaurants + 1,
    `A ${beforePasteAttractions}→${await countOf(page, "atom-count-attraction")} · R ${beforePasteRestaurants}→${await countOf(page, "atom-count-restaurant")}`,
  );
  record(
    "paste mode labels itself as guide decomposition",
    pasteNotice.includes("攻略拆解") || pasteNotice.includes("规则提取"),
    pasteNotice.slice(0, 100),
  );
  for (const name of ["吴哥窟", "巴戎寺", "塔布隆寺"]) {
    record(
      `pasted attraction atom present: ${name}`,
      (await page.locator(`[data-testid="atom-card"][data-atom-name="${name}"]`).count()) > 0,
    );
  }
  await page.getByTestId("atom-tab-restaurant").click();
  await page.waitForTimeout(350);
  record(
    "pasted restaurant atom present: Cuisine Wat Damnak",
    (await page
      .locator('[data-testid="atom-card"][data-atom-name="Cuisine Wat Damnak"]')
      .count()) > 0,
  );
  await page.getByTestId("atom-tab-attraction").click();
  await page.waitForTimeout(250);

  /* ---------------- 7b. country scope isolation ---------------- */
  const allAttractionCount = await countOf(page, "atom-count-attraction");
  const allScopeTotal = await countOf(page, "atom-scope-all-count");
  await page.getByTestId("atom-scope-current").click();
  await page.waitForTimeout(600);
  const currentAttractionCount = await countOf(page, "atom-count-attraction");
  const currentScopeTotal = await countOf(page, "atom-scope-current-count");
  const hasAngkorInScope =
    (await page
      .locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]')
      .count()) > 0;
  const hasQueenInScope =
    (await page
      .locator('[data-testid="atom-card"][data-atom-name="女王宫"]')
      .count()) > 0;
  const hasJapanInScope =
    (await page
      .locator('[data-testid="atom-card"][data-atom-name="伏见稻荷大社"]')
      .count()) > 0;
  record(
    "Japan trip scope hides Cambodia atoms by default",
    currentAttractionCount < allAttractionCount &&
      !hasAngkorInScope &&
      !hasQueenInScope &&
      hasJapanInScope,
    `current=${currentAttractionCount}, all=${allAttractionCount}, angkor=${hasAngkorInScope}, queen=${hasQueenInScope}`,
  );
  record(
    "scope summary names Japan and current count is smaller",
    (await textOf(page, "atom-scope-summary")).includes("日本") &&
      currentScopeTotal > 0 &&
      currentScopeTotal < allScopeTotal,
    `${await textOf(page, "atom-scope-summary")} · scope=${currentScopeTotal}/${allScopeTotal}`,
  );
  await page.getByTestId("atom-scope-all").click();
  await page.waitForTimeout(500);
  record(
    "expanded full library still exposes Cambodia atoms",
    (await page
      .locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]')
      .count()) > 0,
  );
  await page.getByTestId("atom-scope-current").click();
  await page.waitForTimeout(500);

  /* ---------------- 8. manual add + complete-single ---------------- */
  await page.getByTestId("atom-scope-all").click();
  await page.waitForTimeout(350);
  await page.getByTestId("atom-manual-open").click();
  await page.getByTestId("atom-manual-dialog").waitFor({ timeout: 5_000 });
  await page.getByTestId("atom-manual-name").fill("圣索菲亚大教堂");
  await page.getByTestId("atom-manual-destination").fill("土耳其 伊斯坦布尔");
  await page.getByTestId("atom-manual-complete").click();
  const manualReady = await waitFor(
    async () => (await page.getByTestId("atom-manual-summary").count()) === 1,
    12_000,
  );
  const manualSummary = manualReady
    ? await page.getByTestId("atom-manual-summary").inputValue()
    : "";
  record(
    "manual name triggers complete-single and fills fields",
    manualReady && manualSummary.length > 10,
    manualSummary.slice(0, 48),
  );
  await page.getByTestId("atom-manual-save").click();
  await page.waitForTimeout(600);
  record(
    "completed atom can be saved into the library",
    (await page.locator('[data-testid="atom-card"][data-atom-name="圣索菲亚大教堂"]').count()) > 0,
  );

  await page.getByTestId("atom-manual-open").click();
  await page.getByTestId("atom-manual-dialog").waitFor({ timeout: 5_000 });
  await page.getByTestId("atom-manual-name").fill("圣索菲亚大教堂");
  await page.getByTestId("atom-manual-destination").fill("土耳其 伊斯坦布尔");
  await page.getByTestId("atom-manual-complete").click();
  await waitFor(
    async () => (await page.getByTestId("atom-manual-summary").count()) === 1,
    12_000,
  );
  await page.getByTestId("atom-manual-day").selectOption("2");
  await page.getByTestId("atom-manual-save-import").click();
  const manualImported = await waitFor(
    async () =>
      (await page.locator('[data-day="2"]').getByText("圣索菲亚大教堂", { exact: false }).count()) > 0,
    6_000,
  );
  record(
    "manual atom can be saved and imported to a chosen Day",
    manualImported,
    "Day 3",
  );

  /* ---------------- 8b. three-level granularity: POI + area ---------- */
  await page.getByTestId("atom-scope-current").click();
  await page.getByTestId("atom-mode-search").click();
  await page.waitForTimeout(350);
  const input = page.getByTestId("atom-destination-input");
  await input.fill("伏见稻荷大社");
  await page.getByTestId("atom-search-button").click();
  const poiPinned = await waitFor(
    async () =>
      (await page
        .locator('[data-testid="atom-card"]')
        .first()
        .getAttribute("data-atom-name")) === "伏见稻荷大社",
    12_000,
  );
  const poiFocus = await textOf(page, "atom-focus-label");
  record(
    "specific POI fetch pins the exact card at the top",
    poiPinned && poiFocus.includes("单点级") && poiFocus.includes("伏见稻荷大社"),
    `${poiFocus} · first=${await page
      .locator('[data-testid="atom-card"]')
      .first()
      .getAttribute("data-atom-name")}`,
  );

  await input.fill("京都东山区");
  await page.getByTestId("atom-search-button").click();
  const areaReady = await waitFor(
    async () => (await page.getByTestId("atom-area-focus").count()) > 0,
    12_000,
  );
  const areaFocusText = await textOf(page, "atom-area-focus");
  const areaCity = await page.getByTestId("atom-city-filter").inputValue();
  const areaNames = await page
    .locator('[data-testid="atom-card"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-atom-name") ?? ""),
    );
  record(
    "area fetch switches focus city and filters the district",
    areaReady &&
      areaFocusText.includes("东山区") &&
      areaCity === "京都" &&
      areaNames.includes("清水寺") &&
      !areaNames.includes("伏见稻荷大社"),
    `${areaFocusText} · city=${areaCity} · ${areaNames.join(",")}`,
  );

  await input.fill("Seven Hills Restaurant");
  await page.getByTestId("atom-search-button").click();
  const restaurantPoiPinned = await waitFor(
    async () =>
      (await page
        .locator('[data-testid="atom-card"]')
        .first()
        .getAttribute("data-atom-name")) === "Seven Hills Restaurant",
    12_000,
  );
  record(
    "specific restaurant POI is pinned at the top of the restaurant tab",
    restaurantPoiPinned &&
      (await page
        .locator('[data-testid="atom-card"]')
        .first()
        .getAttribute("data-atom-kind")) === "restaurant",
    await page
      .locator('[data-testid="atom-card"]')
      .first()
      .getAttribute("data-atom-name"),
  );

  record(
    "no uncaught page errors in atom flow",
    pageErrors.length === 0,
    pageErrors.slice(0, 3).join(" | "),
  );
}

async function runFallbackCover(context) {
  const page = await context.newPage();
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (/images\.unsplash\.com|commons\.wikimedia\.org|upload\.wikimedia\.org/.test(url)) {
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(`${BASE}/studio`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("atom-search-button").waitFor({ timeout: 20_000 });
  await page.getByTestId("atom-search-button").click();
  const ready = await waitFor(
    async () => (await countOf(page, "atom-count-attraction")) >= 6,
    15_000,
  );
  await page.waitForTimeout(6_000);
  const fallbacks = page.locator('[data-testid="atom-cover-fallback"]');
  const count = await fallbacks.count();
  let svgOk = false;
  let detail = "";
  if (count > 0) {
    const first = fallbacks.first();
    const name = await first.getAttribute("data-cover-name");
    const coords = await first.getAttribute("data-cover-coords");
    const src = await first.getAttribute("src");
    const decoded = decodeURIComponent(src ?? "");
    const natural = await first.evaluate((element) => ({
      width: element.naturalWidth,
      height: element.naturalHeight,
    }));
    svgOk =
      decoded.includes("<svg") &&
      decoded.includes(name ?? "___") &&
      decoded.includes((coords ?? "").split(",")[0] ?? "___") &&
      natural.width > 0 &&
      natural.height > 0;
    detail = `${name} · ${coords} · ${natural.width}x${natural.height}`;
  }
  record(
    "blocked CDN falls back to custom SVG art cover",
    ready && count >= 6 && svgOk,
    `fallbackCards=${count} · ${detail}`,
  );
  await page.screenshot({
    path: "screenshots/m03-atoms-fallback.png",
    fullPage: false,
  });
  await page.close();
}

async function runMultiCountryCheck(context) {
  const now = new Date().toISOString();
  const id = `trip-e2e-multi-${Date.now()}`;
  const trip = {
    schemaVersion: 1,
    id,
    title: "柬埔寨·老挝 联游作用域验收",
    subtitle: "E2E temporary trip",
    destination: "吴哥窟 + 琅勃拉邦",
    country: "柬埔寨",
    countries: ["柬埔寨", "老挝"],
    timeZone: "Asia/Phnom_Penh",
    currency: "USD",
    startDate: "2026-12-01",
    endDate: "2026-12-04",
    status: "draft",
    cover: { mode: "first" },
    days: [0, 1, 2, 3].map((index) => ({
      index,
      date: `2026-12-0${index + 1}`,
    })),
    entities: [],
    items: [],
    createdAt: now,
    updatedAt: now,
  };
  let page;
  try {
    const created = await api("/api/trips", "POST", { trip });
    record(
      "multi-country trip created for scope check",
      created.status >= 200 && created.status < 300,
      `status=${created.status}`,
    );
    page = await context.newPage();
    await page.goto(`${BASE}/studio?trip=${encodeURIComponent(id)}`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("atom-destination-input").waitFor({ timeout: 20_000 });
    await page.waitForTimeout(900);
    const allChip = page.getByTestId("atom-scope-multi-all");
    const cambodiaChip = page.getByTestId("atom-scope-country-柬埔寨");
    const laosChip = page.getByTestId("atom-scope-country-老挝");
    record(
      "multi-country trip renders 全部联游国 + country chips",
      (await allChip.count()) === 1 &&
        (await cambodiaChip.count()) === 1 &&
        (await laosChip.count()) === 1 &&
        (await textOf(page, "atom-scope-summary")).includes("柬埔寨") &&
        (await textOf(page, "atom-scope-summary")).includes("老挝"),
      await textOf(page, "atom-scope-summary"),
    );
    record(
      "multi-country default hides third-country atoms",
      (await page
        .locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]')
        .count()) > 0 &&
        (await page
          .locator('[data-testid="atom-card"][data-atom-name="伏见稻荷大社"]')
          .count()) === 0,
    );
    await cambodiaChip.click();
    await page.waitForTimeout(400);
    record(
      "Cambodia chip keeps Cambodia atoms visible",
      (await page
        .locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]')
        .count()) > 0,
    );
    await page.screenshot({ path: "screenshots/m03-multi-country.png" });
    await laosChip.click();
    await page.waitForTimeout(400);
    record(
      "Laos chip hides Cambodia and shows the scoped empty state",
      (await page
        .locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]')
        .count()) === 0 &&
        (await page.getByTestId("atom-empty-state").count()) === 1,
    );
  } finally {
    if (page) await page.close();
    await api(`/api/trips/${encodeURIComponent(id)}`, "DELETE");
  }
}

async function runApiChecks() {  /* ---------------- archive contracts ---------------- */
  const japan = await api("/api/atoms/attractions", "POST", {
    destination: "日本 京都",
  });
  const japanAtom = japan.data?.atoms?.[0];
  record(
    "API · attractions returns archive atoms",
    japan.status === 200 &&
      japan.data?.source === "archive" &&
      japan.data?.atoms?.length >= 6,
    `status=${japan.status}, atoms=${japan.data?.atoms?.length}`,
  );
  record(
    "API · attraction atom has coords / tickets / hours / half-step duration",
    Boolean(
      japanAtom &&
        Number.isFinite(japanAtom.lat) &&
        Number.isFinite(japanAtom.lng) &&
        japanAtom.ticketInfo?.length > 4 &&
        japanAtom.openingHours?.length > 4 &&
        halfStep(japanAtom.durationHours),
    ),
    japanAtom
      ? `${japanAtom.name} · ${japanAtom.durationHours}h · ${japanAtom.ticketInfo.slice(0, 20)}`
      : "missing",
  );
  record(
    "API · attraction atom has best time / route / deep history / precautions",
    Boolean(
      japanAtom &&
        japanAtom.bestTimeToVisit?.length > 6 &&
        japanAtom.routeSuggestion?.length > 8 &&
        japanAtom.historicalBackground?.length > 80 &&
        japanAtom.precautions?.length > 6,
    ),
    japanAtom
      ? `history=${japanAtom.historicalBackground.length}`
      : "missing",
  );
  record(
    "API · attraction atom ships 1–3 image URLs",
    Boolean(
      japanAtom &&
        Array.isArray(japanAtom.images) &&
        japanAtom.images.length >= 1 &&
        japanAtom.images.length <= 3 &&
        japanAtom.images.every((url) => /^https?:\/\//.test(url)),
    ),
    `${japanAtom?.images?.length ?? 0} images`,
  );

  /* ---------------- three-level granularity (API) ---------------- */
  const countryLevel = await api("/api/atoms/attractions", "POST", {
    destination: "日本",
  });
  record(
    "API · country level returns the country core set",
    countryLevel.status === 200 &&
      countryLevel.data?.granularity === "country" &&
      countryLevel.data?.focus?.country === "日本" &&
      countryLevel.data?.atoms?.length >= 6,
    `granularity=${countryLevel.data?.granularity}, atoms=${countryLevel.data?.atoms?.length}`,
  );

  const cityLevel = await api("/api/atoms/attractions", "POST", {
    destination: "京都",
    scope: { destination: "京都", countries: ["日本"] },
  });
  record(
    "API · city level focuses one city and aligns destination",
    cityLevel.status === 200 &&
      cityLevel.data?.granularity === "city" &&
      cityLevel.data?.focus?.city === "京都" &&
      cityLevel.data?.atoms?.every(
        (atom) =>
          atom.city === "京都" && atom.destination === "京都",
      ),
    `focus=${JSON.stringify(cityLevel.data?.focus)}, atoms=${cityLevel.data?.atoms?.length}`,
  );

  const areaLevel = await api("/api/atoms/attractions", "POST", {
    destination: "京都东山区",
  });
  const areaAtoms = areaLevel.data?.atoms ?? [];
  record(
    "API · administrative area filters to the district",
    areaLevel.status === 200 &&
      areaLevel.data?.granularity === "area" &&
      areaLevel.data?.focus?.area === "东山区" &&
      areaAtoms.length > 0 &&
      areaAtoms.length < (cityLevel.data?.atoms?.length ?? 0) &&
      !areaAtoms.some((atom) => atom.name === "伏见稻荷大社"),
    `area=${areaLevel.data?.focus?.area}, atoms=${areaAtoms.length}, names=${areaAtoms
      .map((atom) => atom.name)
      .join(",")}`,
  );

  const poiLevel = await api("/api/atoms/attractions", "POST", {
    destination: "伏见稻荷大社",
    scope: { destination: "京都", countries: ["日本"] },
  });
  const poiAtoms = poiLevel.data?.atoms ?? [];
  record(
    "API · POI level pins exact landmark first + nearby companions",
    poiLevel.status === 200 &&
      poiLevel.data?.granularity === "poi" &&
      poiLevel.data?.focus?.matchedName === "伏见稻荷大社" &&
      poiAtoms[0]?.name === "伏见稻荷大社" &&
      poiAtoms.length >= 3 &&
      poiAtoms.length <= 5 &&
      poiAtoms[0]?.destination === "京都",
    `first=${poiAtoms[0]?.name}, atoms=${poiAtoms.length}, dest=${poiAtoms[0]?.destination}`,
  );

  const restaurantPoi = await api("/api/atoms/restaurants", "POST", {
    destination: "Seven Hills Restaurant",
    scope: { destination: "京都", countries: ["日本"] },
  });
  record(
    "API · restaurant POI pins the exact table + nearby restaurants",
    restaurantPoi.status === 200 &&
      restaurantPoi.data?.granularity === "poi" &&
      restaurantPoi.data?.focus?.itemKind === "restaurant" &&
      restaurantPoi.data?.atoms?.[0]?.name === "Seven Hills Restaurant" &&
      restaurantPoi.data?.atoms?.length >= 3,
    `first=${restaurantPoi.data?.atoms?.[0]?.name}, atoms=${restaurantPoi.data?.atoms?.length}`,
  );

  const turkey = await api("/api/atoms/restaurants", "POST", {
    destination: "土耳其 伊斯坦布尔",
    cityOrArea: "伊斯坦布尔",
  });
  const restaurant = turkey.data?.atoms?.[0];
  const sentiments = restaurant?.sentimentTags ?? [];
  record(
    "API · restaurants returns 6–8 archive atoms",
    turkey.status === 200 &&
      turkey.data?.source === "archive" &&
      turkey.data?.atoms?.length >= 6 &&
      turkey.data?.atoms?.length <= 8,
    `status=${turkey.status}, atoms=${turkey.data?.atoms?.length}`,
  );
  record(
    "API · restaurant has Google rating / overall score / category label",
    Boolean(
      restaurant &&
        restaurant.googleRating >= 0 &&
        restaurant.googleRating <= 5 &&
        restaurant.overallScore >= 0 &&
        restaurant.overallScore <= 100 &&
        restaurant.categoryLabel?.length > 2,
    ),
    restaurant
      ? `${restaurant.name} · ${restaurant.googleRating} · ${restaurant.overallScore}`
      : "missing",
  );
  record(
    "API · restaurant has 3–5 signed tags with magnitudes",
    sentiments.length >= 3 &&
      sentiments.length <= 6 &&
      sentiments.some((tag) => tag.sentiment === "positive") &&
      sentiments.some((tag) => tag.sentiment === "negative") &&
      sentiments.every((tag) => /\d/.test(tag.countText)),
    sentiments.map((tag) => `${tag.sentiment}:${tag.tag}:${tag.countText}`).join(" | "),
  );

  const paste = await api("/api/atoms/attractions", "POST", {
    destination: "柬埔寨 暹粒",
    mode: "paste",
    rawText:
      "吴哥窟日出之后去巴戎寺看高棉微笑，下午到塔布隆寺看树根。晚上在 Cuisine Wat Damnak 吃饭。",
  });
  record(
    "API · paste mode decomposes guide into mixed atoms",
    paste.status === 200 &&
      paste.data?.source === "paste" &&
      paste.data?.attractions?.length >= 2 &&
      paste.data?.restaurants?.length >= 1,
    `A=${paste.data?.attractions?.length}, R=${paste.data?.restaurants?.length}`,
  );

  const single = await api("/api/atoms/complete-single", "POST", {
    name: "圣索菲亚大教堂",
    destination: "土耳其 伊斯坦布尔",
    itemType: "attraction",
  });
  record(
    "API · complete-single fills a full atom from archive",
    single.status === 200 &&
      single.data?.source === "archive" &&
      single.data?.atom?.name === "圣索菲亚大教堂" &&
      single.data?.atom?.historicalBackground?.length > 100,
    `history=${single.data?.atom?.historicalBackground?.length}`,
  );

  const unknown = await api("/api/atoms/complete-single", "POST", {
    name: "苏丹艾哈迈德广场",
    destination: "土耳其 伊斯坦布尔",
    itemType: "attraction",
  });
  record(
    "API · complete-single degrades to an editable filled skeleton",
    unknown.status === 200 &&
      unknown.data?.atom?.name === "苏丹艾哈迈德广场" &&
      unknown.data?.atom?.ticketInfo?.length > 4 &&
      unknown.data?.atom?.images?.length >= 1,
    unknown.data?.atom?.source,
  );

  /* ---------------- legacy v0.3 compatibility ---------------- */
  const legacyAttractions = await api("/api/atoms/attractions", "POST", {
    destination: "利马",
    country: "秘鲁",
    count: 3,
  });
  record(
    "API · legacy attraction request still returns entities",
    legacyAttractions.status === 200 &&
      legacyAttractions.data?.source === "mock" &&
      legacyAttractions.data?.entities?.length === 3,
    `source=${legacyAttractions.data?.source}, entities=${legacyAttractions.data?.entities?.length}`,
  );
  const legacyRestaurants = await api("/api/atoms/restaurants", "POST", {
    destination: "利马",
    country: "秘鲁",
    count: 3,
  });
  record(
    "API · legacy restaurant request keeps positiveTags",
    legacyRestaurants.status === 200 &&
      legacyRestaurants.data?.entities?.length === 3 &&
      Array.isArray(legacyRestaurants.data?.entities?.[0]?.positiveTags),
    `entities=${legacyRestaurants.data?.entities?.length}`,
  );

  /* ---------------- cache with a local mock LLM ---------------- */
  const mock = spawn(process.execPath, [path.join(__dirname, "mock-llm.js")], {
    env: { ...process.env, MOCK_LLM_PORT: String(MOCK_PORT) },
    stdio: "ignore",
  });
  let cacheChecked = false;
  try {
    if (!(await waitForMock())) {
      record("mock LLM ready", false, "mock server did not start");
      return;
    }
    record("mock LLM ready", true);
    await api("/api/ai/config", "DELETE");
    const config = await api("/api/ai/config", "POST", {
      baseUrl: MOCK_URL,
      apiKey: "e2e-atoms-key",
      model: "mock-fast",
      tavilyKey: "",
    });
    record("AI config accepts mock endpoint", config.status === 200);

    const unique = `缓存验证${Date.now()}`;
    const first = await api("/api/atoms/attractions", "POST", {
      destination: unique,
      forceRefresh: true,
    });
    const second = await api("/api/atoms/attractions", "POST", {
      destination: unique,
    });
    const cacheFile = path.join(SANDBOX.dataDir, "atoms.json");
    const fileExists = fs.existsSync(cacheFile);
    const fileText = fileExists ? fs.readFileSync(cacheFile, "utf8") : "";
    cacheChecked =
      first.status === 200 &&
      first.data?.source === "ai" &&
      second.status === 200 &&
      second.data?.source === "cache" &&
      second.data?.cached === true &&
      fileExists &&
      fileText.includes(unique);
    record(
      "API · AI atoms persist and hit sandbox atoms.json cache",
      cacheChecked,
      `first=${first.data?.source}, second=${second.data?.source}, file=${fileExists}`,
    );

    const liveRestaurants = await api("/api/atoms/restaurants", "POST", {
      destination: `餐厅缓存验证${Date.now()}`,
      forceRefresh: true,
    });
    record(
      "API · live restaurant generation carries sentiment tags",
      liveRestaurants.status === 200 &&
        liveRestaurants.data?.source === "ai" &&
        liveRestaurants.data?.atoms?.length >= 3 &&
        liveRestaurants.data?.atoms?.[0]?.sentimentTags?.length >= 3,
      `atoms=${liveRestaurants.data?.atoms?.length}`,
    );

    const liveSingle = await api("/api/atoms/complete-single", "POST", {
      name: "Maido",
      destination: "利马",
      itemType: "restaurant",
    });
    record(
      "API · live complete-single returns an AI atom",
      liveSingle.status === 200 &&
        liveSingle.data?.source === "ai" &&
        liveSingle.data?.atom?.name === "Maido",
      `source=${liveSingle.data?.source}`,
    );
  } finally {
    mock.kill("SIGTERM");
    await api("/api/ai/config", "DELETE");
  }
}

function cleanTestCache() {
  const cacheFile = path.join(SANDBOX.dataDir, "atoms.json");
  if (!fs.existsSync(cacheFile)) return;
  try {
    const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    const entries = parsed?.entries ?? {};
    for (const key of Object.keys(entries)) {
      if (key.includes("缓存验证")) delete entries[key];
    }
    if (!Object.keys(entries).length) {
      fs.rmSync(cacheFile, { force: true });
    } else {
      parsed.entries = entries;
      fs.writeFileSync(cacheFile, JSON.stringify(parsed, null, 2));
    }
  } catch {
    /* cache cleanup is best-effort */
  }
}

async function main() {
  // The acceptance environment is demo-mode. Clear any runtime key first so
  // offline archive assertions are deterministic (same convention as e2e-ai).
  await api("/api/ai/config", "DELETE");
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "light",
  });

  try {
    const page = await context.newPage();
    await runUi(page);
    await page.screenshot({ path: "screenshots/m03-atoms-library.png" });
    await page.close();
    await runMultiCountryCheck(context);
    await runFallbackCover(context);
    await runApiChecks();
  } finally {
    cleanTestCache();
    await browser.close();
    await api("/api/ai/config", "DELETE");
  }

  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} passed` +
      (failed.length ? ` · ${failed.length} failed` : " · all green"),
  );
  if (failed.length) process.exitCode = 1;
  if (!process.env.MERIDIAN_DATA_DIR && !process.env.MERIDIAN_E2E_SANDBOX) {
    cleanupE2eSandbox(SANDBOX.dir);
  }
}

main().catch((error) => {
  console.error(error);
  if (!process.env.MERIDIAN_DATA_DIR && !process.env.MERIDIAN_E2E_SANDBOX) {
    cleanupE2eSandbox(SANDBOX.dir);
  }
  process.exitCode = 1;
});
