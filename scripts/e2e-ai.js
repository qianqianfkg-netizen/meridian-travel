const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");
const { createE2eSandbox, cleanupE2eSandbox } = require("./e2e-sandbox");

const SANDBOX = createE2eSandbox("ai");
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const MOCK_PORT = 4011;
const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}/v1`;

// Since a717e99 AI credentials only travel as per-request BYOK headers
// (`AI_RUNTIME_HEADERS` in lib/ai-runtime.ts). The browser stores them in
// `localStorage` and forwards them from a fetch wrapper, but the bare `call()`
// helper below is a plain Node fetch, so it has to send them explicitly.
// Keep in sync with the values typed into the engine dialog further down.
const BYOK_HEADERS = {
  "x-meridian-ai-base-url": MOCK_URL,
  "x-meridian-ai-key": "test-key-1234",
  "x-meridian-ai-model": "mock-fast",
  "x-meridian-ai-vision-model": "mock-vision",
};

const FALLBACK_MOCK_URL = "http://127.0.0.1:4999/v1";
const BYOK_FALLBACK_HEADERS = {
  ...BYOK_HEADERS,
  "x-meridian-ai-base-url": FALLBACK_MOCK_URL,
  "x-meridian-ai-vision-base-url": FALLBACK_MOCK_URL,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForMock() {
  for (let index = 0; index < 40; index += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${MOCK_PORT}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [] }),
      });
      if (response.ok) return true;
    } catch {
      /* not ready yet */
    }
    await sleep(150);
  }
  return false;
}

async function call(pathname, options = {}) {
  const response = await fetch(`${BASE}${pathname}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

