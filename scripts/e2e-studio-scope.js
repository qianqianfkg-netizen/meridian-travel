/**
 * Studio scope + granularity acceptance.
 *
 * Covers:
 *   1. destination input is truly local: clear/type without auto-restore and
 *      without any background /api/atoms request;
 *   2. the atom library defaults to the current trip destination and never
 *      mixes Cambodia into a Kyoto itinerary;
 *   3. the two-pill scope switch (trip ↔ full cache) works, survives a trip
 *      switch, and the full view remains available on demand;
 *   4. backend three-level parsing: country/region → city/area → exact landmark
 *      with 3–5 nearby companions.
 *
 * Usage:
 *   pnpm build && pnpm start
 *   node scripts/e2e-studio-scope.js
 */

const { chromium } = require("playwright-core");
const { createE2eSandbox, cleanupE2eSandbox } = require("./e2e-sandbox");

const SANDBOX = createE2eSandbox("studio-scope");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(fn, timeout = 12_000, interval = 160) {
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

async function api(pathname, method = "GET", body) {
  const response = await fetch(`${BASE}${pathname}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

async function countOf(page, testId) {
  const raw = (await page.getByTestId(testId).textContent().catch(() => "")) ?? "";
  const value = Number(raw.replace(/[^\d]/g, ""));
  return Number.isFinite(value) ? value : 0;
}

function cleanAtomCacheKeys(keys) {
  const cacheFile = path.join(SANDBOX.dataDir, "atoms.json");
  if (!fs.existsSync(cacheFile)) return;
  try {
    const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    const entries = parsed?.entries ?? {};
    for (const key of Object.keys(entries)) {
      if (keys.some((needle) => key.includes(needle))) delete entries[key];
    }
    parsed.entries = entries;
    if (!Object.keys(entries).length) fs.rmSync(cacheFile, { force: true });
    else fs.writeFileSync(cacheFile, JSON.stringify(parsed, null, 2));
  } catch {
    /* best effort */
  }
}

async function uiFlow(context) {
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto(`${BASE}/studio`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("atom-destination-input").waitFor({ timeout: 25_000 });
  await page.waitForTimeout(900);
  const input = page.getByTestId("atom-destination-input");
  const initial = await input.inputValue();

  /* ---------------- 1. local input ---------------- */
  const atomRequests = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/atoms/")) atomRequests.push(request.url());
  });
  await input.fill("");
  await page.waitForTimeout(700);
  const cleared = await input.inputValue();
  await input.fill("随意输入不存在的目的地");
  await page.waitForTimeout(700);
  const typed = await input.inputValue();
  record(
    "destination input can be cleared and typed freely",
    cleared === "" &&
      typed === "随意输入不存在的目的地" &&
      /京都|日本/.test(initial),
    `initial=${initial}, cleared=${JSON.stringify(cleared)}, typed=${typed}`,
  );
  record(
    "typing alone never triggers a backend atom request",
    atomRequests.length === 0,
    `requests=${atomRequests.length}`,
  );

  /* ---------------- 2. scoped Kyoto search ---------------- */
  await input.fill("京都");
  await page.getByTestId("atom-search-button").click();
  const kyotoReady = await waitFor(
    async () => (await countOf(page, "atom-count-attraction")) >= 6,
    15_000,
  );
  const scopeTrip = page.getByTestId("atom-scope-current");
  const scopeAll = page.getByTestId("atom-scope-all");
  record(
    "Kyoto search defaults to the current-destination scope",
    kyotoReady &&
      (await scopeTrip.getAttribute("aria-pressed")) === "true" &&
      ((await page.getByTestId("atom-scope-summary").textContent()) ?? "").includes("日本") &&
      (await countOf(page, "atom-count-attraction")) === 9 &&
      (await page.locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]').count()) === 0,
    `attractions=${await countOf(page, "atom-count-attraction")}`,
  );

  /* ---------------- 3. cross-country search + isolation ---------------- */
  const totalBeforeCambodia = await countOf(page, "atom-scope-all-count");
  await input.fill("柬埔寨 暹粒");
  await page.getByTestId("atom-search-button").click();
  const cambodiaStored = await waitFor(
    async () => (await countOf(page, "atom-scope-all-count")) > totalBeforeCambodia,
    15_000,
  );
  const tripCountWithCambodia = await countOf(page, "atom-scope-current-count");
  record(
    "a deliberate cross-country search stays in the strict scope",
    cambodiaStored &&
      (await scopeTrip.getAttribute("aria-pressed")) === "true" &&
      (await countOf(page, "atom-count-attraction")) === 9 &&
      (await page.locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]').count()) === 0 &&
      tripCountWithCambodia === 16,
    `scope=${tripCountWithCambodia}, total=${await countOf(page, "atom-scope-all-count")}`,
  );

  await input.fill("京都");
  await page.getByTestId("atom-search-button").click();
  const backToKyoto = await waitFor(
    async () => (await scopeTrip.getAttribute("aria-pressed")) === "true",
    15_000,
  );
  const kyotoAttractions = await countOf(page, "atom-count-attraction");
  record(
    "returning to Kyoto hides Cambodia again",
    backToKyoto &&
      kyotoAttractions === 9 &&
      (await page.locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]').count()) === 0 &&
      (await page.locator('[data-testid="atom-card"][data-atom-name="伏见稻荷大社"]').count()) === 1,
    `attractions=${kyotoAttractions}, total=${await countOf(page, "atom-scope-all-count")}, tripBadge=${tripCountWithCambodia}`,
  );

  await scopeAll.click();
  await page.waitForTimeout(500);
  const fullHasCambodia =
    (await page.locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]').count()) === 1;
  await scopeTrip.click();
  await page.waitForTimeout(400);
  const scopedHidesCambodia =
    (await page.locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]').count()) === 0;
  record(
    "scope switch can explicitly reveal and re-hide the full cache",
    fullHasCambodia && scopedHidesCambodia,
  );

  /* ---------------- 4. trip switch isolation ---------------- */
  await page.goto(`${BASE}/studio?trip=trip-paris-left-bank`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByTestId("atom-destination-input").waitFor({ timeout: 20_000 });
  await page.waitForTimeout(900);
  const parisInput = await page.getByTestId("atom-destination-input").inputValue();
  const parisScope =
    (await page.getByTestId("atom-scope-summary").textContent()) ?? "";
  const parisHasKyoto =
    (await page.locator('[data-testid="atom-card"][data-atom-name="伏见稻荷大社"]').count()) > 0;
  const parisHasCambodia =
    (await page.locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]').count()) > 0;
  record(
    "switching to the Paris trip hides all Kyoto/Cambodia material",
    parisInput === "巴黎" &&
      parisScope.includes("法国") &&
      !parisHasKyoto &&
      !parisHasCambodia &&
      (await page.getByTestId("atom-scope-current").getAttribute("aria-pressed")) === "true",
    `input=${parisInput}, scope=${parisScope.replace(/\s+/g, " ").slice(0, 46)}`,
  );

  await page.goto(`${BASE}/studio?trip=trip-kyoto-autumn`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByTestId("atom-destination-input").waitFor({ timeout: 20_000 });
  const kyotoBack = await waitFor(
    async () =>
      (await page.locator('[data-testid="atom-card"][data-atom-name="伏见稻荷大社"]').count()) === 1,
    10_000,
  );
  record(
    "returning to the Kyoto trip restores only Kyoto material",
    kyotoBack &&
      (await page.locator('[data-testid="atom-card"][data-atom-name="吴哥窟"]').count()) === 0 &&
      (await page.getByTestId("atom-scope-current").getAttribute("aria-pressed")) === "true",
  );

  record("no uncaught page errors in the scope flow", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 160));
  await page.screenshot({ path: "screenshots/m04-atom-scope.png" });
  await page.close();
}

async function apiFlow() {
  const country = await api("/api/atoms/attractions", "POST", {
    destination: "土耳其",
    mode: "search",
    forceRefresh: true,
  });
  const countryCities = new Set((country.data?.atoms ?? []).map((atom) => atom.city));
  record(
    "API · country/region query expands across cities",
    country.status === 200 &&
      (country.data?.atoms?.length ?? 0) >= 6 &&
      countryCities.size >= 2 &&
      String(country.data?.notice ?? "").includes("国家/大区级"),
    `cities=${[...countryCities].join(" / ")}`,
  );

  const city = await api("/api/atoms/attractions", "POST", {
    destination: "京都",
    mode: "search",
    forceRefresh: true,
  });
  const cityAtoms = city.data?.atoms ?? [];
  record(
    "API · city query stays inside the requested city",
    city.status === 200 &&
      cityAtoms.length >= 6 &&
      cityAtoms.every((atom) => atom.city === "京都") &&
      cityAtoms.every((atom) => atom.country === "日本") &&
      !cityAtoms.some((atom) => /吴哥|暹粒|柬埔寨/.test(atom.name + atom.city)),
    `n=${cityAtoms.length}`,
  );

  const area = await api("/api/atoms/attractions", "POST", {
    destination: "岚山",
    mode: "search",
    forceRefresh: true,
  });
  const areaNames = (area.data?.atoms ?? []).map((atom) => atom.name);
  record(
    "API · area query keeps only the named district",
    area.status === 200 &&
      area.data?.granularity === "area" &&
      area.data?.focus?.area === "岚山" &&
      areaNames.includes("岚山竹林与天龙寺") &&
      areaNames.length >= 1 &&
      String(area.data?.notice ?? "").includes("区域级"),
    `names=${areaNames.slice(0, 5).join(" / ")}`,
  );

  const landmark = await api("/api/atoms/attractions", "POST", {
    destination: "伏见稻荷大社",
    mode: "search",
    forceRefresh: true,
  });
  const landmarkNames = (landmark.data?.atoms ?? []).map((atom) => atom.name);
  record(
    "API · exact landmark returns itself + 3–5 nearby attractions",
    landmark.status === 200 &&
      landmarkNames[0] === "伏见稻荷大社" &&
      landmarkNames.length >= 4 &&
      landmarkNames.length <= 6 &&
      String(landmark.data?.notice ?? "").includes("精确定点"),
    `${landmarkNames.length} atoms: ${landmarkNames.join(" / ")}`,
  );

  const restaurant = await api("/api/atoms/restaurants", "POST", {
    destination: "菊乃井 本店",
    forceRefresh: true,
  });
  const restaurantNames = (restaurant.data?.atoms ?? []).map((atom) => atom.name);
  record(
    "API · exact restaurant returns itself + nearby high-rated tables",
    restaurant.status === 200 &&
      restaurantNames[0] === "菊乃井 本店" &&
      restaurantNames.length >= 4 &&
      restaurantNames.length <= 6 &&
      String(restaurant.data?.notice ?? "").includes("精确定点"),
    `${restaurantNames.length} restaurants: ${restaurantNames.join(" / ")}`,
  );
}

async function main() {
  cleanAtomCacheKeys(["京都", "柬埔寨", "土耳其", "岚山", "伏见稻荷", "菊乃井"]);
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1500, height: 1020 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "light",
  });

  try {
    await uiFlow(context);
    await apiFlow();
  } finally {
    await browser.close();
  }

  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} passed` +
      (failed.length ? ` · ${failed.length} failed` : " · all green"),
  );
  if (failed.length) process.exitCode = 1;
  cleanupE2eSandbox(SANDBOX.dir);
}

main().catch((error) => {
  console.error(error);
  cleanupE2eSandbox(SANDBOX.dir);
  process.exitCode = 1;
});
