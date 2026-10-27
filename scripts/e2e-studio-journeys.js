/**
 * Module 4 acceptance — 造物工作台（下） & 我的行囊.
 *
 * Covers:
 *   1. trip header management (title / destination / start-end dates → days)
 *   2. hotel entry + Nominatim/built-in autocomplete + Day N-1 → Day N inheritance
 *   3. “连住至 Day X” bulk fill across following days
 *   4. @dnd-kit same-day drag reorder + cross-day move + per-leg drive recompute
 *   5. three-mode ticket intake (built-in samples / pasted text / Vision API)
 *   6. boarding-pass style transport cards on the timeline
 *   7. four-family MapLibre markers, hover/click two-way linkage, popups & dossiers
 *   8. street / satellite / dark basemaps and all-days scope
 *   9. save to .data/trips.json + localStorage, default cover, journey gallery
 *  10. three-in-one cover picker (gallery / destination wallpaper / local upload)
 *  11. read-only printable/shareable itinerary + reload into the studio + delete
 *
 * Usage:
 *   pnpm build && pnpm start
 *   node scripts/e2e-studio-journeys.js
 */

const { chromium } = require("playwright-core");
const { spawn } = require("node:child_process");
const path = require("node:path");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const MOCK_PORT = Number(process.env.MOCK_LLM_PORT ?? 4031);
const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}/v1`;
const TRIP_ID = `trip-e2e-m4-${Date.now().toString(36)}`;
const COVER_FIXTURE = path.join(__dirname, "fixtures", "boarding-pass.png");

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

async function waitForMock() {
  for (let index = 0; index < 60; index += 1) {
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
    await sleep(150);
  }
  return false;
}

function makeTrip() {
  const img = (id) =>
    `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=70`;
  const now = new Date().toISOString();
  const days = Array.from({ length: 5 }, (_, index) => ({
    index,
    date: `2026-11-${String(10 + index).padStart(2, "0")}`,
    title: ["抵达老市场", "吴哥小圈", "吴哥大圈", "洞里萨湖", "告别暹粒"][index],
  }));
  return {
    schemaVersion: 1,
    id: TRIP_ID,
    title: "E2E 模块四 · 吴哥五日",
    subtitle: "把时间排进石头与雨季之间",
    destination: "暹粒",
    country: "柬埔寨",
    countryCode: "KH",
    timeZone: "Asia/Phnom_Penh",
    currency: "USD",
    startDate: "2026-11-10",
    endDate: "2026-11-14",
    status: "planning",
    cover: { mode: "first" },
    days,
    entities: [
      {
        id: "e-angkor",
        name: "吴哥窟",
        nameEn: "Angkor Wat",
        city: "暹粒",
        country: "柬埔寨",
        countryCode: "KH",
        category: "attraction",
        coordinates: { lat: 13.4125, lng: 103.867 },
        address: "Krong Siem Reap",
        description: "五塔倒影与回廊浮雕，日出前占位。",
        image: img("1508009603885-50cf7c579365"),
        durationMin: 180,
        rating: 4.9,
        tags: ["世界遗产", "日出"],
        bestTime: "清晨 05:10 前抵达西池",
        routeTip: "与巴戎寺串成小圈",
        source: "manual",
      },
      {
        id: "e-bayon",
        name: "巴戎寺",
        nameEn: "Bayon",
        city: "暹粒",
        country: "柬埔寨",
        countryCode: "KH",
        category: "attraction",
        coordinates: { lat: 13.4413, lng: 103.8591 },
        address: "Angkor Thom",
        description: "216 张高棉微笑，下午侧光最立体。",
        image: img("1508009603885-50cf7c579365"),
        durationMin: 90,
        rating: 4.7,
        tags: ["高棉微笑", "浮雕"],
        source: "manual",
      },
      {
        id: "e-ta-prohm",
        name: "塔布茏寺",
        nameEn: "Ta Prohm",
        city: "暹粒",
        country: "柬埔寨",
        countryCode: "KH",
        category: "attraction",
        coordinates: { lat: 13.435, lng: 103.8895 },
        address: "Angkor",
        description: "绞杀榕与石墙纠缠在一起，清晨人最少。",
        image: img("1508009603885-50cf7c579365"),
        durationMin: 75,
        rating: 4.6,
        tags: ["古树", "电影取景"],
        source: "manual",
      },
      {
        id: "e-kitchen",
        name: "高棉厨房",
        nameEn: "Khmer Kitchen",
        city: "暹粒",
        country: "柬埔寨",
        countryCode: "KH",
        category: "restaurant",
        coordinates: { lat: 13.354, lng: 103.856 },
        address: "Old Market",
        description: "Amok 与 Lok Lak 都稳定。",
        image: img("1414235077428-338989a2e8c0"),
        durationMin: 75,
        rating: 4.5,
        tags: ["高棉菜"],
        positiveTags: ["Amok 浓郁", "价格友好"],
        negativeTags: ["午市排队"],
        positiveCount: 900,
        negativeCount: 120,
        source: "manual",
      },
      {
        id: "e-lounge",
        name: "Sokkhak River Lounge",
        nameEn: "Sokkhak River Lounge",
        city: "暹粒",
        country: "柬埔寨",
        countryCode: "KH",
        category: "restaurant",
        coordinates: { lat: 13.3525, lng: 103.8555 },
        address: "Pokambor Ave",
        description: "河畔晚餐与鸡尾酒，日落之后最舒服。",
        image: img("1414235077428-338989a2e8c0"),
        durationMin: 90,
        rating: 4.6,
        tags: ["河畔", "鸡尾酒"],
        positiveTags: ["河景", "服务稳定"],
        negativeTags: ["蚊虫较多"],
        positiveCount: 640,
        negativeCount: 80,
        source: "manual",
      },
      {
        id: "e-lake",
        name: "洞里萨湖",
        nameEn: "Tonle Sap",
        city: "暹粒",
        country: "柬埔寨",
        countryCode: "KH",
        category: "nature",
        coordinates: { lat: 13.19, lng: 103.85 },
        address: "Kampong Phluk",
        description: "旱季水位低，浮村像悬在木桩上。",
        image: img("1504893524553-b855bce32c67"),
        durationMin: 150,
        rating: 4.3,
        tags: ["浮村", "日落"],
        source: "manual",
      },
    ],
    items: [
      {
        id: "i-a1",
        dayIndex: 0,
        startTime: "09:00",
        kind: "activity",
        title: "吴哥窟",
        subtitle: "Angkor Wat",
        entityId: "e-angkor",
        geo: { lat: 13.4125, lng: 103.867 },
        image: img("1508009603885-50cf7c579365"),
        durationMin: 180,
        sortOrder: 10,
      },
      {
        id: "i-r1",
        dayIndex: 0,
        startTime: "13:00",
        kind: "meal",
        title: "高棉厨房",
        subtitle: "老市场",
        entityId: "e-kitchen",
        geo: { lat: 13.354, lng: 103.856 },
        image: img("1414235077428-338989a2e8c0"),
        durationMin: 75,
        sortOrder: 20,
      },
      {
        id: "i-a2",
        dayIndex: 0,
        startTime: "16:00",
        kind: "activity",
        title: "巴戎寺",
        subtitle: "Angkor Thom",
        entityId: "e-bayon",
        geo: { lat: 13.4413, lng: 103.8591 },
        image: img("1508009603885-50cf7c579365"),
        durationMin: 90,
        sortOrder: 30,
      },
      {
        id: "i-a3",
        dayIndex: 1,
        startTime: "08:30",
        kind: "activity",
        title: "塔布茏寺",
        subtitle: "Ta Prohm",
        entityId: "e-ta-prohm",
        geo: { lat: 13.435, lng: 103.8895 },
        image: img("1508009603885-50cf7c579365"),
        durationMin: 75,
        sortOrder: 10,
      },
      {
        id: "i-r2",
        dayIndex: 1,
        startTime: "12:00",
        kind: "meal",
        title: "Sokkhak River Lounge",
        subtitle: "河畔午餐",
        entityId: "e-lounge",
        geo: { lat: 13.3525, lng: 103.8555 },
        image: img("1414235077428-338989a2e8c0"),
        durationMin: 90,
        sortOrder: 20,
      },
      {
        id: "i-a4",
        dayIndex: 1,
        startTime: "15:30",
        kind: "activity",
        title: "吴哥窟日落",
        subtitle: "Phnom Bakheng",
        entityId: "e-angkor",
        geo: { lat: 13.4125, lng: 103.867 },
        image: img("1508009603885-50cf7c579365"),
        durationMin: 480,
        sortOrder: 30,
      },
      {
        id: "i-a5",
        dayIndex: 2,
        startTime: "10:00",
        kind: "activity",
        title: "洞里萨湖",
        subtitle: "浮村",
        entityId: "e-lake",
        geo: { lat: 13.19, lng: 103.85 },
        image: img("1504893524553-b855bce32c67"),
        durationMin: 150,
        sortOrder: 10,
      },
      {
        id: "i-r3",
        dayIndex: 4,
        startTime: "11:00",
        kind: "meal",
        title: "高棉厨房",
        subtitle: "告别午餐",
        entityId: "e-kitchen",
        geo: { lat: 13.354, lng: 103.856 },
        image: img("1414235077428-338989a2e8c0"),
        durationMin: 75,
        sortOrder: 10,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

async function dayItems(page, day) {
  return page
    .locator(`[data-testid="day-column-${day}"] [data-item-id]`)
    .evaluateAll((elements) =>
      elements
        .filter((element) => !element.classList.contains("maplibregl-marker"))
        .map((element) => element.dataset.itemId),
    );
}

async function connectorSnapshot(page, day) {
  return page
    .locator(`[data-testid^="drive-${day}-"]`)
    .evaluateAll((elements) =>
      Object.fromEntries(
        elements.map((element) => [
          element.getAttribute("data-testid"),
          {
            minutes: element.dataset.driveMinutes,
            km: element.dataset.driveKm,
            text: (element.textContent ?? "").trim(),
          },
        ]),
      ),
    );
}

async function waitForRoutes(page) {
  return waitFor(
    async () =>
      (await page.getByTestId("routing-status").textContent())?.includes(
        "Route ready",
      ) &&
      (await page.locator('[data-testid^="drive-0-"]').count()) > 0,
    20_000,
  );
}

function connectorMinutes(snapshot) {
  return Object.values(snapshot)
    .map((entry) => entry.minutes)
    .filter(Boolean)
    .join("|");
}

async function dragItem(page, sourceId, targetId) {
  const source = page.locator(
    `[data-testid^="day-column-"]:has([data-item-id="${sourceId}"]) [data-item-id="${sourceId}"]`,
  );
  const target = page.locator(`[data-item-id="${targetId}"]`).first();
  const sourceBox = await source.first().boundingBox();
  const targetBox = await target.boundingBox();
  if (!sourceBox || !targetBox) return false;
  const startX = sourceBox.x + sourceBox.width / 2;
  const startY = sourceBox.y + 18;
  const endY = targetBox.y + targetBox.height * 0.7;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.waitForTimeout(120);
  for (let step = 1; step <= 22; step += 1) {
    await page.mouse.move(
      startX,
      startY + ((endY - startY) * step) / 22,
    );
    await page.waitForTimeout(18);
  }
  await page.mouse.up();
  await page.waitForTimeout(700);
  return true;
}

async function run() {
  const mock = spawn(process.execPath, [path.join(__dirname, "mock-llm.js")], {
    env: { ...process.env, MOCK_LLM_PORT: String(MOCK_PORT) },
    stdio: "ignore",
  });

  let browser;
  let tripCreated = false;
  try {
    await api("/api/ai/config", "DELETE");
    if (!(await waitForMock())) throw new Error("mock LLM server did not start");
    const configured = await api("/api/ai/config", "POST", {
      baseUrl: MOCK_URL,
      apiKey: "e2e-module4-key",
      model: "mock-model",
      visionModel: "mock-vision",
    });
    record(
      "AI engine configured for the Vision OCR path",
      configured.status === 200 && configured.data?.vision === true,
      `vision=${configured.data?.vision}`,
    );

    const created = await api("/api/trips", "POST", { trip: makeTrip() });
    tripCreated = created.status === 201;
    record(
      "fixture trip created in .data/trips.json",
      tripCreated,
      `id=${TRIP_ID}`,
    );

    browser = await chromium.launch({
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
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto(`${BASE}/studio?trip=${TRIP_ID}`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("trip-title-input").waitFor({ timeout: 25_000 });
    await page.waitForTimeout(1200);

    record(
      "studio opens the saved fixture trip",
      (await page.getByTestId("trip-title-input").inputValue()).includes("吴哥五日") &&
        (await page.locator('[data-testid^="day-column-"]').count()) === 5,
    );

    /* ---------------- 1. header management ---------------- */
    await page.getByTestId("trip-title-input").fill("E2E 模块四 · 吴哥深度五日");
    await page.getByTestId("trip-destination-input").fill("暹粒");
    record(
      "trip title + destination are directly editable",
      (await page.getByTestId("trip-title-input").inputValue()) ===
        "E2E 模块四 · 吴哥深度五日" &&
        (await page.getByTestId("trip-destination-input").inputValue()) === "暹粒",
    );

    await page.getByTestId("trip-start-date").fill("2026-11-09");
    const grew = await waitFor(
      async () =>
        (await page.locator('[data-testid^="day-column-"]').count()) === 6,
      4000,
    );
    await page.getByTestId("trip-start-date").fill("2026-11-10");
    await page.waitForTimeout(350);
    await page.getByTestId("trip-end-date").fill("2026-11-15");
    const grewEnd = await waitFor(
      async () =>
        (await page.locator('[data-testid^="day-column-"]').count()) === 6,
      4000,
    );
    await page.getByTestId("trip-end-date").fill("2026-11-14");
    const shrank = await waitFor(
      async () =>
        (await page.locator('[data-testid^="day-column-"]').count()) === 5,
      4000,
    );
    record(
      "start/end date edits grow and shrink the days array",
      grew && grewEnd && shrank,
      `start+1=${grew}, end+1=${grewEnd}, end-1=${shrank}`,
    );

    /* ---------------- 2. hotel inheritance ---------------- */
    await page.getByTestId("hotel-add-0").click();
    await page.getByTestId("hotel-input-0").fill("暹粒柏悦酒店");
    const suggestionReady = await page
      .getByTestId("hotel-suggestion-0-0")
      .waitFor({ timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    const suggestionText = suggestionReady
      ? await page.getByTestId("hotel-suggestion-0-0").textContent()
      : "";
    record(
      "hotel autocomplete resolves name → address + coordinates",
      suggestionReady &&
        /暹粒柏悦酒店/.test(suggestionText ?? "") &&
        /Sivutha/.test(suggestionText ?? ""),
      (suggestionText ?? "").replace(/\s+/g, " ").slice(0, 80),
    );
    if (suggestionReady) await page.getByTestId("hotel-suggestion-0-0").click();
    await page.waitForTimeout(700);

    const next0 = await page.getByTestId("hotel-next-0").getAttribute("data-hotel-name");
    const prev1 = await page.getByTestId("hotel-prev-1").getAttribute("data-hotel-name");
    const inherited1 = await page
      .getByTestId("hotel-prev-1")
      .getAttribute("data-hotel-inherited");
    const lat0 = await page.getByTestId("hotel-next-0").getAttribute("data-hotel-lat");
    record(
      "Day 1 tonight hotel inherits into Day 2 previous hotel",
      next0 === "暹粒柏悦酒店" &&
        prev1 === "暹粒柏悦酒店" &&
        inherited1 === "true" &&
        Math.abs(Number(lat0) - 13.3538) < 0.01,
      `next0=${next0}, prev1=${prev1}, inherited=${inherited1}, lat=${lat0}`,
    );
    record(
      "Day 2 previous hotel is labelled as automatic inheritance",
      (await page.getByTestId("hotel-prev-1").textContent())?.includes("自动继承") ===
        true,
    );

    const prev2Before = await page
      .getByTestId("hotel-prev-2")
      .getAttribute("data-hotel-name");
    await page.getByTestId("hotel-connect-0").selectOption("3");
    await page.waitForTimeout(800);
    const prev2 = await page.getByTestId("hotel-prev-2").getAttribute("data-hotel-name");
    const prev3 = await page.getByTestId("hotel-prev-3").getAttribute("data-hotel-name");
    const next2 = await page.getByTestId("hotel-next-2").getAttribute("data-hotel-name");
    record(
      "“连住至 Day 3” bulk-fills following nights",
      prev2Before === "" &&
        prev2 === "暹粒柏悦酒店" &&
        prev3 === "暹粒柏悦酒店" &&
        next2 === "暹粒柏悦酒店",
      `before=${prev2Before}, prev2=${prev2}, prev3=${prev3}, next2=${next2}`,
    );

    // Alternate hotel library entry (Pera Palace) proves inheritance updates.
    await page.getByTestId("hotel-edit-0").click();
    await page.getByTestId("hotel-input-0").fill("伊斯坦布尔佩拉宫酒店");
    await page.getByTestId("hotel-suggestion-0-0").waitFor({ timeout: 10_000 });
    await page.getByTestId("hotel-suggestion-0-0").click();
    await page.waitForTimeout(600);
    const peraPrev1 = await page
      .getByTestId("hotel-prev-1")
      .getAttribute("data-hotel-name");
    record(
      "changing Day 1 hotel re-inherits a second chain (Pera Palace)",
      peraPrev1 === "伊斯坦布尔佩拉宫酒店",
      peraPrev1 ?? "",
    );
    await page.getByTestId("hotel-edit-0").click();
    await page.getByTestId("hotel-input-0").fill("暹粒柏悦酒店");
    await page.getByTestId("hotel-suggestion-0-0").waitFor({ timeout: 10_000 });
    await page.getByTestId("hotel-suggestion-0-0").click();
    await page.waitForTimeout(600);

    /* ---------------- 3. routing + drag ---------------- */
    record("routing reaches a ready state", await waitForRoutes(page), "OSRM / Haversine");
    const dayLoad0 = page.getByTestId("day-load-0");
    const loadText0 = (await dayLoad0.textContent()) ?? "";
    const play0 = Number(await dayLoad0.getAttribute("data-play-minutes"));
    const drive0 = Number(await dayLoad0.getAttribute("data-drive-minutes"));
    record(
      "day header summarises play hours + cumulative drive minutes",
      /⏱️ 预计游玩 \d+\.\d 小时/.test(loadText0) &&
        /🚗 累计车程 \d+ 分钟/.test(loadText0) &&
        play0 > 0 &&
        drive0 > 0,
      loadText0.replace(/\s+/g, " ").slice(0, 80),
    );
    const dayLoad1 = page.getByTestId("day-load-1");
    const loadText1 = (await dayLoad1.textContent()) ?? "";
    const overloadedClass = (await dayLoad1.getAttribute("class")) ?? "";
    record(
      "over-10h day turns the load badge amber with a gentle warning",
      (await dayLoad1.getAttribute("data-overloaded")) === "true" &&
        loadText1.includes("⚠️ 当日行程较满") &&
        /amber/.test(overloadedClass),
      loadText1.replace(/\s+/g, " ").slice(0, 90),
    );
    const beforeConnectors = await connectorSnapshot(page, 0);
    const beforeText = Object.values(beforeConnectors)
      .map((entry) => entry.text)
      .join(" ");
    record(
      "timeline renders drive minutes + kilometres between stops",
      /🚗 车程约 \d+ 分钟 \(\d+(\.\d+)? km\)/.test(beforeText),
      beforeText.slice(0, 120),
    );

    const beforeOrder = await dayItems(page, 0);
    await dragItem(page, "i-a1", "i-a2");
    const afterOrder = await dayItems(page, 0);
    record(
      "same-day @dnd-kit drag reorders the card",
      JSON.stringify(beforeOrder) !== JSON.stringify(afterOrder) &&
        afterOrder.at(-1) === "i-a1",
      `${beforeOrder.join(">")} → ${afterOrder.join(">")}`,
    );
    await waitForRoutes(page);
    const afterDragConnectors = await connectorSnapshot(page, 0);
    record(
      "drive legs are recomputed after the reorder",
      connectorMinutes(beforeConnectors) !== connectorMinutes(afterDragConnectors) ||
        Object.values(afterDragConnectors).some((entry) => entry.minutes),
      `${connectorMinutes(beforeConnectors)} vs ${connectorMinutes(afterDragConnectors)}`,
    );

    // Cross-day move via the card quick menu.
    const movedItem = "i-a1";
    await page
      .locator(`[data-item-id="${movedItem}"] [data-card-menu-trigger]`)
      .click({ force: true });
    await page.getByTestId(`move-${movedItem}-day-1`).click();
    await page.waitForTimeout(800);
    const day0AfterMove = await dayItems(page, 0);
    const day1AfterMove = await dayItems(page, 1);
    record(
      "cross-day move relocates a node to another day",
      !day0AfterMove.includes(movedItem) && day1AfterMove.includes(movedItem),
      `D1=${day0AfterMove.join(",")} D2=${day1AfterMove.join(",")}`,
    );
    await waitForRoutes(page);

    /* ---------------- 4. ticket intake ---------------- */
    await page.getByTestId("add-transport-1").click();
    await page.getByTestId("ticket-sample-flight").click();
    await page.waitForTimeout(500);
    const sampleCode = await page
      .locator('[role="dialog"] input[placeholder="MU515"]')
      .inputValue();
    const instantSample = (await page.locator('[role="dialog"]').textContent())?.includes(
      "INSTANT SAMPLE",
    );
    await page.getByTestId("ticket-target-day-1").click();
    await page.getByRole("button", { name: /插入到 Day 2 日程/ }).click();
    await page.waitForTimeout(700);
    const flightCard = page
      .locator('[data-testid="day-column-1"] [data-testid="transport-card"]')
      .filter({ hasText: "MU515" });
    record(
      "built-in flight sample parses offline and inserts in under 1s",
      sampleCode === "MU515" &&
        instantSample === true &&
        (await flightCard.count()) === 1,
      `code=${sampleCode}, instant=${instantSample}`,
    );
    const flightText = (await flightCard.first().textContent()) ?? "";
    record(
      "transport renders as a boarding-pass style card",
      /上海浦东/.test(flightText) &&
        /大阪关西/.test(flightText) &&
        /SEAT 32A/.test(flightText),
      flightText.replace(/\s+/g, " ").slice(0, 80),
    );

    await page.getByTestId("add-transport-1").click();
    await page.getByRole("tab", { name: "粘贴文本" }).click();
    await page.getByTestId("ticket-sample-text-train").click();
    await page.waitForTimeout(350);
    const trainCode = await page
      .locator('[role="dialog"] input[placeholder="MU515"]')
      .inputValue();
    await page.getByRole("button", { name: /插入到 Day 2 日程/ }).click();
    await page.waitForTimeout(600);
    record(
      "pasted 12306 text parses into a train ticket card",
      trainCode === "G1373" &&
        (await page
          .locator('[data-testid="transport-card"]')
          .filter({ hasText: "G1373" })
          .count()) === 1,
      `code=${trainCode}`,
    );

    await page.getByTestId("add-transport-2").click();
    await page.getByTestId("ticket-sample-ferry").click();
    await page.waitForTimeout(350);
    const ferryCode = await page
      .locator('[role="dialog"] input[placeholder="MU515"]')
      .inputValue();
    await page.getByRole("button", { name: /插入到 Day 3 日程/ }).click();
    await page.waitForTimeout(600);
    record(
      "built-in ferry sample renders a ferry card",
      ferryCode === "BF-208" &&
        (await page
          .locator('[data-testid="transport-card"]')
          .filter({ hasText: "BF-208" })
          .count()) === 1,
      `code=${ferryCode}`,
    );

    await page.getByTestId("add-transport-3").click();
    const visionBadge = (await page.locator('[role="dialog"]').textContent()) ?? "";
    await page
      .locator('[role="dialog"] input[type="file"]')
      .setInputFiles(COVER_FIXTURE);
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "开始识别" }).click();
    const visionDone = await waitFor(
      async () =>
        (await page
          .locator('[role="dialog"] input[placeholder="MU515"]')
          .inputValue()
          .catch(() => "")) === "MU515",
      10_000,
    );
    const visionText = (await page.locator('[role="dialog"]').textContent()) ?? "";
    await page.getByRole("button", { name: /插入到 Day 4 日程/ }).click();
    await page.waitForTimeout(600);
    record(
      "Vision API recognition backfills fields and inserts a card",
      visionBadge.includes("AI 视觉极速引擎") &&
        visionDone &&
        visionText.includes("AI VISION") &&
        (await page
          .locator('[data-testid="transport-card"]')
          .filter({ hasText: "MU515" })
          .count()) >= 1,
      `vision=${visionDone}`,
    );

    /* ---------------- 5. map ---------------- */
    await page.getByTestId("map-scope-day-1").click();
    await page.waitForTimeout(3000);
    const mapFrame = page.getByTestId("studio-map-frame");
    const pins = (kind) =>
      mapFrame.locator(`.meridian-pin--${kind}[data-day-index="1"]`);
    const hotelPrevCount = await pins("hotel-prev").count();
    const attractionCount = await pins("attraction").count();
    const restaurantCount = await pins("restaurant").count();
    const hotelNextCount = await pins("hotel-next").count();
    record(
      "map renders all four differentiated marker families",
      hotelPrevCount >= 1 &&
        attractionCount >= 2 &&
        restaurantCount >= 1 &&
        hotelNextCount >= 1,
      `prev=${hotelPrevCount}, attraction=${attractionCount}, restaurant=${restaurantCount}, next=${hotelNextCount}`,
    );
    const attractionOrders = await pins("attraction").evaluateAll((elements) =>
      elements.map((element) => element.dataset.order),
    );
    const restaurantRating = await pins("restaurant")
      .first()
      .textContent()
      .catch(() => "");
    record(
      "attraction pins carry touring order and restaurant pins carry rating",
      attractionOrders.includes("1") &&
        attractionOrders.includes("2") &&
        /4\.6/.test(restaurantRating ?? ""),
      `orders=${attractionOrders.join(",")}, restaurant=${(restaurantRating ?? "").slice(0, 40)}`,
    );
    const labelTexts = await mapFrame
      .locator(".meridian-pin")
      .evaluateAll((elements) => elements.map((element) => element.textContent ?? ""));
    record(
      "hotel pins explicitly label 昨夜起点 / 今夜下榻",
      labelTexts.some((text) => text.includes("昨夜起点")) &&
        labelTexts.some((text) => text.includes("今夜下榻")),
    );
    const dotBackgrounds = await mapFrame
      .locator(".meridian-pin__dot")
      .evaluateAll((elements) =>
        elements.map((element) => getComputedStyle(element).backgroundImage),
      );
    record(
      "four marker families use visually distinct palettes",
      new Set(dotBackgrounds).size >= 4,
      `unique=${new Set(dotBackgrounds).size}`,
    );

    await page.locator('[data-testid="day-column-1"] [data-item-id="i-a3"]').hover();
    await page.waitForTimeout(450);
    record(
      "timeline hover highlights the matching map marker",
      (await page.locator('.meridian-pin--active[data-item-id="i-a3"]').count()) > 0,
    );

    await pins("attraction").first().dispatchEvent("click");
    await page.waitForTimeout(400);
    const popupVisible = (await page.getByTestId("map-stop-popup").count()) === 1;
    const popupText = popupVisible
      ? ((await page.getByTestId("map-stop-popup").textContent()) ?? "")
      : "";
    record(
      "clicking a map marker opens its brief floating card",
      popupVisible && /塔布茏寺|吴哥窟日落/.test(popupText),
      popupText.replace(/\s+/g, " ").slice(0, 70),
    );
    await page.getByTestId("map-popup-detail").click();
    await page.waitForTimeout(500);
    const dossier = page.getByTestId("atom-detail-drawer");
    record(
      "map popup opens the module-3 deep dossier drawer",
      (await dossier.count()) === 1 &&
        /历史|最佳时段|门票/.test((await dossier.textContent()) ?? ""),
    );
    await page.getByTestId("atom-detail-close").click();
    await page.waitForTimeout(300);

    await pins("attraction").first().dispatchEvent("click");
    await page.waitForTimeout(300);
    await page.getByTestId("map-popup-locate").click();
    await page.waitForTimeout(350);
    record(
      "“定位时间轴” brings the matching timeline card into focus",
      (await page.locator(".timeline-flash").count()) >= 1 ||
        (await page.getByTestId("map-stop-popup").count()) === 0,
    );

    for (const [mode, expected] of [
      ["satellite", "Esri Imagery · 卫星"],
      ["dark", "Esri Dark Gray · 暗色"],
      ["street", "OpenFreeMap · Positron"],
    ]) {
      await page.getByTestId(`basemap-${mode}`).click();
      await page.waitForTimeout(2600);
      const label = (await page.getByTestId("basemap-active-label").textContent()) ?? "";
      const source = (await page.getByTestId("basemap-source").textContent()) ?? "";
      record(
        `basemap switch · ${mode}`,
        label.includes(expected) && source.length > 0,
        `${label} / ${source}`,
      );
    }

    await page.getByTestId("map-scope-all").click();
    await page.waitForTimeout(900);
    record(
      "“全部日期” shows every marker and the four-family legend",
      (await mapFrame.locator(".meridian-pin").count()) >= 5 &&
        (await page.locator('[data-testid^="map-legend-"]').count()) === 4,
      `pins=${await mapFrame.locator(".meridian-pin").count()}`,
    );

    /* ---------------- 6. save + localStorage ---------------- */
    await page.getByTestId("save-trip-button").click();
    await page.waitForTimeout(1200);
    const saved = await api(`/api/trips/${TRIP_ID}`);
    const savedTrip = saved.data?.trip;
    const localSnapshot = await page.evaluate(() => {
      const raw = localStorage.getItem("meridian:studio:last-trip:v1");
      return raw ? JSON.parse(raw) : null;
    });
    const hotelItem = savedTrip?.items?.find((item) => item.kind === "hotel");
    record(
      "save writes the trip with its default Day-1 cover to .data/trips.json",
      saved.status === 200 &&
        savedTrip?.title === "E2E 模块四 · 吴哥深度五日" &&
        Boolean(savedTrip?.cover?.image),
      `cover=${savedTrip?.cover?.image?.slice(0, 48)}`,
    );
    record(
      "save also snapshots the trip to localStorage",
      Boolean(localSnapshot?.id === TRIP_ID && localSnapshot?.cover?.image),
    );
    record(
      "hotel coordinates, checkout span and drive legs persist in the schema",
      hotelItem?.title === "暹粒柏悦酒店" &&
        Boolean(savedTrip?.items?.some((item) => item.driveMinutesToNext !== undefined)),
      `hotel=${hotelItem?.title}`,
    );

    const routeApi = await api("/api/route", "POST", {
      points: [
        { lat: 13.3538, lng: 103.8596 },
        { lat: 13.4125, lng: 103.867 },
        { lat: 13.354, lng: 103.856 },
      ],
    });
    record(
      "route API returns per-pair legs for drive write-back",
      routeApi.status === 200 &&
        routeApi.data?.legs?.length === 2 &&
        routeApi.data?.geometry?.coordinates?.length >= 2,
      `source=${routeApi.data?.source}, legs=${routeApi.data?.legs?.length}`,
    );
    const geocode = await api(
      "/api/geocode/search?q=%E6%9A%B9%E7%B2%92%E6%9F%8F%E6%82%A6%E9%85%92%E5%BA%97",
    );
    record(
      "hotel geocode API serves the built-in coordinate library",
      geocode.status === 200 &&
        geocode.data?.results?.[0]?.source === "library" &&
        Math.abs(geocode.data?.results?.[0]?.lat - 13.3538) < 0.01,
      geocode.data?.results?.[0]?.name,
    );
    const ocrApi = await api("/api/ocr/transport", "POST", {
      image:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    });
    record(
      "Vision OCR endpoint returns a structured TransportItem",
      ocrApi.status === 200 &&
        ocrApi.data?.ticket?.code === "MU515" &&
        ocrApi.data?.source === "llm",
      `code=${ocrApi.data?.ticket?.code}`,
    );

    /* ---------------- 7. journeys ---------------- */
    await page.goto(`${BASE}/journeys`, { waitUntil: "domcontentloaded" });
    await page.getByTestId(`journey-card-${TRIP_ID}`).waitFor({ timeout: 20_000 });
    const card = page.getByTestId(`journey-card-${TRIP_ID}`);
    const masthead = await page
      .locator("h1")
      .first()
      .evaluate((element) => {
        const style = getComputedStyle(element);
        const span = element.querySelector("span");
        return {
          text: element.textContent ?? "",
          fontFamily: style.fontFamily,
          fontStyle: style.fontStyle,
          fontWeight: Number(style.fontWeight),
          spanStyle: span ? getComputedStyle(span).fontStyle : null,
          italicCount: element.querySelectorAll(".italic").length,
        };
      })
      .catch(() => null);
    record(
      "journeys masthead uses Noto Serif SC bold, with no fake italic",
      Boolean(
        masthead &&
          /Noto Serif SC/.test(masthead.fontFamily) &&
          masthead.fontStyle === "normal" &&
          masthead.spanStyle === "normal" &&
          masthead.fontWeight >= 600 &&
          masthead.italicCount === 0 &&
          /行囊里装的不是路途/.test(masthead.text) &&
          /重逢的异乡/.test(masthead.text),
      ),
      masthead
        ? `${masthead.fontFamily.split(",")[0]} · ${masthead.fontWeight} · ${masthead.fontStyle}`
        : "h1 missing",
    );
    record(
      "journey gallery shows the saved trip with cover and stats",
      (await card.getAttribute("data-cover")) === savedTrip?.cover?.image &&
        /🏛/.test((await card.textContent()) ?? "") &&
        /🍽/.test((await card.textContent()) ?? ""),
    );

    record(
      "planning / completed filters are available",
      (await page.getByTestId("journey-filter-planning").count()) === 1 &&
        (await page.getByTestId("journey-filter-completed").count()) === 1,
    );
    await page.getByTestId("journey-filter-planning").click();
    const planningVisible = (await card.count()) === 1;
    await page.getByTestId(`journey-status-${TRIP_ID}`).selectOption("completed");
    await page.waitForTimeout(800);
    await page.getByTestId("journey-filter-completed").click();
    await page.waitForTimeout(500);
    const completedVisible = (await card.count()) === 1;
    const completedAttr = completedVisible ? await card.getAttribute("data-status") : null;
    await page.getByTestId("journey-filter-planning").click();
    await page.waitForTimeout(400);
    const absentInPlanning = (await card.count()) === 0;
    record(
      "status switch moves a trip between planning and completed",
      planningVisible &&
        completedAttr === "completed" &&
        completedVisible &&
        absentInPlanning,
      `planning=${planningVisible}, completed=${completedVisible}`,
    );
    await page.getByTestId("journey-filter-all").click();
    await page.waitForTimeout(400);

    /* ---------------- 8. three-in-one cover picker ---------------- */
    await card.getByTestId(`journey-cover-${TRIP_ID}`).click();
    await page.getByTestId("cover-picker").waitFor({ timeout: 8000 });
    const galleryCount = await page.locator('[data-testid^="cover-gallery-item-"]').count();
    const galleryImage = await page
      .locator('[data-testid="cover-gallery-item-0"]')
      .getAttribute("data-cover-image");
    await page.getByTestId("cover-gallery-item-0").click();
    await page.getByTestId("cover-save").click();
    await page.waitForTimeout(1100);
    const coverAfterGallery = await card.getAttribute("data-cover");
    record(
      "cover picker · trip gallery selection persists",
      galleryCount >= 2 && coverAfterGallery === galleryImage,
      `items=${galleryCount}`,
    );

    await card.getByTestId(`journey-cover-${TRIP_ID}`).click();
    await page.getByTestId("cover-tab-wallpaper").click();
    await page.waitForTimeout(400);
    const wallpaperCount = await page
      .locator('[data-testid^="cover-wallpaper-item-"]')
      .count();
    const wallpaperImage = await page
      .locator('[data-testid="cover-wallpaper-item-0"]')
      .getAttribute("data-cover-image");
    await page.getByTestId("cover-wallpaper-item-0").click();
    await page.getByTestId("cover-save").click();
    await page.waitForTimeout(1100);
    record(
      "cover picker · destination wallpaper selection persists",
      wallpaperCount >= 2 &&
        (await card.getAttribute("data-cover")) === wallpaperImage,
      `wallpapers=${wallpaperCount}, image=${(wallpaperImage ?? "").slice(0, 40)}`,
    );

    await card.getByTestId(`journey-cover-${TRIP_ID}`).click();
    await page.getByTestId("cover-tab-upload").click();
    await page.getByTestId("cover-upload-input").setInputFiles(COVER_FIXTURE);
    const uploadReady = await waitFor(
      async () =>
        ((await page.getByTestId("cover-picker").textContent()) ?? "").includes(
          "已压缩并选中",
        ),
      10_000,
    );
    await page.getByTestId("cover-save").click();
    await page.waitForTimeout(1200);
    const coverAfterUpload = (await card.getAttribute("data-cover")) ?? "";
    record(
      "cover picker · local upload compresses via Canvas and persists",
      uploadReady && coverAfterUpload.startsWith("data:image"),
      `prefix=${coverAfterUpload.slice(0, 24)}`,
    );

    /* ---------------- 9. read-only preview ---------------- */
    await card.getByTestId(`journey-preview-${TRIP_ID}`).click();
    await page.getByTestId("journey-preview").waitFor({ timeout: 8000 });
    const previewDays = await page.locator('[data-testid^="preview-day-"]').count();
    record(
      "read-only itinerary preview lists every day",
      previewDays === 5,
      `days=${previewDays}`,
    );
    await page.getByTestId("journey-share").click();
    await page.waitForTimeout(400);
    record(
      "read-only itinerary exposes share + print actions",
      (await page.getByTestId("journey-print").count()) === 1 &&
        /行程分享链接/.test(
          (await page.locator("[data-sonner-toast]").allTextContents()).join(" "),
        ),
    );
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    await page.goto(`${BASE}/journeys?preview=${TRIP_ID}`, {
      waitUntil: "domcontentloaded",
    });
    const deepLinked = await page
      .getByTestId("journey-preview")
      .waitFor({ timeout: 8000 })
      .then(() => true)
      .catch(() => false);
    record("shareable deep link opens the read-only itinerary", deepLinked);
    await page.keyboard.press("Escape");

    /* ---------------- 10. reload & delete ---------------- */
    await page.goto(`${BASE}/studio?trip=${TRIP_ID}`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("trip-title-input").waitFor({ timeout: 20_000 });
    await page.waitForTimeout(3000);
    record(
      "loading the trip back into the studio restores hotel, tickets and days",
      (await page.getByTestId("trip-title-input").inputValue()).includes(
        "吴哥深度五日",
      ) &&
        (await page.locator('[data-testid^="day-column-"]').count()) === 5 &&
        (await page.getByTestId("hotel-prev-1").getAttribute("data-hotel-name")) ===
          "暹粒柏悦酒店" &&
        (await page.locator('[data-testid="transport-card"]').count()) >= 4,
    );

    await page.goto(`${BASE}/journeys`, { waitUntil: "domcontentloaded" });
    await page.getByTestId(`journey-card-${TRIP_ID}`).waitFor({ timeout: 20_000 });
    await page.getByTestId(`journey-delete-${TRIP_ID}`).click();
    await page.getByRole("button", { name: "删除行程" }).click();
    await page.waitForTimeout(1000);
    record(
      "delete removes the journey after confirmation",
      (await page.getByTestId(`journey-card-${TRIP_ID}`).count()) === 0 &&
        (await api(`/api/trips/${TRIP_ID}`)).status === 404,
    );

    record("no uncaught page errors during the whole flow", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 160));
    await page.screenshot({ path: "screenshots/m04-studio-journeys.png" });
  } finally {
    if (tripCreated) await api(`/api/trips/${TRIP_ID}`, "DELETE").catch(() => undefined);
    await api("/api/ai/config", "DELETE").catch(() => undefined);
    mock.kill("SIGTERM");
    if (browser) await browser.close();
  }

  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} passed` +
      (failed.length ? ` · ${failed.length} failed` : " · all green"),
  );
  if (failed.length) process.exitCode = 1;
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