async function main() {
  await call("/api/ai/config", { method: "DELETE" });
  const results = [];
  const record = (name, ok, detail = "") => {
    results.push({ name, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
  };

  // Demo-mode fallbacks: no LLM key must never hang or throw.
  {
    const status = await call("/api/ai/status");
    record("demo status", status.data?.configured === false);
    const briefing = await call("/api/briefing", {
      method: "POST",
      body: JSON.stringify({ query: "老挝" }),
    });
    record(
      "demo briefing fallback",
      briefing.status === 200 &&
        briefing.data?.source === "mock" &&
        briefing.data?.profile?.sections?.length === 4,
    );
    const attraction = await call("/api/atoms/attractions", {
      method: "POST",
      body: JSON.stringify({ destination: "利马", country: "秘鲁", count: 3 }),
    });
    record(
      "demo attraction fallback",
      attraction.status === 200 &&
        attraction.data?.source === "mock" &&
        attraction.data?.entities?.length === 3,
    );
    const restaurant = await call("/api/atoms/restaurants", {
      method: "POST",
      body: JSON.stringify({ destination: "利马", country: "秘鲁", count: 3 }),
    });
    record(
      "demo restaurant fallback",
      restaurant.status === 200 &&
        restaurant.data?.source === "mock" &&
        Array.isArray(restaurant.data?.entities?.[0]?.positiveTags),
    );
    const single = await call("/api/atoms/complete-single", {
      method: "POST",
      body: JSON.stringify({ kind: "restaurant", name: "Maido", city: "利马" }),
    });
    record(
      "demo single fallback",
      single.status === 200 &&
        single.data?.source === "mock" &&
        Boolean(single.data?.entity?.name),
    );
  }

  const mock = spawn(process.execPath, [path.join(__dirname, "mock-llm.js")], {
    env: { ...process.env, MOCK_LLM_PORT: String(MOCK_PORT) },
    stdio: "ignore",
  });

  let browser;
  try {
    if (!(await waitForMock())) {
      throw new Error("mock LLM server did not start");
    }
    record("mock LLM ready", true);

    browser = await chromium.launch({
      executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      headless: true,
      args: ["--no-sandbox"],
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
    });

    // Configure the engine entirely through the UI.
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${BASE}/briefing`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1200);
    record(
      "nav starts in demo mode",
      (await page.getByTestId("ai-engine-status").textContent())?.includes("演示") ??
        false,
    );
    await page.getByTestId("ai-engine-status").click();
    await page.waitForTimeout(300);
    await page.getByLabel("LLM Base URL").fill(MOCK_URL);
    await page.getByLabel("LLM API Key").fill("test-key-1234");
    await page.getByLabel("LLM Model").fill("mock-fast");
    await page.getByLabel("LLM Vision Model").fill("mock-vision");
    await page.getByRole("button", { name: /保存并测试/ }).click();
    await page.waitForTimeout(1500);
    record(
      "config test success",
      (await page.locator('[role="dialog"]').textContent())?.includes("mock engine connected") ??
        false,
    );
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    record(
      "nav switches to live AI",
      (await page.getByTestId("ai-engine-status").textContent())?.includes("AI 实时") ??
        false,
    );

    // Live briefing through the real API and UI (Module 2 contract).
    await page.getByTestId("briefing-add-input").fill("秘鲁");
    await page.getByTestId("briefing-add-button").click();
    await page.waitForTimeout(2200);
    // A warm `.data/briefings.json` from a previous run must not mask the live
    // path; force one refresh when the page reports a cache hit.
    const metaSaysLive = async () =>
      (
        (await page.getByTestId("briefing-generation-meta").textContent()) ?? ""
      ).includes("AI REAL-TIME");
    if (!(await metaSaysLive())) {
      // A forced refresh runs the full model + Commons + FX round trip, which
      // routinely exceeds a fixed 2.2s sleep on a cold cache; wait for the
      // badge instead of guessing.
      await page.getByLabel("强制刷新这篇风物志").click();
      await page
        .getByTestId("briefing-generation-meta")
        .filter({ hasText: "AI REAL-TIME" })
        .waitFor({ timeout: 60000 })
        .catch(() => {});
    }
    record(
      "live briefing UI",
      (await page.getByTestId("briefing-hero-title").textContent())?.includes(
        "秘鲁",
      ) &&
        (await page
          .getByTestId("briefing-generation-meta")
          .textContent())?.includes("AI REAL-TIME") === true,
    );

    // The 11th country: a fresh dossier must combine the model JSON with a
    // real Commons photo and today's live FX, not hallucinated values.
    const enriched = await call("/api/briefing", {
      method: "POST",
      headers: BYOK_HEADERS,
      body: JSON.stringify({ countryName: "阿根廷", forceRefresh: true }),
    });
    const enrichedBriefing = enriched.data?.briefing;
    record(
      "new-country dossier enriches religion / geography / highlights / FX / timezone",
      enriched.status === 200 &&
        enriched.data?.source === "ai" &&
        enrichedBriefing?.countryCode === "AR" &&
        enrichedBriefing?.nameEn === "Argentina" &&
        enrichedBriefing?.timezone ===
          "America/Argentina/Buenos_Aires" &&
        enrichedBriefing?.heroStats?.length === 4 &&
        Boolean(enrichedBriefing?.religion?.length > 4) &&
        Boolean(enrichedBriefing?.geography?.neighbors?.north) &&
        Boolean(enrichedBriefing?.geography?.highestPoint?.name) &&
        (enrichedBriefing?.geography?.coreRivers?.length ?? 0) >= 2 &&
        (enrichedBriefing?.geography?.climateZones?.length ?? 0) >= 1 &&
        Number(enrichedBriefing?.geography?.areaKm2) > 0 &&
        (enrichedBriefing?.iconicHighlights?.length ?? 0) >= 4 &&
        Boolean(
          enrichedBriefing?.deepDive?.geographyAndEndowment?.length > 100,
        ) &&
        /wikimedia\.org/.test(enrichedBriefing?.image ?? "") &&
        enrichedBriefing?.imageCredit === "Wikimedia Commons" &&
        Number(enrichedBriefing?.exchangeRateToCNY) > 0 &&
        Number(enrichedBriefing?.exchangeRateToCNY) < 0.01 &&
        String(enriched.data?.notice ?? "").includes("open.er-api.com"),
      `image=${String(enrichedBriefing?.image ?? "").slice(0, 48)} rate=${enrichedBriefing?.exchangeRateToCNY}`,
    );

    // Live atoms through the new Module 3 atom library.
    const studio = await context.newPage();
    await studio.goto(`${BASE}/studio`, { waitUntil: "domcontentloaded" });
    await studio.waitForTimeout(1200);
    record(
      "atom library detects live engine",
      (await studio.getByTestId("atom-engine-pill").textContent())?.includes(
        "AI 实时",
      ) ?? false,
    );
    // The current seed trip is Japan; Lima is intentionally out of scope, so
    // switch to the full cache before exercising the live atom path.
    await studio.getByTestId("atom-scope-all").click();
    await studio.waitForTimeout(300);
    await studio.getByTestId("atom-destination-input").fill("利马");
    // Force refresh so a warm `.data/atoms.json` cannot mask the live path.
    await studio.getByTestId("atom-refresh-button").click();
    await studio.waitForTimeout(2600);
    record(
      "live attraction UI",
      (await studio.getByText("巴兰科艺术街区").count()) > 0 &&
        (await studio.getByTestId("atom-notice").textContent())?.includes(
          "AI 实时",
        ) === true,
    );
    await studio.getByTestId("atom-tab-restaurant").click();
    await studio.waitForTimeout(500);
    record(
      "live restaurant UI",
      (await studio.getByText("Isolina").count()) > 0 &&
        (await studio.getByTestId("atom-sentiment-positive").count()) > 0,
    );
    await studio.getByTestId("atom-manual-open").click();
    await studio.waitForTimeout(300);
    await studio.getByTestId("atom-manual-type-restaurant").click();
    await studio.getByTestId("atom-manual-name").fill("Maido");
    await studio.getByTestId("atom-manual-destination").fill("利马");
    await studio.getByTestId("atom-manual-complete").click();
    await studio.waitForTimeout(1400);
    record(
      "live single atom UI",
      (await studio.getByTestId("atom-manual-name-final").inputValue()) ===
        "Maido",
    );
    await studio.keyboard.press("Escape");
    await studio.waitForTimeout(300);

    // Basemap switcher: vector streets ↔ satellite ↔ back.
    await studio.getByTitle("底图：卫星").click();
    await studio.waitForTimeout(1800);
    record(
      "basemap switches to satellite",
      (await studio.getByText(/Esri Imagery · 卫星/).count()) > 0,
    );
    await studio.getByTitle("底图：街道").click();
    await studio.waitForTimeout(2400);
    record(
      "basemap switches back to OpenFreeMap",
      (await studio.getByText(/OpenFreeMap · Positron/).count()) > 0,
    );

    // Vision-first OCR.
    await studio.getByRole("button", { name: /票据 OCR/ }).click();
    await studio.waitForTimeout(300);
    record(
      "OCR badges AI vision",
      (await studio.getByText(/AI 视觉极速引擎/).count()) > 0,
    );
    await studio
      .locator('[role="dialog"] input[type="file"]')
      .setInputFiles(path.join(__dirname, "fixtures", "boarding-pass.png"));
    await studio.getByRole("button", { name: "开始识别" }).click();
    await studio.waitForTimeout(2800);
    record(
      "vision OCR returns structured fields",
      (await studio.locator('[role="dialog"] input[placeholder="MU515"]').inputValue()) ===
        "MU515" &&
        (await studio.locator('[role="dialog"]').textContent())?.includes("AI VISION") ===
          true,
    );
    record("no page errors in AI flow", errors.length === 0, errors.slice(0, 3).join(" | "));
    await studio.close();

    // Fallback path: configured engine offline must switch to Tesseract.
    // Repoint the browser BYOK config at a dead port — the engine only lives in
    // `localStorage` now, so the server-side config route cannot express this.
    const fallbackPage = await context.newPage();
    await fallbackPage.addInitScript((headers) => {
      window.localStorage.setItem(
        "meridian.ai-runtime.v1",
        JSON.stringify({
          baseUrl: headers["x-meridian-ai-base-url"],
          apiKey: headers["x-meridian-ai-key"],
          model: headers["x-meridian-ai-model"],
          visionBaseUrl: headers["x-meridian-ai-vision-base-url"],
          visionModel: headers["x-meridian-ai-vision-model"],
        }),
      );
    }, BYOK_FALLBACK_HEADERS);
    await fallbackPage.goto(`${BASE}/studio`, { waitUntil: "domcontentloaded" });
    await fallbackPage.waitForTimeout(1200);
    await fallbackPage.getByRole("button", { name: /票据 OCR/ }).click();
    await fallbackPage
      .locator('[role="dialog"] input[type="file"]')
      .setInputFiles(path.join(__dirname, "fixtures", "boarding-pass.png"));
    await fallbackPage.getByRole("button", { name: "开始识别" }).click();
    await fallbackPage
      .getByText(/AI 视觉服务暂不可用/)
      .waitFor({ timeout: 12000 })
      .catch(() => {});
    await fallbackPage.waitForTimeout(800);
    record(
      "OCR falls back to local engine",
      (await fallbackPage.getByText(/AI 视觉服务暂不可用/).count()) > 0 &&
        (await fallbackPage.getByText(/tesseract wasm/).count()) > 0,
    );
    await fallbackPage.close();
  } finally {
    if (browser) await browser.close();
    mock.kill("SIGTERM");
    await call("/api/ai/config", { method: "DELETE" });
    // Remove the test-generated dossier so a real LLM cache is never
    // mistaken for mock output.
    try {
      const cachePath = path.join(SANDBOX.dataDir, "briefings.json");
      const cache = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      delete cache.entries?.["阿根廷"];
      fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2));
    } catch {
      /* no cache file */
    }
  }

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exitCode = 1;
  cleanupE2eSandbox(SANDBOX.dir);
}

main().catch((error) => {
  console.error(error);
  cleanupE2eSandbox(SANDBOX.dir);
  process.exit(1);
});
