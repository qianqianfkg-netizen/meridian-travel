/**
 * Module 2 acceptance — Country briefing (`/briefing`).
 *
 * Covers:
 *   - multi-country pill switching / removal / adding
 *   - live dual clocks (per-second ticking + timezone diff + day/night)
 *   - bidirectional FX conversion + quick reference table
 *   - chapter collapse / expand and Web Speech toggle
 *   - single-country / multi-country trip builder dialog
 *   - background Dossiers completion after a multi-country handoff
 *   - briefing → studio handoff (draft title, destination, one-shot handoff)
 *   - localStorage persistence across reload
 *   - /globe remains independent from the trip store / trip API
 *
 * Usage:
 *   pnpm build && pnpm start      # or pnpm dev
 *   node scripts/e2e-briefing.js
 */

const { chromium } = require("playwright-core");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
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
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  /* ---------------- briefing baseline ---------------- */
  await page.goto(`${BASE}/briefing`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);

  record(
    "briefing loads",
    (await page.locator("h1").first().textContent())?.includes("子午线") ?? false,
  );
  const pillCount = await page
    .locator(
      '[data-testid^="briefing-pill-"]:not([data-testid^="briefing-pill-remove"])',
    )
    .count();
  record("archive pills render", pillCount >= 10, `pills=${pillCount}`);
  record(
    "default country is Japan",
    (await page.getByTestId("briefing-hero-title").textContent()) === "日本",
  );
  record(
    "offline mode is labelled",
    (await page.getByTestId("briefing-mode").textContent())?.includes("离线") ??
      false,
  );

  /* ---------------- editorial typography & hero photo ---------------- */
  await page.evaluate(() => document.fonts.ready);
  record(
    "display serif font loaded (Noto Serif SC)",
    await page.evaluate(() =>
      document.fonts.check('700 40px "Noto Serif SC"'),
    ),
  );
  const masthead = await page.locator("h1").first().evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      family: style.fontFamily,
      weight: style.fontWeight,
      style: style.fontStyle,
    };
  });
  record(
    "masthead uses unified display serif (no fake italic)",
    masthead.family.includes("Noto Serif SC") &&
      masthead.weight === "700" &&
      masthead.style === "normal",
    `${masthead.family.split(",")[0]} · ${masthead.weight} · ${masthead.style}`,
  );
  const highlight = await page.locator("h1 span").first().evaluate((element) => {
    const style = getComputedStyle(element);
    return { color: style.color, background: style.backgroundColor };
  });
  record(
    "子午线 highlighted with warm amber wash",
    highlight.background !== "rgba(0, 0, 0, 0)" &&
      highlight.background.includes("245, 158, 11"),
    `${highlight.color} / ${highlight.background}`,
  );
  record(
    "heroStats renders exactly four macro cards",
    (await page.getByTestId("hero-stat").count()) === 4,
  );
  await page
    .waitForFunction(
      () => {
        const image = document.querySelector('[data-testid="hero-image"]');
        return (
          image instanceof HTMLImageElement &&
          image.complete &&
          image.naturalWidth > 0
        );
      },
      null,
      { timeout: 10_000 },
    )
    .catch(() => undefined);
  const heroPhoto = await page.getByTestId("hero-image").evaluate((element) => ({
    src: element.getAttribute("src") ?? "",
    width: element.naturalWidth,
  }));
  record(
    "built-in hero loads real Wikimedia photography",
    heroPhoto.width > 0 && /wikimedia\.org/.test(heroPhoto.src),
    heroPhoto.src.slice(0, 72),
  );
  record(
    "hero photo credit is visible",
    (await page.getByTestId("hero-credit").textContent())?.includes(
      "Wikimedia Commons",
    ) ?? false,
  );
  record(
    "religion card shows real composition",
    ((await page.getByTestId("hero-religion").textContent()) ?? "").includes(
      "神道教",
    ),
  );
  record(
    "hero renders five macro cards",
    (await page.getByTestId("hero-stat").count()) === 4 &&
      (await page.getByTestId("hero-religion").count()) === 1,
  );
  await page.getByTestId("briefing-pill-KE").click();
  await page.waitForTimeout(450);
  const kenyaReligion = await page.getByTestId("hero-religion").textContent();
  record(
    "religion omits groups below one third",
    (kenyaReligion ?? "").includes("48%") &&
      !(kenyaReligion ?? "").includes("23%") &&
      !(kenyaReligion ?? "").includes("11%"),
    kenyaReligion ?? "",
  );
  await page.getByTestId("briefing-pill-JP").click();
  await page.waitForTimeout(450);

  /* ---------------- iconic highlights ---------------- */
  const highlightCount = await page
    .locator('[data-testid^="iconic-highlight-"]')
    .count();
  record("iconic highlights gallery", highlightCount >= 4, `${highlightCount} cards`);
  await page.getByTestId("iconic-highlights").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await page
    .waitForFunction(
      () => {
        const image = document.querySelector(
          '[data-testid="iconic-highlight-0"] img',
        );
        return (
          image instanceof HTMLImageElement &&
          image.complete &&
          image.naturalWidth > 0
        );
      },
      null,
      { timeout: 10_000 },
    )
    .catch(() => undefined);
  record(
    "iconic highlight photo loads",
    await page
      .locator('[data-testid="iconic-highlight-0"] img')
      .first()
      .evaluate((element) => element.naturalWidth > 0),
  );

  /* ---------------- four-chapter reader + geography map ---------------- */
  record(
    "deep dive has four chapters",
    (await page.locator('[data-testid^="chapter-toggle-"]').count()) === 4,
  );
  record(
    "geography chapter is first",
    ((await page.getByTestId("chapter-toggle-0").textContent()) ?? "").includes(
      "山川与疆域",
    ),
  );
  record(
    "geography map card renders",
    (await page.getByTestId("geography-map-card").count()) === 1,
  );
  await page.getByTestId("geography-map-card").scrollIntoViewIfNeeded();
  await page
    .waitForSelector('[data-testid="geography-maplibre"] canvas', {
      timeout: 10_000,
    })
    .catch(() => undefined);
  await page.waitForTimeout(1_200);
  const mapCanvas = await page
    .getByTestId("geography-maplibre")
    .locator("canvas")
    .evaluate((element) => ({
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
    }));
  record(
    "MapLibre canvas is mounted at terrain-card size",
    mapCanvas.width > 200 && mapCanvas.height >= 220,
    `${Math.round(mapCanvas.width)}×${Math.round(mapCanvas.height)}`,
  );
  const mapMeta = await page
    .getByTestId("geography-map-card")
    .evaluate((element) => ({
      basemap: element.getAttribute("data-basemap"),
      center: element.getAttribute("data-center"),
      zoom: element.getAttribute("data-zoom"),
      interactive: element.getAttribute("data-interactive"),
    }));
  record(
    "map is centered on Japan bounds with a country-scale zoom",
    mapMeta.center?.startsWith("34.80,134.00") &&
      Number(mapMeta.zoom) >= 3 &&
      Number(mapMeta.zoom) <= 6,
    `${mapMeta.center} @ z${mapMeta.zoom}`,
  );
  record(
    "MapLibre uses the keyless Esri shaded-relief basemap",
    mapMeta.basemap === "esri-shaded-relief",
    mapMeta.basemap ?? "missing",
  );
  const mapFilter = await page
    .getByTestId("geography-maplibre")
    .evaluate((element) => getComputedStyle(element).filter);
  record(
    "terrain map carries the warm sepia magazine filter",
    mapFilter.includes("sepia(0.4)") &&
      mapFilter.includes("brightness(0.9)") &&
      mapFilter.includes("saturate(0.55)"),
    mapFilter,
  );
  record(
    "map is interaction-locked by default",
    mapMeta.interactive === "false",
    mapMeta.interactive ?? "missing",
  );

  const scrollBeforeWheel = await page.evaluate(() => window.scrollY);
  const mapBox = await page.getByTestId("geography-maplibre").boundingBox();
  if (mapBox) {
    await page.mouse.move(
      mapBox.x + mapBox.width / 2,
      mapBox.y + mapBox.height / 2,
    );
    await page.mouse.wheel(0, 420);
  }
  await page.waitForTimeout(450);
  const scrollAfterWheel = await page.evaluate(() => window.scrollY);
  record(
    "locked map lets the page wheel-scroll past it",
    scrollAfterWheel !== scrollBeforeWheel,
    `${scrollBeforeWheel} → ${scrollAfterWheel}`,
  );

  await page.getByTestId("geography-explore-toggle").click();
  await page.waitForTimeout(300);
  const exploreOn = await page
    .getByTestId("geography-map-card")
    .getAttribute("data-interactive");
  await page.getByTestId("geography-explore-toggle").click();
  await page.waitForTimeout(250);
  const exploreOff = await page
    .getByTestId("geography-map-card")
    .getAttribute("data-interactive");
  record(
    "自由探索 toggles drag / zoom on and locks it again",
    exploreOn === "true" && exploreOff === "false",
    `${exploreOn} → ${exploreOff}`,
  );
  const cardText = (await page.getByTestId("geography-map-card").textContent()) ?? "";
  record(
    "Chinese four-neighbour labels sit on all four edges",
    ["北：", "南：", "东：", "西："].every((label) =>
      cardText.includes(label),
    ),
    cardText.replace(/\s+/g, " ").slice(0, 84),
  );
  record(
    "capital and terrain feature pins are annotated in Chinese",
    (await page.getByTestId("geography-capital-pin").count()) === 1 &&
      (await page.getByTestId("geography-feature-pin").count()) >= 2,
    `capital=${await page.getByTestId("geography-capital-pin").count()} features=${await page.getByTestId("geography-feature-pin").count()}`,
  );
  const geographyLayout = await page.evaluate(() => {
    const prose = document.querySelector('[data-testid="geography-prose"]');
    const card = document.querySelector('[data-testid="geography-map-card"]');
    if (!prose || !card) return null;
    const proseBox = prose.getBoundingClientRect();
    const cardBox = card.getBoundingClientRect();
    return {
      proseWidth: proseBox.width,
      proseRight: proseBox.right,
      cardLeft: cardBox.left,
      cardWidth: cardBox.width,
      cardHeight: cardBox.height,
    };
  });
  record(
    "geography chapter uses 7/5 left-text right-map layout",
    Boolean(
      geographyLayout &&
        geographyLayout.cardLeft >= geographyLayout.proseRight &&
        geographyLayout.cardWidth <= 360 &&
        geographyLayout.cardHeight <= 360,
    ),
    geographyLayout
      ? `prose ${Math.round(geographyLayout.proseWidth)} / card ${Math.round(geographyLayout.cardWidth)}×${Math.round(geographyLayout.cardHeight)}`
      : "missing",
  );
  const readingOrder = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        '[data-testid="iconic-highlights"], [data-testid="geography-map-card"], [data-testid="clock-destination"]',
      ),
    ).map((element) => element.getAttribute("data-testid")),
  );
  record(
    "five-layer reading order (toolbox → deep dive → highlights)",
    readingOrder[0] === "clock-destination" &&
      readingOrder[1] === "geography-map-card" &&
      readingOrder[2] === "iconic-highlights",
    readingOrder.join(" → "),
  );

  /* ---------------- dual clock ---------------- */
  const firstClock = await page.getByTestId("clock-destination").textContent();
  const firstLocal = await page.getByTestId("clock-local").textContent();
  async function waitForClockChange(locator, previous, timeout = 3_000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      await page.waitForTimeout(250);
      const value = await locator.textContent();
      if (value && value !== previous) return value;
    }
    return previous;
  }
  const secondClock = await waitForClockChange(
    page.getByTestId("clock-destination"),
    firstClock,
  );
  const secondLocal = await waitForClockChange(
    page.getByTestId("clock-local"),
    firstLocal,
  );
  record(
    "destination clock ticks every second",
    Boolean(firstClock && secondClock && firstClock !== secondClock),
    `${firstClock} → ${secondClock}`,
  );
  record(
    "Beijing clock ticks every second",
    Boolean(firstLocal && secondLocal && firstLocal !== secondLocal),
    `${firstLocal} → ${secondLocal}`,
  );
  const diff = await page.getByTestId("clock-diff").textContent();
  record(
    "timezone difference label",
    /比北京时间(快|慢)|同步/.test(diff ?? ""),
    diff ?? "",
  );
  record(
    "day/night indicator",
    /☀️|🌙/.test((await page.getByTestId("clock-daynight").textContent()) ?? ""),
  );

  /* ---------------- switch country ---------------- */
  await page.getByTestId("briefing-pill-TR").click();
  await page.waitForTimeout(800);
  record(
    "switch to Türkiye",
    (await page.getByTestId("briefing-hero-title").textContent()) === "土耳其" &&
      page.url().includes("c=TR"),
    page.url(),
  );
  const trDiff = await page.getByTestId("clock-diff").textContent();
  record(
    "Türkiye offset vs Beijing",
    (trDiff ?? "").includes("慢 5 小时"),
    trDiff ?? "",
  );
  record(
    "Türkiye FX rate rendered",
    (await page.getByTestId("fx-rate-cny-local").textContent())?.includes("TRY") ??
      false,
  );

  /* ---------------- bidirectional FX ---------------- */
  await page.getByTestId("fx-cny").fill("1000");
  await page.waitForTimeout(150);
  const localRaw = await page.getByTestId("fx-local").inputValue();
  const localValue = Number(localRaw.replace(/,/g, ""));
  record(
    "CNY → local conversion",
    Number.isFinite(localValue) && localValue > 3_000 && localValue < 9_000,
    `1000 CNY = ${localRaw} TRY`,
  );

  await page.getByTestId("fx-local").fill("1000");
  await page.waitForTimeout(150);
  const cnyRaw = await page.getByTestId("fx-cny").inputValue();
  const cnyValue = Number(cnyRaw.replace(/,/g, ""));
  record(
    "local → CNY conversion (linked)",
    Number.isFinite(cnyValue) && cnyValue > 100 && cnyValue < 260,
    `1000 TRY = ${cnyRaw} CNY`,
  );
  const quick = await page.getByTestId("fx-quick-1000").textContent();
  record(
    "quick denomination table",
    Boolean(quick && quick.includes("¥") && !quick.includes("NaN")),
    quick?.replace(/\s+/g, " "),
  );
  record(
    "both FX directions displayed",
    Boolean(
      (await page.getByTestId("fx-rate-cny-local").textContent()) &&
        (await page.getByTestId("fx-rate-local-cny").textContent()),
    ),
  );

  /* ---------------- remove + add a country ---------------- */
  await page.getByTestId("briefing-pill-remove-PE").click();
  await page.waitForTimeout(500);
  record(
    "remove country requires keeping one",
    (await page.getByTestId("briefing-pill-PE").count()) === 0,
    "秘鲁 removed",
  );

  await page.getByTestId("briefing-add-input").fill("秘鲁");
  await page.getByTestId("briefing-add-button").click();
  await page.waitForTimeout(1_400);
  // A previous AI run may have left a warm cache entry for 秘鲁. In demo mode
  // one forced refresh restores the offline archive path this suite asserts.
  if (
    !((await page.getByTestId("briefing-generation-meta").textContent()) ?? "").includes(
      "离线",
    )
  ) {
    await page.getByLabel("强制刷新这篇风物志").click();
    await page.waitForTimeout(1_400);
  }
  record(
    "add country from search",
    (await page.getByTestId("briefing-pill-PE").count()) === 1 &&
      (await page.getByTestId("briefing-hero-title").textContent()) === "秘鲁",
    page.url(),
  );
  record(
    "generation progress cleaned up",
    (await page.getByTestId("briefing-progress").count()) === 0,
  );
  record(
    "offline archive notice shown",
    (await page.getByTestId("briefing-generation-meta").textContent())?.includes(
      "离线",
    ) ?? false,
  );

  const storedAfterAdd = await page.evaluate(() => {
    const raw = localStorage.getItem("terramind:trips:v1");
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  });
  record(
    "country persisted to useTripStore",
    Boolean(
      storedAfterAdd?.state?.briefings?.some(
        (briefing) => briefing.countryName === "秘鲁",
      ),
    ),
    "localStorage terramind:trips:v1",
  );

  /* ---------------- reader: collapse / expand ---------------- */
  await page.getByTestId("chapter-toggle-0").scrollIntoViewIfNeeded();
  await page.getByTestId("chapter-toggle-0").click();
  await page.waitForTimeout(250);
  record(
    "chapter collapses",
    (await page.getByTestId("chapter-body-0").count()) === 0,
  );
  await page.getByTestId("chapter-toggle-0").click();
  await page.waitForTimeout(250);
  record(
    "chapter expands",
    await page.getByTestId("chapter-body-0").isVisible(),
  );
  const readerGeometry = await page.evaluate(() => {
    const body = document.querySelector('[data-testid="chapter-body-0"]');
    const toggle = document.querySelector('[data-testid="chapter-toggle-0"]');
    const paragraph = body?.querySelector("p.text-justify");
    if (!body || !toggle || !paragraph) return null;
    return {
      bodyWidth: body.getBoundingClientRect().width,
      toggleWidth: toggle.getBoundingClientRect().width,
      textAlign: getComputedStyle(paragraph).textAlign,
    };
  });
  record(
    "reader body aligns with chapter header",
    Boolean(
      readerGeometry &&
        readerGeometry.bodyWidth >= readerGeometry.toggleWidth - 2,
    ),
    readerGeometry
      ? `${readerGeometry.bodyWidth} / ${readerGeometry.toggleWidth}`
      : "missing",
  );
  record(
    "reader paragraphs are justified",
    readerGeometry?.textAlign === "justify",
    readerGeometry?.textAlign ?? "missing",
  );
  const typeHierarchy = await page.evaluate(() => {
    const heading = (text) =>
      [...document.querySelectorAll("h2")].find((element) =>
        element.textContent?.includes(text),
      );
    const toolbox = heading("降落之前");
    const column = heading("在风景的背面");
    const chapter = [
      ...document.querySelectorAll('[data-testid="chapter-toggle-0"] span'),
    ].find((element) => element.textContent === "山川与疆域");
    const size = (element) =>
      element ? parseFloat(getComputedStyle(element).fontSize) : 0;
    return {
      toolbox: size(toolbox),
      column: size(column),
      chapter: size(chapter),
      toolboxFamily: toolbox ? getComputedStyle(toolbox).fontFamily : "",
      columnFamily: column ? getComputedStyle(column).fontFamily : "",
    };
  });
  record(
    "toolbox heading matches deep-dive type; chapter title is smaller",
    typeHierarchy.toolbox === typeHierarchy.column &&
      typeHierarchy.chapter < typeHierarchy.column &&
      typeHierarchy.toolboxFamily === typeHierarchy.columnFamily,
    `toolbox ${typeHierarchy.toolbox} / column ${typeHierarchy.column} / chapter ${typeHierarchy.chapter}`,
  );
  const upgradedCopy = [
    "FIELD TOOLBOX · 地面锚点",
    "降落之前，先校准当地的晨昏与日常。",
    "FIRST GLIMPSE · 初见山河",
    "山河的惊鸿一瞥，与文明的石刻轮廓。",
    "DEEP DIVE · 山河与昨日",
    "在风景的背面，阅读一片土地的来路。",
  ];
  const copyHits = await Promise.all(
    upgradedCopy.map((text) => page.getByText(text, { exact: false }).count()),
  );
  record(
    "three section eyebrows and headlines use upgraded copy",
    copyHits.every((count) => count >= 1),
    `${copyHits.filter((count) => count >= 1).length}/${upgradedCopy.length}`,
  );

  /* ---------------- reader: Web Speech ---------------- */
  await page.getByTestId("speech-toggle").scrollIntoViewIfNeeded();
  await page.getByTestId("speech-toggle").click();
  await page.waitForTimeout(450);
  const speechStatus = await page.getByTestId("speech-status").textContent();
  record(
    "speech toggle starts / hands off to browser",
    ["朗读中", "已暂停", "待朗读"].includes(speechStatus ?? ""),
    speechStatus ?? "",
  );
  if (speechStatus === "朗读中") {
    await page.getByTestId("speech-toggle").click();
    await page.waitForTimeout(250);
    record(
      "speech pause works",
      (await page.getByTestId("speech-status").textContent()) === "已暂停",
    );
    const stop = page.getByRole("button", { name: "停止朗读" });
    if (await stop.count()) {
      await stop.click();
      await page.waitForTimeout(200);
    }
  }
  record(
    "speech button remains accessible",
    await page.getByTestId("speech-toggle").isVisible(),
  );

  /* ---------------- reload persistence ---------------- */
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  record(
    "added country survives reload",
    (await page.getByTestId("briefing-pill-PE").count()) === 1 &&
      (await page.getByTestId("briefing-hero-title").textContent()) === "秘鲁",
    page.url(),
  );

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  await page.screenshot({ path: "screenshots/m02-briefing.png", fullPage: true });
  await page.screenshot({ path: "screenshots/m02-briefing-fold.png" });

  /* ---------------- briefing → studio: single-country dialog ---------------- */
  await page.getByTestId("new-trip-button").click();
  await page.waitForTimeout(300);
  record(
    "trip builder dialog opens from header",
    await page.getByTestId("trip-builder-dialog").isVisible(),
  );
  record(
    "single mode is the default",
    (await page.getByTestId("trip-mode-single").getAttribute("aria-pressed")) ===
      "true",
  );
  await page.getByTestId("trip-create-confirm").click();
  await page.waitForURL(/\/studio/, { timeout: 8_000 });
  await page.waitForTimeout(1_200);
  const tripTitle = await page.getByLabel("行程标题").inputValue();
  record(
    "handoff opens studio draft",
    tripTitle.includes("秘鲁") && page.url().includes("/studio"),
    `${page.url()} · ${tripTitle}`,
  );
  record(
    "handoff is one-shot (cleared after use)",
    await page.evaluate(() => {
      const raw = localStorage.getItem("terramind:trips:v1");
      if (!raw) return false;
      try {
        return JSON.parse(raw).state.handoff === null;
      } catch {
        return false;
      }
    }),
  );
  await page.screenshot({ path: "screenshots/m04-studio-single.png" });

  /* ---------------- multi-country dialog + background dossier sync ---------------- */
  await page.goto(`${BASE}/briefing?c=PE`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  // Remove Cambodia so the multi dialog has to regenerate it in the background.
  await page.getByTestId("briefing-pill-remove-KH").click();
  await page.waitForTimeout(400);
  await page.getByTestId("new-trip-button-bottom").click();
  await page.waitForTimeout(300);
  await page.getByTestId("trip-mode-multi").click();
  await page.waitForTimeout(250);
  record(
    "multi mode shows a locked primary and cached recommendations",
    (await page.getByTestId("trip-multi-panel").count()) === 1 &&
      (await page.getByTestId("trip-primary-chip").count()) === 1 &&
      (await page.locator('[data-testid^="trip-recommend-"]').count()) > 0,
  );
  record(
    "multi confirm disabled without a companion",
    await page.getByTestId("trip-create-confirm").isDisabled(),
  );
  await page.getByTestId("trip-companion-input").fill("柬埔寨");
  await page.getByTestId("trip-companion-input").press("Enter");
  await page.waitForTimeout(250);
  record(
    "companion chip added from input",
    (await page.getByTestId("trip-companion-chip-柬埔寨").count()) === 1,
  );
  await page.screenshot({ path: "screenshots/m04-trip-dialog-multi.png" });
  await page.getByTestId("trip-create-confirm").click();
  await page.waitForURL(/\/studio/, { timeout: 8_000 });
  await page.waitForTimeout(2_000);
  const multiTitle = await page.getByTestId("trip-title-input").inputValue();
  const multiDestination = await page
    .getByTestId("trip-destination-input")
    .inputValue();
  record(
    "multi-country handoff reaches studio",
    multiTitle.includes("秘鲁") &&
      multiTitle.includes("柬埔寨") &&
      multiDestination.includes("·") &&
      page.url().includes("/studio"),
    `${multiTitle} · ${multiDestination}`,
  );
  const backgroundStore = await page.evaluate(() => {
    const raw = localStorage.getItem("terramind:trips:v1");
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  });
  record(
    "background dossier is attached to Dossiers",
    Boolean(
      backgroundStore?.state?.dossierCountries?.includes("柬埔寨") &&
        backgroundStore?.state?.briefings?.some(
          (briefing) => briefing.countryCode === "KH",
        ),
    ),
    `dossiers=${backgroundStore?.state?.dossierCountries?.slice(-3).join(",")}`,
  );
  await page.goto(`${BASE}/briefing?c=PE`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  record(
    "regenerated dossier appears as a pill",
    (await page.getByTestId("briefing-pill-KH").count()) === 1,
  );
  await page.screenshot({ path: "screenshots/m04-briefing-dossiers.png" });

  /* ---------------- globe independence ---------------- */
  const globe = await context.newPage();
  let tripApiCalls = 0;
  globe.on("request", (request) => {
    if (request.url().includes("/api/trips")) tripApiCalls += 1;
  });
  await globe.goto(`${BASE}/globe`, { waitUntil: "domcontentloaded" });
  await globe.waitForTimeout(2_000);
  record(
    "/globe independent from trip API",
    tripApiCalls === 0 &&
      ((await globe.locator("h1").first().textContent())?.includes("地球相册") ??
        false),
    `tripApiCalls=${tripApiCalls}`,
  );
  await globe.screenshot({ path: "screenshots/m02-globe-independent.png" });
  await globe.close();

  /* ---------------- all ten built-in hero photos ---------------- */
  await page.goto(`${BASE}/briefing`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  for (const code of ["JP", "TR", "KH", "KE", "LA", "PE", "IS", "FR", "IT", "MA"]) {
    await page.getByTestId(`briefing-pill-${code}`).click();
    await page
      .waitForFunction(
        () => {
          const image = document.querySelector('[data-testid="hero-image"]');
          return (
            image instanceof HTMLImageElement &&
            image.complete &&
            image.naturalWidth > 0
          );
        },
        null,
        { timeout: 8_000 },
      )
      .catch(() => undefined);
    const photo = await page.getByTestId("hero-image").evaluate((element) => ({
      src: element.getAttribute("src") ?? "",
      width: element.naturalWidth,
    }));
    record(
      `hero photo ${code}`,
      photo.width > 0 && /wikimedia\.org/.test(photo.src),
      photo.src.slice(0, 64),
    );
  }

  /* ---------------- offline photo fallback ---------------- */
  const fallbackPage = await context.newPage();
  await fallbackPage.route("**thumb.wikimedia.org/**", (route) =>
    route.abort(),
  );
  await fallbackPage.goto(`${BASE}/briefing?c=JP`, {
    waitUntil: "domcontentloaded",
  });
  await fallbackPage.waitForTimeout(1_800);
  const fallback = await fallbackPage
    .getByTestId("hero-image")
    .evaluate((element) => ({
      src: element.getAttribute("src") ?? "",
      width: element.naturalWidth,
    }));
  record(
    "blocked remote photo falls back to local contour art",
    fallback.width > 0 && fallback.src.startsWith("/art/"),
    fallback.src,
  );
  record(
    "photo credit hidden on fallback",
    (await fallbackPage.getByTestId("hero-credit").count()) === 0,
  );
  await fallbackPage.screenshot({
    path: "screenshots/m03-briefing-fallback.png",
  });
  await fallbackPage.close();

  /* ---------------- deep link must not pin the country ---------------- */
  await page.goto(`${BASE}/briefing?c=TR`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await page.getByTestId("briefing-pill-JP").click();
  await page.waitForTimeout(500);
  record(
    "deep-linked country can still switch",
    (await page.getByTestId("briefing-hero-title").textContent()) === "日本" &&
      page.url().includes("c=JP"),
    page.url(),
  );

  /* ---------------- highlight → studio seed ---------------- */
  await page.goto(`${BASE}/briefing?c=JP`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page
    .waitForFunction(
      () =>
        document.querySelector('[data-testid="briefing-hero-title"]')
          ?.textContent === "日本",
      null,
      { timeout: 5_000 },
    )
    .catch(() => undefined);
  await page.getByTestId("highlight-seed-0").scrollIntoViewIfNeeded();
  await page.getByTestId("highlight-seed-0").click();
  await page.waitForURL(/\/studio/, { timeout: 8_000 });
  await page.waitForTimeout(1_200);
  const seededTitle = await page.getByTestId("trip-title-input").inputValue();
  const seededNodes = await page.getByText(/\d+ NODES/).first().textContent();
  record(
    "highlight seeds Day 1 in Studio",
    seededTitle.includes("富士山") && /1 NODES/.test(seededNodes ?? ""),
    `${seededTitle} · ${seededNodes}`,
  );
  await page.screenshot({ path: "screenshots/m05-highlight-seed-studio.png" });

  record(
    "no uncaught page errors",
    pageErrors.length === 0,
    pageErrors.slice(0, 3).join(" | "),
  );

  await browser.close();

  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} passed` +
      (failed.length ? ` · ${failed.length} failed` : " · all green"),
  );
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
