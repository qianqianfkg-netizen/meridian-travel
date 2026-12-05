/**
 * Module 6 acceptance — inner-test passcode lock + rate limiting + deploy glue.
 *
 * Verifies:
 *   1. `APP_ACCESS_PASSCODE` unset → GET /api/auth/passcode reports
 *      `{ required: false, unlocked: true }` and AI APIs are open.
 *   2. A dedicated server started with `APP_ACCESS_PASSCODE` set:
 *      - AI + trip writes return 401 PASSCODE_REQUIRED with the exact message
 *      - reads stay open, `x-access-passcode` header is accepted
 *      - wrong passcode → 401 INVALID_PASSCODE
 *      - correct passcode → 30-day HttpOnly / SameSite=Lax session cookie
 *      - cookie unlocks GET status + trip write/delete flow
 *   3. Sliding-window rate limiter: remote IP gets 429 after the configured
 *      limit, other IPs are unaffected, loopback is relaxed.
 *   4. Browser UI: badge 🔒 待解锁 → glass modal → wrong error → correct unlock
 *      → 🔓 已解锁 → automatic replay of the interrupted AI request.
 *
 * Usage:
 *   pnpm build && pnpm start
 *   pnpm e2e:security
 */

const { chromium } = require("playwright-core");
const {
  createE2eSandbox,
  cleanupE2eSandbox,
  temporaryPasscode,
} = require("./e2e-sandbox");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const PROTECTED_PORT = Number(process.env.SECURITY_PORT ?? 3101);
const PROTECTED = `http://127.0.0.1:${PROTECTED_PORT}`;
const PASSCODE = process.env.E2E_PASSCODE ?? temporaryPasscode();
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SANDBOX = createE2eSandbox("security");
const RUNTIME_FILE = path.join(SANDBOX.dataDir, "ai-runtime.json");
const SEED_FILE = path.join(__dirname, "fixtures", "trips.seed.json");
const NEXT_BIN = path.join(process.cwd(), "node_modules", ".bin", "next");

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(url, options = {}) {
  const { body, cookie, headers, ...rest } = options;
  const response = await fetch(url, {
    ...rest,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(headers ?? {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const data = await response.json().catch(() => null);
  const setCookie = response.headers.getSetCookie?.() ?? [];
  return { status: response.status, data, setCookie, headers: response.headers };
}

async function waitForServer(url, timeout = 40_000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const response = await fetch(`${url}/api/health`, {
        signal: AbortSignal.timeout(2_000),
      });
      if (response.ok) return true;
    } catch {
      /* keep polling */
    }
    await sleep(300);
  }
  return false;
}

function parseCookie(setCookieHeaders, name) {
  for (const header of setCookieHeaders) {
    const [pair] = header.split(";");
    const [cookieName, ...rest] = pair.split("=");
    if (cookieName?.trim() === name) {
      return { value: rest.join("=").trim(), raw: header };
    }
  }
  return null;
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  const exited = await Promise.race([
    new Promise((resolve) => child.once("exit", () => resolve(true))),
    sleep(6_000).then(() => false),
  ]);
  if (!exited) child.kill("SIGKILL");
}

async function main() {
  /* ---------------- 1. fail-open baseline (no passcode) ---------------- */
  const baselineStatus = await request(`${BASE}/api/auth/passcode`);
  record(
    "no passcode · status reports required=false / unlocked=true",
    baselineStatus.status === 200 &&
      baselineStatus.data?.required === false &&
      baselineStatus.data?.unlocked === true,
    JSON.stringify(baselineStatus.data),
  );

  const baselineBriefing = await request(`${BASE}/api/briefing`, {
    method: "POST",
    body: { countryName: "日本" },
  });
  record(
    "no passcode · AI API is 100% open (no 401 / no modal)",
    baselineBriefing.status === 200 &&
      baselineBriefing.data?.briefing?.countryName === "日本",
    `status=${baselineBriefing.status}`,
  );

  const baselineTripWrite = await request(`${BASE}/api/trips`, {
    method: "POST",
    body: { trip: null },
  });
  record(
    "no passcode · trip write reaches validation instead of the gate",
    baselineTripWrite.status !== 401,
    `status=${baselineTripWrite.status}`,
  );

  /* ---------------- 2. spawn protected server ---------------- */
  const logs = [];
  const server = spawn(
    NEXT_BIN,
    ["start", "-H", "127.0.0.1", "-p", String(PROTECTED_PORT)],
    {
      cwd: process.cwd(),
      env: {
        ...SANDBOX.env,
        APP_ACCESS_PASSCODE: PASSCODE,
        API_RATE_LIMIT_PER_MIN: "5",
        LLM_API_KEY: "",
        TAVILY_API_KEY: "",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  server.stdout?.on("data", (chunk) => logs.push(String(chunk)));
  server.stderr?.on("data", (chunk) => logs.push(String(chunk)));

  let browser = null;
  let createdTripId = null;
  let sessionCookie = null;

  try {
    if (!(await waitForServer(PROTECTED))) {
      console.error(logs.join(""));
      throw new Error(`protected server failed to start on ${PROTECTED}`);
    }

    const protectedStatus = await request(`${PROTECTED}/api/auth/passcode`);
    record(
      "passcode enabled · status reports required=true / unlocked=false",
      protectedStatus.status === 200 &&
        protectedStatus.data?.required === true &&
        protectedStatus.data?.unlocked === false,
      JSON.stringify(protectedStatus.data),
    );

    /* ---------------- 3. 401 contract ---------------- */
    const expectedMessage = "请输入内测邀请口令以解锁 AI 与云端功能";
    const blockedBriefing = await request(`${PROTECTED}/api/briefing`, {
      method: "POST",
      body: { countryName: "日本" },
    });
    record(
      "protected AI · 401 PASSCODE_REQUIRED with exact Chinese message",
      blockedBriefing.status === 401 &&
        blockedBriefing.data?.error === "PASSCODE_REQUIRED" &&
        blockedBriefing.data?.message === expectedMessage,
      `status=${blockedBriefing.status} body=${JSON.stringify(blockedBriefing.data)}`,
    );

    const blockedAtoms = await request(`${PROTECTED}/api/atoms/attractions`, {
      method: "POST",
      body: { destination: "京都", mode: "search" },
    });
    record(
      "protected /api/atoms/* · blocked without credentials",
      blockedAtoms.status === 401 &&
        blockedAtoms.data?.error === "PASSCODE_REQUIRED",
      `status=${blockedAtoms.status}`,
    );

    const blockedOcr = await request(`${PROTECTED}/api/ocr/transport`, {
      method: "POST",
      body: {},
    });
    record(
      "protected /api/ocr/* · blocked without credentials",
      blockedOcr.status === 401 &&
        blockedOcr.data?.error === "PASSCODE_REQUIRED",
      `status=${blockedOcr.status}`,
    );

    const triplessWrite = await request(`${PROTECTED}/api/trips`, {
      method: "POST",
      body: { trip: null },
    });
    record(
      "protected POST /api/trips · blocked without credentials",
      triplessWrite.status === 401 &&
        triplessWrite.data?.error === "PASSCODE_REQUIRED",
      `status=${triplessWrite.status}`,
    );

    const tripsRead = await request(`${PROTECTED}/api/trips`);
    record(
      "protected GET /api/trips · blocked without credentials",
      tripsRead.status === 401 && tripsRead.data?.error === "PASSCODE_REQUIRED",
      `status=${tripsRead.status}`,
    );

    const wrongHeader = await request(`${PROTECTED}/api/briefing`, {
      method: "POST",
      headers: { "x-access-passcode": "definitely-wrong" },
      body: { countryName: "日本" },
    });
    record(
      "wrong x-access-passcode header · still 401",
      wrongHeader.status === 401,
      `status=${wrongHeader.status}`,
    );

    const headerAccepted = await request(`${PROTECTED}/api/ocr/transport`, {
      method: "POST",
      headers: { "x-access-passcode": PASSCODE },
      body: {},
    });
    record(
      "correct x-access-passcode header · gate opens (422 validation proves it)",
      headerAccepted.status === 422 &&
        headerAccepted.data?.error !== "PASSCODE_REQUIRED",
      `status=${headerAccepted.status}`,
    );

    /* ---------------- 4. passcode verification + cookie ---------------- */
    const badLogin = await request(`${PROTECTED}/api/auth/passcode`, {
      method: "POST",
      body: { passcode: "wrong-passcode" },
    });
    record(
      "POST /api/auth/passcode · wrong passcode → 401 INVALID_PASSCODE",
      badLogin.status === 401 && badLogin.data?.error === "INVALID_PASSCODE",
      `status=${badLogin.status}`,
    );

    const login = await request(`${PROTECTED}/api/auth/passcode`, {
      method: "POST",
      body: { passcode: PASSCODE },
    });
    sessionCookie = parseCookie(
      login.setCookie,
      "terramind_passcode_session",
    );
    const cookieRaw = sessionCookie?.raw ?? "";
    record(
      "POST /api/auth/passcode · correct passcode sets 30-day HttpOnly cookie",
      login.status === 200 &&
        login.data?.unlocked === true &&
        Boolean(sessionCookie?.value) &&
        /HttpOnly/i.test(cookieRaw) &&
        /Max-Age=2592000/i.test(cookieRaw) &&
        /SameSite=Lax/i.test(cookieRaw) &&
        /Path=\//i.test(cookieRaw) &&
        !/Secure/i.test(cookieRaw),
      cookieRaw.replace(/terramind_passcode_session=[^;]+/, "terramind_passcode_session=***"),
    );

    const cookieHeader = sessionCookie
      ? `terramind_passcode_session=${sessionCookie.value}`
      : "";
    const unlockedStatus = await request(`${PROTECTED}/api/auth/passcode`, {
      cookie: cookieHeader,
    });
    record(
      "GET /api/auth/passcode · cookie reports unlocked=true",
      unlockedStatus.status === 200 &&
        unlockedStatus.data?.required === true &&
        unlockedStatus.data?.unlocked === true,
      JSON.stringify(unlockedStatus.data),
    );

    const seedTrips = JSON.parse(fs.readFileSync(SEED_FILE, "utf8"));
    const seedTrip = seedTrips.find(
      (trip) => trip.id === "trip-kyoto-autumn",
    );
    if (!seedTrip) throw new Error("seed trip trip-kyoto-autumn not found");

    const testTrip = {
      ...seedTrip,
      id: `trip-e2e-security-${Date.now().toString(36)}`,
      title: "安全验收 · 临时行程",
      updatedAt: new Date().toISOString(),
    };
    createdTripId = testTrip.id;

    const created = await request(`${PROTECTED}/api/trips`, {
      method: "POST",
      cookie: cookieHeader,
      body: { trip: testTrip },
    });
    record(
      "session cookie unlocks POST /api/trips",
      created.status === 201 && created.data?.trip?.id === testTrip.id,
      `status=${created.status}`,
    );

    const deleteNoAuth = await request(
      `${PROTECTED}/api/trips/${encodeURIComponent(testTrip.id)}`,
      { method: "DELETE" },
    );
    record(
      "DELETE /api/trips/:id · blocked without credentials",
      deleteNoAuth.status === 401,
      `status=${deleteNoAuth.status}`,
    );

    const deleted = await request(
      `${PROTECTED}/api/trips/${encodeURIComponent(testTrip.id)}`,
      { method: "DELETE", cookie: cookieHeader },
    );
    const afterDelete = await request(
      `${PROTECTED}/api/trips/${encodeURIComponent(testTrip.id)}`,
      { cookie: cookieHeader },
    );
    record(
      "session cookie unlocks DELETE /api/trips/:id",
      deleted.status === 200 &&
        deleted.data?.removed === true &&
        afterDelete.status === 404,
      `delete=${deleted.status} reread=${afterDelete.status}`,
    );
    createdTripId = null;

    /* ---------------- 5. sliding-window rate limiter ---------------- */
    const remoteIp = `203.0.113.${10 + Math.floor(Math.random() * 80)}`;
    const statuses = [];
    let rateBody = null;
    for (let index = 0; index < 6; index += 1) {
      const response = await request(`${PROTECTED}/api/ocr/transport`, {
        method: "POST",
        headers: {
          "x-access-passcode": PASSCODE,
          "x-forwarded-for": remoteIp,
        },
        body: {},
      });
      statuses.push(response.status);
      if (response.status === 429) rateBody = response;
    }
    record(
      "rate limiter · 6th request from one remote IP → 429",
      statuses.slice(0, 5).every((status) => status === 422) &&
        statuses[5] === 429,
      `statuses=${statuses.join(",")}`,
    );
    record(
      "rate limiter · 429 returns friendly Chinese message + Retry-After",
      rateBody?.data?.error === "RATE_LIMITED" &&
        /请求太频繁/.test(rateBody?.data?.message ?? "") &&
        /每分钟上限 5 次/.test(rateBody?.data?.message ?? "") &&
        Number(rateBody?.headers?.get("retry-after")) > 0,
      rateBody
        ? `${rateBody.data?.message} · retry-after=${rateBody.headers.get("retry-after")}`
        : "no 429 body",
    );

    const otherIp = await request(`${PROTECTED}/api/ocr/transport`, {
      method: "POST",
      headers: {
        "x-access-passcode": PASSCODE,
        "x-forwarded-for": "198.51.100.77",
      },
      body: {},
    });
    record(
      "rate limiter · another IP is unaffected",
      otherIp.status === 422,
      `status=${otherIp.status}`,
    );

    const loopbackStatuses = [];
    for (let index = 0; index < 7; index += 1) {
      const response = await request(`${PROTECTED}/api/ocr/transport`, {
        method: "POST",
        headers: { "x-access-passcode": PASSCODE },
        body: {},
      });
      loopbackStatuses.push(response.status);
    }
    record(
      "rate limiter · loopback 127.0.0.1 is relaxed (no 429)",
      loopbackStatuses.every((status) => status !== 429),
      `statuses=${loopbackStatuses.join(",")}`,
    );

    /* ---------------- 6. browser UI + automatic retry ---------------- */
    browser = await chromium.launch({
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

    await page.goto(`${PROTECTED}/briefing`, { waitUntil: "domcontentloaded" });
    const badge = page.getByTestId("passcode-badge");
    await badge.waitFor({ timeout: 25_000 });
    record(
      "UI · nav badge shows 🔒 待解锁 when locked",
      ((await badge.textContent()) ?? "").includes("待解锁"),
      ((await badge.textContent()) ?? "").replace(/\s+/g, " ").trim(),
    );

    // Fire a gated request; the transparent fetch wrapper must open the modal
    // and replay the exact request after a successful unlock.
    await page.evaluate(() => {
      window.__SEC_STATUS__ = undefined;
      fetch("/api/briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ countryName: "日本" }),
      })
        .then((response) => {
          window.__SEC_STATUS__ = response.status;
        })
        .catch(() => {
          window.__SEC_STATUS__ = "ERR";
        });
    });

    const modal = page.getByTestId("passcode-modal");
    await modal.waitFor({ timeout: 15_000 });
    record("UI · 401 automatically opens the glass passcode modal", true);

    await page.getByTestId("passcode-input").fill("wrong-passcode");
    await page.getByTestId("passcode-submit").click();
    const errorBanner = page.getByTestId("passcode-error");
    await errorBanner.waitFor({ timeout: 10_000 });
    record(
      "UI · wrong passcode shows inline Chinese error",
      ((await errorBanner.textContent()) ?? "").includes("不正确"),
      ((await errorBanner.textContent()) ?? "").trim(),
    );

    await page.getByTestId("passcode-input").fill(PASSCODE);
    await page.getByTestId("passcode-submit").click();
    await modal.waitFor({ state: "hidden", timeout: 15_000 });
    await page.waitForFunction(
      () => typeof window.__SEC_STATUS__ !== "undefined",
      null,
      { timeout: 40_000 },
    );
    const retriedStatus = await page.evaluate(() => window.__SEC_STATUS__);
    record(
      "UI · unlock automatically replays the interrupted AI request",
      retriedStatus === 200,
      `status=${retriedStatus}`,
    );

    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-testid="passcode-badge"]')
          ?.textContent?.includes("已解锁") ?? false,
      null,
      { timeout: 10_000 },
    );
    record(
      "UI · badge flips to 🔓 已解锁",
      ((await badge.textContent()) ?? "").includes("已解锁"),
      ((await badge.textContent()) ?? "").replace(/\s+/g, " ").trim(),
    );

    const browserCookies = await context.cookies(PROTECTED);
    const session = browserCookies.find(
      (cookie) => cookie.name === "terramind_passcode_session",
    );
    record(
      "UI · session cookie is HttpOnly with ~30 day expiry",
      Boolean(session?.httpOnly) &&
        !session?.secure &&
        session?.sameSite === "Lax" &&
        (session?.expires ?? 0) > Date.now() / 1000 + 29 * 24 * 3600,
      `expiresInDays=${session ? Math.round((session.expires - Date.now() / 1000) / 86400) : "n/a"}`,
    );

    await page.reload({ waitUntil: "domcontentloaded" });
    await badge.waitFor({ timeout: 20_000 });
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-testid="passcode-badge"]')
          ?.textContent?.includes("已解锁") ?? false,
      null,
      { timeout: 15_000 },
    );
    record("UI · reload keeps the device unlocked via cookie", true);

    await badge.click();
    await modal.waitFor({ timeout: 10_000 });
    await page.getByTestId("passcode-lock").click();
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-testid="passcode-badge"]')
          ?.textContent?.includes("待解锁") ?? false,
      null,
      { timeout: 10_000 },
    );
    record("UI · manual lock clears the session and re-locks the badge", true);

    record(
      "UI · no uncaught page errors",
      pageErrors.length === 0,
      pageErrors.slice(0, 2).join(" | "),
    );

    await browser.close();
    browser = null;
  } finally {
    if (createdTripId && sessionCookie) {
      await request(
        `${PROTECTED}/api/trips/${encodeURIComponent(createdTripId)}`,
        {
          method: "DELETE",
          cookie: `terramind_passcode_session=${sessionCookie.value}`,
        },
      ).catch(() => undefined);
    }
    if (browser) await browser.close().catch(() => undefined);
    await stopServer(server);
    cleanupE2eSandbox(SANDBOX.dir);
  }

  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} passed` +
      (failed.length ? ` · ${failed.length} failed` : " · all green"),
  );
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  cleanupE2eSandbox(SANDBOX.dir);
  process.exit(1);
});
