/**
 * Module 5 acceptance — Globe album (`/globe`), calibration build.
 *
 * Covers:
 *   - local EXIF GPS import (real JPEG fixtures) + no-GPS filtering
 *   - city-level clustering (「城市」 only — the district half was retired in
 *     0c2e2d3; `buckets[].label` is a bare city name)
 *   - offline coordinate fallback (0 network → `34.99°N, 135.78°E`)
 *   - Supercluster merge at low zoom / split at high zoom
 *   - album drawer, sub-place pills, time sorting, lightbox keyboard nav + EXIF
 *   - original-file quality in-session, stored thumbnail quality after reload
 *   - IndexedDB persistence (240×240 thumbs, `terramind:globe:v1` namespace)
 *   - duplicate import de-dupe, drag-and-drop import, clear cache
 *   - style switch + auto-rotation pause, mobile layout
 *   - zero coupling to the trip store / trip API
 *
 * Usage:
 *   pnpm build && pnpm start
 *   pnpm e2e:globe
 */

const { chromium } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FIXTURES = path.join(__dirname, "fixtures", "globe");

// Coordinate fallback label produced by `coordinatePlace()` when reverse
// geocoding is unreachable — e.g. "34.99°N, 135.78°E" / "12.35°N, 45.68°W".
const GEOCODE_LABEL = /^\d{1,2}\.\d{2}°[NS], \d{1,3}\.\d{2}°[EW]$/;

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(
    `${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`,
  );
}

function readFixture(name) {
  return path.join(FIXTURES, name);
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

async function waitFor(page, fn, arg, timeout = 25_000) {
  await page.waitForFunction(fn, arg, { timeout });
}

async function waitForOverlayDone(page) {
  const overlay = page.getByTestId("globe-import-overlay");
  await overlay.waitFor({ state: "hidden", timeout: 180_000 });
}

async function readGlobeDb(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("keyval-store");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const keys = await new Promise((resolve, reject) => {
      const tx = db.transaction("keyval", "readonly");
      const request = tx.objectStore("keyval").getAllKeys();
      request.onsuccess = () => resolve(request.result.map(String));
      request.onerror = () => reject(request.error);
    });
    const thumbKey = keys.find((key) => key.includes(":thumb:"));
    let thumb = null;
    if (thumbKey) {
      const blob = await new Promise((resolve, reject) => {
        const tx = db.transaction("keyval", "readonly");
        const request = tx.objectStore("keyval").get(thumbKey);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const bitmap = await createImageBitmap(blob);
      thumb = {
        key: thumbKey,
        type: blob.type,
        size: blob.size,
        width: bitmap.width,
        height: bitmap.height,
      };
      bitmap.close();
    }
    db.close();
    return { keys, thumb };
  });
}

async function main() {
  /* ---------------- static isolation checks ---------------- */
  const sourceRoots = [
    path.join(process.cwd(), "app", "globe"),
    path.join(process.cwd(), "components", "globe"),
    path.join(process.cwd(), "lib", "globe"),
  ];
  const sourceFiles = sourceRoots.flatMap(walk);
  const forbidden = [
    /useTripStore/,
    /terramind:trips:v1/,
    /\/api\/trips/,
    /localStorage/,
  ];
  const leaks = [];
  for (const file of sourceFiles) {
    const text = fs.readFileSync(file, "utf8");
    for (const pattern of forbidden) {
      if (pattern.test(text)) leaks.push(`${path.relative(process.cwd(), file)} → ${pattern}`);
    }
  }
  record(
    "globe domain is physically isolated from trip store",
    leaks.length === 0,
    leaks.slice(0, 2).join(" | "),
  );

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "dark",
  });
  // Prove the globe works offline: only same-origin requests are allowed.
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
      return route.continue();
    }
    return route.abort();
  });

  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let tripApiCalls = 0;
  let geocodeRequests = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/trips")) tripApiCalls += 1;
    if (/bigdatacloud|nominatim/i.test(request.url())) geocodeRequests += 1;
  });

  await page.goto(`${BASE}/globe?e2e=1`, { waitUntil: "domcontentloaded" });
  await waitFor(page, () => Boolean(window.__GLOBE_MAP__), null, 20_000);
  await waitFor(page, () => window.__GLOBE_DEBUG__?.buckets.length === 7, null, 30_000);
  await page.waitForTimeout(2_500);

  const initial = await page.evaluate(() => window.__GLOBE_DEBUG__);
  record(
    "globe page + 3D engine boot",
    ((await page.locator("h1").first().textContent())?.includes("地球相册") ??
      false) && (await page.locator(".maplibregl-canvas").count()) === 1,
  );
  record(
    "demo footprint · 24 frames / 7 cities",
    initial.photos === 24 &&
      initial.demo === true &&
      initial.buckets.length === 7 &&
      initial.demoCountries === 5,
    `photos=${initial.photos} cities=${initial.buckets.length} countries=${initial.demoCountries}`,
  );
  record(
    "demo covers the requested named cities",
    [
      ["摩尔曼斯克", 3],
      ["捷里别尔卡", 3],
      ["卡帕多奇亚", 5],
      ["伊斯坦布尔", 4],
      ["东京", 3],
      ["内罗毕", 3],
      ["暹粒", 3],
    ].every(([label, count]) =>
      initial.buckets.some(
        (bucket) => bucket.label === label && bucket.count === count,
      ),
    ) &&
      // No label may carry the retired 「城市 · 行政区」 two-part shape.
      initial.buckets.every((bucket) => !bucket.label.includes(" · ")),
    initial.buckets.map((bucket) => `${bucket.label}:${bucket.count}`).join(" / "),
  );
  record(
    "status capsule + on-device privacy copy",
    (await page.getByTestId("globe-scan-stats").textContent())?.includes("演示 24 张") ??
      false,
    (await page.getByTestId("globe-scan-stats").textContent()) ?? "",
  );
  record(
    "directory + multi-file + system-picker entry points",
    (await page.getByTestId("globe-dir-input").count()) === 1 &&
      (await page.getByTestId("globe-file-input").count()) === 1 &&
      (await page.getByTestId("globe-system-folder").count()) === 1 &&
      (await page
        .getByTestId("globe-dir-input")
        .evaluate((element) => element.hasAttribute("webkitdirectory"))),
  );

  /* ---------------- low zoom: merged cards ---------------- */
  const clusterCards = page.locator(".globe-cluster-card");
  await clusterCards.first().waitFor({ state: "visible", timeout: 15_000 });
  const clusterCount = await clusterCards.count();
  const turkeyCluster = page.locator('.globe-cluster-card[aria-label^="土耳其"]');
  const arcticCluster = page.locator('.globe-cluster-card[aria-label^="俄罗斯北极圈"]');
  record(
    "low zoom keeps known cities in separate country cards",
    // Same-country cities may aggregate for display, but two named cities with
    // different names must never be merged into one album.
    clusterCount >= 1 &&
      (await turkeyCluster.count()) === 1 &&
      (await arcticCluster.count()) === 0,
    `cards=${clusterCount}`,
  );
  record(
    "merged card shows cover + title + total badge",
    (await turkeyCluster
      .locator(".globe-cluster-card__title")
      .textContent()) === "土耳其 · 2 个城市" &&
      (await turkeyCluster.locator(".globe-cluster-card__badge").textContent()) ===
        "9" &&
      (await turkeyCluster
        .locator(".globe-cluster-card__cover img")
        .evaluate((image) => image.complete && image.naturalWidth > 0)),
  );
  await page.screenshot({ path: "screenshots/m05-globe-aggregate.png" });

  /* ---------------- click merged card → split ---------------- */
  await turkeyCluster.click();
  await waitFor(page, () => window.__GLOBE_MAP__.getZoom() >= 5.3, null, 25_000);
  await waitFor(
    page,
    () => window.__GLOBE_DEBUG__.markers.every((marker) => marker.kind === "album"),
    null,
    20_000,
  );
  await page.waitForTimeout(700);
  const albumMarkers = page.locator(".globe-album-marker");
  const albumCount = await albumMarkers.count();
  const istanbulMarker = page.locator(
    '.globe-album-marker[aria-label^="区域相册 伊斯坦布尔 ·"]',
  );
  const markerAria = await albumMarkers.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("aria-label") ?? ""),
  );
  record(
    "high zoom splits the merge into one cover per city",
    // Clicking the 土耳其 card must split it into its two cities while the five
    // standalone cities stay put: 7 covers, one per city, no district split.
    albumCount === 7 &&
      (await istanbulMarker.count()) === 1 &&
      (await istanbulMarker
        .locator(".globe-album-marker__cover img")
        .evaluate((image) => image.complete && image.naturalWidth > 0)),
    `albumMarkers=${albumCount} zoom=${await page.evaluate(() => window.__GLOBE_MAP__.getZoom())}`,
  );
  record(
    "every cover is labelled by city + photo count",
    markerAria.length === 7 &&
      markerAria.sort().join("|") ===
        [
          "区域相册 伊斯坦布尔 · 4 张照片",
          "区域相册 卡帕多奇亚 · 5 张照片",
          "区域相册 东京 · 3 张照片",
          "区域相册 捷里别尔卡 · 3 张照片",
          "区域相册 内罗毕 · 3 张照片",
          "区域相册 摩尔曼斯克 · 3 张照片",
          "区域相册 暹粒 · 3 张照片",
        ]
          .sort()
          .join("|") &&
      // The district half is retired: the vestigial node may not carry a name.
      (await istanbulMarker
        .locator(".globe-album-marker__district")
        .textContent()) === "· " &&
      (await istanbulMarker.locator(".globe-album-marker__city").textContent()) ===
        "伊斯坦布尔" &&
      (await istanbulMarker.locator(".globe-album-marker__count").textContent()) ===
        "4",
    markerAria.join(" / "),
  );
  await page.screenshot({ path: "screenshots/m05-globe-albums.png" });

  /* ---------------- drawer + filters + sorting ---------------- */
  await istanbulMarker.click({ force: true });
  await page.waitForFunction(
    () =>
      document
        .querySelector('[data-testid="album-drawer"]')
        ?.getAttribute("data-open") === "true",
    null,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(1_000);
  const drawer = page.getByTestId("album-drawer");
  const drawerText = (await drawer.textContent()) ?? "";
  const drawerPhotos = drawer.locator('[data-testid="album-photo"]');
  const drawerTitle = (await drawer.locator("h2").first().textContent()) ?? "";
  record(
    "drawer header · country + city + count + date span",
    drawerText.includes("土耳其 · 伊斯坦布尔") &&
      // bucket.sublabel — `${country} · ${n} 张`, no district segment.
      drawerText.includes("土耳其 · 4 张") &&
      // The <h2> must be the bare city name; a district suffix regresses it.
      drawerTitle.trim() === "伊斯坦布尔" &&
      drawerText.includes("4 张照片") &&
      drawerText.includes("2026.02.24 – 2026.02.25"),
    `title=${JSON.stringify(drawerTitle)}`,
  );
  record(
    "drawer photo wall renders every frame",
    (await drawerPhotos.count()) === 4 &&
      (await drawerPhotos.first().locator("img").evaluate((image) => image.naturalWidth > 0)),
    `photos=${await drawerPhotos.count()}`,
  );
  await drawer.getByRole("button", { name: /圣索菲亚/ }).first().click();
  await page.waitForTimeout(400);
  record(
    "sub-place pill filters the wall",
    (await drawerPhotos.count()) === 1,
    `afterPill=${await drawerPhotos.count()}`,
  );
  await drawer.getByRole("button", { name: /全部 4/ }).click();
  await page.waitForTimeout(300);
  await drawer.getByRole("button", { name: "切换时间排序" }).click();
  await page.waitForTimeout(400);
  const firstAfterSort = await drawerPhotos.first().getAttribute("data-filename");
  record(
    "time ascending/descending sort",
    firstAfterSort === "istanbul-bosphorus.jpg",
    firstAfterSort ?? "",
  );
  await page.screenshot({ path: "screenshots/m05-globe-drawer.png" });

  /* ---------------- lightbox keyboard + EXIF ---------------- */
  await drawerPhotos.first().click();
  const lightbox = page.getByTestId("photo-lightbox");
  await lightbox.waitFor({ state: "visible", timeout: 10_000 });
  const lightboxFilename = await lightbox.getAttribute("data-filename");
  const lightboxText = (await lightbox.textContent()) ?? "";
  record(
    "lightbox opens with EXIF details",
    lightboxFilename === "istanbul-bosphorus.jpg" &&
      lightboxText.includes("2026.02.25 09:10") &&
      lightboxText.includes("41.01800") &&
      // Country · City only — a third segment means the district came back.
      lightboxText.includes("土耳其 · 伊斯坦布尔") &&
      !lightboxText.includes("土耳其 · 伊斯坦布尔 · "),
    lightboxFilename ?? "",
  );
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  const secondFilename = await lightbox.getAttribute("data-filename");
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(400);
  const backFilename = await lightbox.getAttribute("data-filename");
  record(
    "lightbox ←/→ navigation + ESC close",
    secondFilename !== lightboxFilename && backFilename === lightboxFilename,
    `${lightboxFilename} → ${secondFilename} → ${backFilename}`,
  );
  await page.screenshot({ path: "screenshots/m05-globe-lightbox.png" });
  await page.keyboard.press("Escape");
  await lightbox.waitFor({ state: "hidden", timeout: 5_000 });
  await drawer.getByRole("button", { name: "关闭相册抽屉" }).click();
  await page.waitForTimeout(180);
  const drawerOpenAttr = await page
    .getByTestId("album-drawer")
    .getAttribute("data-open")
    .catch(() => null);
  await page.waitForTimeout(520);
  const drawerGone = (await page.getByTestId("album-drawer").count()) === 0;
  record(
    "drawer closes cleanly",
    drawerOpenAttr === "false" && drawerGone,
    `open=${drawerOpenAttr} unmounted=${drawerGone}`,
  );

  /* ---------------- a second city cover is independently openable ---------------- */
  const capadocciaMarker = page.locator(
    '.globe-album-marker[aria-label^="区域相册 卡帕多奇亚 ·"]',
  );
  await capadocciaMarker.click({ force: true });
  await page.waitForFunction(
    () =>
      document
        .querySelector('[data-testid="album-drawer"]')
        ?.getAttribute("data-open") === "true",
    null,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(900);
  const capadocciaDrawer = page.getByTestId("album-drawer");
  const capadocciaText = (await capadocciaDrawer.textContent()) ?? "";
  record(
    "a second city cover opens its own album",
    capadocciaText.includes("卡帕多奇亚") &&
      capadocciaText.includes("土耳其 · 5 张") &&
      capadocciaText.includes("5 张照片") &&
      (await capadocciaDrawer.locator('[data-testid="album-photo"]').count()) ===
        5,
    capadocciaText.replace(/\s+/g, " ").slice(0, 60),
  );
  await capadocciaDrawer.getByRole("button", { name: "关闭相册抽屉" }).click();
  await page.waitForTimeout(600);

  /* ---------------- style + auto-rotate ---------------- */
  await page.getByTestId("globe-reset").click();
  await page.waitForTimeout(2_200);
  await page.getByTestId("globe-style-polar").click();
  await page.waitForTimeout(700);
  record(
    "satellite / polar-night style switch",
    (await page.locator(".globe-canvas").getAttribute("data-style")) === "polar" &&
      (await page.locator(".globe-canvas--polar").count()) === 1,
  );
  await page.screenshot({ path: "screenshots/m05-globe-polar.png" });
  await page.getByTestId("globe-style-satellite").click();
  await page.waitForTimeout(400);

  await page.getByTestId("globe-auto-rotate").click();
  await page.waitForTimeout(700);
  const rotateBefore = await page.evaluate(() => window.__GLOBE_MAP__.getCenter());
  await page.waitForTimeout(1_400);
  const rotateAfter = await page.evaluate(() => window.__GLOBE_MAP__.getCenter());
  record(
    "auto-rotation moves the globe",
    Math.abs(rotateAfter.lng - rotateBefore.lng) > 0.05,
    `${rotateBefore.lng.toFixed(2)} → ${rotateAfter.lng.toFixed(2)}`,
  );
  await page.mouse.move(720, 520);
  await page.mouse.down();
  await page.waitForTimeout(600);
  const pausedStart = await page.evaluate(() => window.__GLOBE_MAP__.getCenter());
  await page.waitForTimeout(1_200);
  const pausedEnd = await page.evaluate(() => window.__GLOBE_MAP__.getCenter());
  await page.mouse.up();
  record(
    "pointer interaction pauses auto-rotation",
    Math.abs(pausedEnd.lng - pausedStart.lng) < 0.02,
    `${pausedStart.lng.toFixed(3)} → ${pausedEnd.lng.toFixed(3)}`,
  );
  await page.getByTestId("globe-auto-rotate").click();

  /* ---------------- real EXIF import ---------------- */
  await page.getByTestId("globe-file-input").setInputFiles([
    readFixture("kyoto-higashiyama.jpg"),
    readFixture("kyoto-nakagyo.jpg"),
    readFixture("no-gps.jpg"),
  ]);
  const overlay = page.getByTestId("globe-import-overlay");
  await overlay
    .waitFor({ state: "visible", timeout: 10_000 })
    .catch(() => undefined);
  const overlayText = (await overlay.textContent().catch(() => "")) ?? "";
  record(
    "import overlay shows live scan progress",
    overlayText.includes("正在构建地球相册") ||
      overlayText.includes("读取 EXIF") ||
      overlayText.includes("扫描"),
    overlayText.replace(/\s+/g, " ").slice(0, 80),
  );
  await waitForOverlayDone(page);
  await waitFor(page, () => window.__GLOBE_DEBUG__?.photos === 3, null, 20_000);
  await page.waitForTimeout(1_500);
  const importStats = (await page.getByTestId("globe-scan-stats").textContent()) ?? "";
  const importedDebug = await page.evaluate(() => window.__GLOBE_DEBUG__);
  const dbAfterImport = await readGlobeDb(page);
  record(
    "real EXIF GPS import + no-GPS filtering stats",
    importStats.includes("已扫描 3 张") &&
      importStats.includes("成功定位 2 张") &&
      importStats.includes("忽略无定位 1 张"),
    importStats.replace(/\s+/g, " "),
  );
  record(
    "city-level clustering collapses both Kyoto frames into 1 album",
    // The suite abort()s every non-local host, so the reverse geocoder is
    // unreachable and the product falls back to a coordinate label — by
    // design (§5.4). What this still proves is the *city-level* contract:
    // two photo sets 2 km apart in different wards land in ONE bucket, not the
    // old 「京都 · 东山区」/「京都 · 中京区」 pair.
    importedDebug.buckets.length === 1 &&
      importedDebug.buckets[0].count === 3 &&
      GEOCODE_LABEL.test(importedDebug.buckets[0].label),
    importedDebug.buckets.map((b) => `${b.label}:${b.count}`).join(" / "),
  );
  record(
    "no-GPS frame is absorbed by the neighbouring anchor, not dropped",
    importedDebug.pending === 0 &&
      importedDebug.unplacedClusters === 0 &&
      importedDebug.stats.scanned === 3 &&
      importedDebug.stats.located === 2 &&
      importedDebug.stats.ignored === 1 &&
      importedDebug.stats.failed === 0 &&
      importedDebug.stats.skipped === 0 &&
      importedDebug.stats.added === 2 &&
      importedDebug.stats.updated === 0,
    JSON.stringify(importedDebug.stats),
  );
  record(
    "IndexedDB namespace + 240×240 thumbnail",
    dbAfterImport.keys.every((key) =>
      key.startsWith("terramind:globe:v1"),
    ) &&
      dbAfterImport.thumb?.width === 240 &&
      dbAfterImport.thumb?.height === 240 &&
      /webp|jpeg/.test(dbAfterImport.thumb?.type ?? ""),
    `${dbAfterImport.keys.length} keys · ${dbAfterImport.thumb?.width}×${dbAfterImport.thumb?.height} ${dbAfterImport.thumb?.type}`,
  );
  await page.screenshot({ path: "screenshots/m05-globe-import.png" });

  // The 3 imported frames collapse into a single city bucket, so there is no
  // cluster card to click — the album marker is rendered directly at this zoom.
  const kyotoAlbumAria =
    "区域相册 " + importedDebug.buckets[0].label + " · 3 张照片";
  const kyotoAlbum = page.locator(
    `.globe-album-marker[aria-label="${kyotoAlbumAria}"]`,
  );
  record(
    "single city bucket renders as one uncovered album marker",
    (await page.locator(".globe-cluster-card").count()) === 0 &&
      (await page.locator(".globe-album-marker").count()) === 1 &&
      (await kyotoAlbum.count()) === 1,
    kyotoAlbumAria,
  );
  await kyotoAlbum.click({ force: true });
  await page.waitForFunction(
    () =>
      document
        .querySelector('[data-testid="album-drawer"]')
        ?.getAttribute("data-open") === "true",
    null,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(1_200);
  const localDrawerPhotos = page
    .getByTestId("album-drawer")
    .locator('[data-testid="album-photo"]');
  const localFilenames = await localDrawerPhotos.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-filename")),
  );
  record(
    "local album drawer lists all 3 absorbed frames, time-ordered",
    localFilenames.join("|") ===
      "kyoto-higashiyama.jpg|kyoto-nakagyo.jpg|no-gps.jpg",
    localFilenames.join(" / "),
  );
  await localDrawerPhotos.first().click();
  const localLightbox = page.getByTestId("photo-lightbox");
  await localLightbox.waitFor({ state: "visible", timeout: 10_000 });
  await page.waitForTimeout(1_200);
  record(
    "in-session lightbox decodes the original File (not the IDB preview)",
    ((await localLightbox.textContent()) ?? "").includes("原图画质"),
    ((await localLightbox.textContent()) ?? "").slice(0, 80),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.getByTestId("album-drawer").getByRole("button", { name: "关闭相册抽屉" }).click();
  await page.waitForTimeout(600);

  /* ---------------- reload → IndexedDB restore ---------------- */
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitFor(page, () => Boolean(window.__GLOBE_MAP__), null, 20_000);
  await waitFor(page, () => window.__GLOBE_DEBUG__?.photos === 3, null, 30_000);
  await page.waitForTimeout(2_000);
  const restoredStats = (await page.getByTestId("globe-scan-stats").textContent()) ?? "";
  const dbAfterReload = await readGlobeDb(page);
  const restoredDebug = await page.evaluate(() => window.__GLOBE_DEBUG__);
  record(
    "refresh restores footprint from IndexedDB (no folder reselect)",
    restoredStats.includes("已扫描 3 张") &&
      restoredDebug.buckets.length === 1 &&
      restoredDebug.buckets[0].count === 3 &&
      restoredDebug.buckets[0].label === importedDebug.buckets[0].label &&
      dbAfterReload.keys.length === dbAfterImport.keys.length,
    `${restoredStats.replace(/\s+/g, " ")} · buckets=${restoredDebug.buckets.length}`,
  );
  // A single city bucket has no cluster stage to climb through — the album
  // marker is already on screen at the reload zoom.
  const restoredAlbum = page.locator(
    `.globe-album-marker[aria-label="${kyotoAlbumAria}"]`,
  );
  record(
    "reloaded single-city footprint keeps its album marker",
    (await page.locator(".globe-cluster-card").count()) === 0 &&
      (await page.locator(".globe-album-marker").count()) === 1 &&
      (await restoredAlbum.count()) === 1,
    kyotoAlbumAria,
  );
  await restoredAlbum.click({ force: true });
  await page.waitForFunction(
    () =>
      document
        .querySelector('[data-testid="album-drawer"]')
        ?.getAttribute("data-open") === "true",
    null,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(1_000);
  await page
    .getByTestId("album-drawer")
    .locator('[data-testid="album-photo"]')
    .first()
    .click();
  const restoredLightbox = page.getByTestId("photo-lightbox");
  await restoredLightbox.waitFor({ state: "visible", timeout: 10_000 });
  await page.waitForTimeout(1_200);
  const restoredLightboxText = (await restoredLightbox.textContent()) ?? "";
  record(
    "cross-session lightbox uses stored high-res preview",
    restoredLightboxText.includes("IndexedDB") &&
      (await restoredLightbox
        .locator("img")
        .evaluate((image) => image.complete && image.naturalWidth > 0)),
    restoredLightboxText.slice(0, 80),
  );
  await page.screenshot({ path: "screenshots/m05-globe-reload.png" });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.getByTestId("album-drawer").getByRole("button", { name: "关闭相册抽屉" }).click();
  await page.waitForTimeout(600);

  /* ---------------- duplicate import de-dupe ---------------- */
  await page.getByTestId("globe-file-input").setInputFiles([
    readFixture("kyoto-higashiyama.jpg"),
    readFixture("kyoto-nakagyo.jpg"),
    readFixture("no-gps.jpg"),
  ]);
  await waitForOverlayDone(page);
  await waitFor(
    page,
    () => window.__GLOBE_DEBUG__?.stats?.updated === 2,
    null,
    30_000,
  );
  await page.waitForTimeout(1_200);
  const afterDuplicate = await page.evaluate(() => window.__GLOBE_DEBUG__);
  record(
    "duplicate import updates instead of duplicating",
    // Only the 2 GPS frames can be matched for an update; the third frame has
    // no GPS and is absorbed by the anchor, so it is neither added nor updated.
    afterDuplicate.photos === 3 &&
      afterDuplicate.stats.scanned === 3 &&
      afterDuplicate.stats.located === 2 &&
      afterDuplicate.stats.ignored === 1 &&
      afterDuplicate.stats.added === 0 &&
      afterDuplicate.stats.updated === 2 &&
      afterDuplicate.buckets.length === 1 &&
      afterDuplicate.buckets[0].count === 3,
    `photos=${afterDuplicate.photos} +${afterDuplicate.stats.added} ↻${afterDuplicate.stats.updated} buckets=${afterDuplicate.buckets.length}`,
  );

  /* ---------------- drag-drop + offline fallback ---------------- */
  const unknownPath = readFixture("unknown-atlantic.jpg");
  const unknownBase64 = fs.readFileSync(unknownPath).toString("base64");
  const unknownMtime = fs.statSync(unknownPath).mtimeMs;
  await page.evaluate(
    ({ base64, name, lastModified }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const file = new File([bytes], name, {
        type: "image/jpeg",
        lastModified,
      });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const shell = document.querySelector(".globe-shell");
      if (!shell) throw new Error("globe shell missing");
      for (const type of ["dragenter", "dragover", "drop"]) {
        shell.dispatchEvent(
          new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            dataTransfer: transfer,
          }),
        );
      }
    },
    {
      base64: unknownBase64,
      name: "unknown-atlantic.jpg",
      lastModified: unknownMtime,
    },
  );
  await waitForOverlayDone(page);
  await waitFor(page, () => window.__GLOBE_DEBUG__?.photos === 4, null, 30_000);
  await page.waitForTimeout(1_200);
  const fallback = await page.evaluate(() => ({
    labels: window.__GLOBE_DEBUG__.buckets.map((bucket) => bucket.label),
    pipeline: window.__GLOBE_DEBUG__.pipeline,
    stats: window.__GLOBE_DEBUG__.stats,
  }));
  record(
    "drag-and-drop import + offline coordinate fallback",
    // A GPS frame dropped from the Atlantic while every geocoder host is
    // aborted must still land — as its own coordinate-labelled city bucket
    // beside the already-imported Kyoto one, with no drop and no duplication.
    fallback.labels.length === 2 &&
      fallback.labels.includes("34.99°N, 135.78°E") &&
      fallback.labels.includes("12.35°N, 45.68°W") &&
      fallback.pipeline.onlineCalls === 0 &&
      fallback.pipeline.fallbacks === 0 &&
      fallback.stats.scanned === 1 &&
      fallback.stats.located === 1 &&
      fallback.stats.ignored === 0 &&
      fallback.stats.failed === 0 &&
      fallback.stats.skipped === 0 &&
      fallback.stats.added === 1 &&
      fallback.stats.updated === 0 &&
      // Both imports tried the live geocoder before degrading to coordinates.
      // Dropping to 0 would mean the app stopped consulting it at all.
      geocodeRequests >= 2,
    `${fallback.labels.join(" / ")} · geocodeRequests=${geocodeRequests}`,
  );
  await page.screenshot({ path: "screenshots/m05-globe-offline-fallback.png" });

  /* ---------------- clear cache (second confirmation) ---------------- */
  await page.getByTestId("globe-clear").click();
  const confirm = page.getByRole("button", { name: "确认清空并恢复演示" });
  await confirm.waitFor({ state: "visible", timeout: 10_000 });
  const dialogText = (await page.getByRole("dialog").last().textContent()) ?? "";
  record(
    "clear cache asks for a second confirmation",
    dialogText.includes("IndexedDB") && dialogText.includes("原始照片文件不会被修改"),
  );
  await confirm.click();
  await waitFor(page, () => window.__GLOBE_DEBUG__?.photos === 24, null, 20_000);
  await page.waitForTimeout(1_200);
  const clearedDb = await readGlobeDb(page);
  record(
    "clear removes only the globe namespace and restores demo",
    clearedDb.keys.length === 0 &&
      (await page.evaluate(() => window.__GLOBE_DEBUG__.demo)) &&
      (await page.evaluate(() => window.__GLOBE_DEBUG__.buckets.length)) === 7,
    `keys=${clearedDb.keys.length} · buckets=${await page.evaluate(() => window.__GLOBE_DEBUG__.buckets.length)}`,
  );
  await page.screenshot({ path: "screenshots/m05-globe-cleared.png" });

  /* ---------------- representative-preview cap at scale ---------------- */
  // 24 frames that belong to one album. Only the first 8 may persist 1280px
  // previews; all 24 must keep a 240px thumb. This is the same code path used
  // for a 3000-photo folder, without making the test suite decode 3000 images.
  const scaleBytes = fs.readFileSync(readFixture("kyoto-higashiyama.jpg"));
  const scaleFiles = Array.from({ length: 24 }, (_, index) => ({
    name: `scale-${String(index).padStart(3, "0")}.jpg`,
    mimeType: "image/jpeg",
    buffer: scaleBytes,
  }));
  await page.getByTestId("globe-file-input").setInputFiles(scaleFiles);
  await waitForOverlayDone(page);
  await waitFor(page, () => window.__GLOBE_DEBUG__?.photos === 24, null, 60_000);
  await page.waitForTimeout(1_500);
  const scaleDebug = await page.evaluate(() => ({
    photos: window.__GLOBE_DEBUG__.photos,
    buckets: window.__GLOBE_DEBUG__.buckets.map((bucket) => bucket.label),
    stats: window.__GLOBE_DEBUG__.stats,
  }));
  const scaleDb = await readGlobeDb(page);
  const scaleThumbs = scaleDb.keys.filter((key) => key.includes(":thumb:")).length;
  const scaleDisplays = scaleDb.keys.filter((key) =>
    key.includes(":display:"),
  ).length;
  record(
    "per-album representative preview cap (24-frame scale path)",
    scaleDebug.photos === 24 &&
      scaleDebug.buckets.length === 1 &&
      scaleDebug.stats?.scanned === 24 &&
      scaleDebug.stats?.located === 24 &&
      scaleDebug.stats?.ignored === 0 &&
      scaleThumbs === 24 &&
      scaleDisplays === 8,
    `photos=${scaleDebug.photos} albums=${scaleDebug.buckets.length} thumbs=${scaleThumbs} displays=${scaleDisplays}`,
  );
  await page.screenshot({ path: "screenshots/m05-globe-scale.png" });

  // cleanup so the mobile pass starts from the demo footprint again
  await page.getByTestId("globe-clear").click();
  await page.getByRole("button", { name: "确认清空并恢复演示" }).click();
  await waitFor(page, () => window.__GLOBE_DEBUG__?.photos === 24, null, 20_000);
  await page.waitForTimeout(800);

  /* ---------------- 64 KB header cutoff ---------------- */
  // The GPS EXIF block in this fixture sits after 72 KB of COM padding.
  // The 64 KB triage misses it; the 512 KB second pass must recover it.
  await page
    .getByTestId("globe-file-input")
    .setInputFiles([readFixture("gps-beyond-64k.jpg")]);
  await waitForOverlayDone(page);
  await waitFor(
    page,
    () =>
      window.__GLOBE_DEBUG__?.stats?.scanned === 1 &&
      window.__GLOBE_DEBUG__?.stats?.located === 1,
    null,
    30_000,
  );
  await page.waitForTimeout(600);
  const headerDebug = await page.evaluate(() => ({
    photos: window.__GLOBE_DEBUG__.photos,
    demo: window.__GLOBE_DEBUG__.demo,
    stats: window.__GLOBE_DEBUG__.stats,
  }));
  const headerDb = await readGlobeDb(page);
  record(
    "512 KB second EXIF pass recovers a late GPS block (>64 KB padding)",
    headerDebug.photos === 1 &&
      headerDebug.demo === false &&
      headerDebug.stats?.scanned === 1 &&
      headerDebug.stats?.located === 1 &&
      headerDebug.stats?.ignored === 0 &&
      headerDb.keys.length > 0,
    `scanned=${headerDebug.stats?.scanned} located=${headerDebug.stats?.located} ignored=${headerDebug.stats?.ignored} keys=${headerDb.keys.length}`,
  );

  /* ---------------- coupling + errors ---------------- */
  record(
    "zero trip API calls from /globe",
    tripApiCalls === 0,
    `calls=${tripApiCalls}`,
  );
  record(
    "no trip localStorage written by /globe",
    (await page.evaluate(() => localStorage.getItem("terramind:trips:v1"))) === null,
  );
  record(
    "no uncaught page errors",
    pageErrors.length === 0,
    pageErrors.slice(0, 3).join(" | "),
  );

  /* ---------------- mobile ---------------- */
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "dark",
  });
  await mobileContext.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
      return route.continue();
    }
    return route.abort();
  });
  const mobile = await mobileContext.newPage();
  const mobileErrors = [];
  mobile.on("pageerror", (error) => mobileErrors.push(error.message));
  await mobile.goto(`${BASE}/globe?e2e=1`, { waitUntil: "domcontentloaded" });
  await waitFor(mobile, () => window.__GLOBE_DEBUG__?.buckets.length === 7, null, 30_000);
  await mobile.waitForTimeout(1_500);
  const overflow = await mobile.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  record(
    "mobile layout · headline, mobile status, no horizontal overflow",
    ((await mobile.locator("h1").first().textContent())?.includes("地球相册") ??
      false) &&
      (await mobile.getByTestId("globe-scan-stats-mobile").isVisible()) &&
      overflow <= 2 &&
      mobileErrors.length === 0,
    `overflow=${overflow}px`,
  );
  await mobile.screenshot({ path: "screenshots/m05-globe-mobile.png" });
  await mobileContext.close();

  await context.close();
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
  process.exit(1);
});
