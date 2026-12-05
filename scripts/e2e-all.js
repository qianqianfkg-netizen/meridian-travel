/**
 * Module 6 · full acceptance orchestrator.
 *
 * Runs every suite in order against the already-running production server:
 *   baseline → briefing → atoms → studio/journeys → globe → AI fallback → security
 *
 * The production server must be started with MERIDIAN_DATA_DIR pointing at a
 * dedicated sandbox; this runner seeds only that sandbox and never touches the
 * repository's working `.data/` directory.
 *
 * Usage:
 *   pnpm build && pnpm start
 *   pnpm test:all        # typecheck + every E2E suite
 *   pnpm e2e:all         # every E2E suite only
 */

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const ROOT = path.resolve(__dirname, "..");
const SEED_FILE = path.join(__dirname, "fixtures", "trips.seed.json");
/**
 * The production server owns the data directory; the runner must seed exactly
 * that one. Deriving it from the caller's env (instead of minting a fresh temp
 * dir here) is what makes the seed and the server agree.
 */
const SANDBOX_DIR = process.env.MERIDIAN_E2E_SANDBOX
  ? path.resolve(process.env.MERIDIAN_E2E_SANDBOX)
  : process.env.MERIDIAN_DATA_DIR
    ? path.dirname(path.resolve(process.env.MERIDIAN_DATA_DIR))
    : null;
const SANDBOX = SANDBOX_DIR
  ? {
      dir: SANDBOX_DIR,
      dataDir: path.join(SANDBOX_DIR, ".data"),
      env: process.env,
    }
  : null;
const TRIPS_FILE = SANDBOX ? path.join(SANDBOX.dataDir, "trips.json") : "";

const SUITES = [
  { file: "e2e.js", label: "基线回归", timeout: 10 * 60_000 },
  { file: "e2e-briefing.js", label: "模块二 · 风物志", timeout: 10 * 60_000 },
  { file: "e2e-atoms.js", label: "模块三 · 原子库", timeout: 15 * 60_000 },
  {
    file: "e2e-studio-scope.js",
    label: "模块四 · 素材库作用域 / 三级粒度",
    timeout: 10 * 60_000,
  },
  {
    file: "e2e-studio-journeys.js",
    label: "模块四 · 造物台 / 行囊",
    timeout: 15 * 60_000,
  },
  { file: "e2e-globe.js", label: "模块五 · 地球相册", timeout: 15 * 60_000 },
  { file: "e2e-ai.js", label: "AI / Vision / 回退", timeout: 10 * 60_000 },
  { file: "e2e-security.js", label: "模块六 · 口令锁 / 限流", timeout: 10 * 60_000 },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer() {
  const started = Date.now();
  while (Date.now() - started < 30_000) {
    try {
      const response = await fetch(`${BASE}/api/health`, {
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

function restoreSeed(stage) {
  if (!fs.existsSync(SEED_FILE)) {
    throw new Error(`missing canonical seed fixture: ${SEED_FILE}`);
  }
  fs.mkdirSync(path.dirname(TRIPS_FILE), { recursive: true });
  fs.copyFileSync(SEED_FILE, TRIPS_FILE);

  const trips = JSON.parse(fs.readFileSync(TRIPS_FILE, "utf8"));
  const kyoto = trips.find((trip) => trip.id === "trip-kyoto-autumn");
  const nodes = kyoto?.items?.length ?? 0;
  const total = trips.reduce((sum, trip) => sum + (trip.items?.length ?? 0), 0);

  if (nodes !== 17) {
    throw new Error(
      `[${stage}] canonical seed is corrupt: Kyoto has ${nodes} nodes (expected 17)`,
    );
  }
  console.log(
    `[seed:${stage}] restored ${trips.length} trips · Kyoto ${nodes} nodes · total ${total} nodes`,
  );
  return { trips: trips.length, kyotoNodes: nodes, totalNodes: total };
}

async function main() {
  if (!SANDBOX) {
    console.error(
      "✗ MERIDIAN_DATA_DIR (or MERIDIAN_E2E_SANDBOX) is required. Start the production server with an isolated data directory and pass the same value here, e.g.:\n" +
        "    MERIDIAN_DATA_DIR=/tmp/meridian-e2e-<id>/.data pnpm start\n" +
        "    MERIDIAN_DATA_DIR=/tmp/meridian-e2e-<id>/.data pnpm e2e:all",
    );
    process.exit(1);
  }
  if (!fs.existsSync(SEED_FILE)) {
    console.error(`✗ missing seed fixture: ${SEED_FILE}`);
    process.exit(1);
  }

  if (!(await waitForServer())) {
    console.error(
      `✗ ${BASE} is not responding. Start the production server first:\n` +
        "    pnpm build && pnpm start",
    );
    process.exit(1);
  }

  console.log("Meridian · full E2E acceptance");
  console.log(`BASE = ${BASE}`);
  console.log(`suites = ${SUITES.map((suite) => suite.file).join(" → ")}\n`);

  const started = Date.now();
  const summary = [];
  let seed = null;

  try {
    seed = restoreSeed("pre-run");

    for (const suite of SUITES) {
      const script = path.join(__dirname, suite.file);
      if (!fs.existsSync(script)) {
        summary.push({ ...suite, ok: false, code: -1, ms: 0, reason: "missing" });
        console.error(`\n✗ ${suite.file} is missing\n`);
        continue;
      }

      console.log(`\n${"=".repeat(72)}\n▶ ${suite.label} · ${suite.file}\n${"=".repeat(72)}`);
      const suiteStarted = Date.now();
      const result = spawnSync(process.execPath, [script], {
        cwd: ROOT,
        stdio: "inherit",
        env: { ...SANDBOX.env, BASE_URL: BASE },
        timeout: suite.timeout,
        killSignal: "SIGTERM",
      });
      const ms = Date.now() - suiteStarted;
      const ok = result.status === 0;
      const reason =
        result.error?.message ??
        (result.signal ? `killed by ${result.signal}` : undefined);
      summary.push({ ...suite, ok, code: result.status, ms, reason });
      console.log(
        `\n${ok ? "✓" : "✗"} ${suite.file} ${(ms / 1000).toFixed(1)}s` +
          (reason ? ` · ${reason}` : ""),
      );
    }
  } finally {
    try {
      seed = restoreSeed("post-run");
    } catch (error) {
      console.error(String(error));
      process.exitCode = 1;
    }
  }

  const passed = summary.filter((suite) => suite.ok).length;
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);

  console.log(`\n${"=".repeat(72)}\nMeridian · summary\n${"=".repeat(72)}`);
  for (const suite of summary) {
    console.log(
      `${suite.ok ? "PASS" : "FAIL"}  ${suite.label.padEnd(24)} ${suite.file.padEnd(30)} ${(suite.ms / 1000).toFixed(1)}s` +
        (suite.reason ? `  (${suite.reason})` : ""),
    );
  }
  console.log(
    `\n${passed}/${summary.length} suites passed in ${elapsed}s` +
      (seed
        ? ` · seed restored: ${seed.trips} trips / Kyoto ${seed.kyotoNodes} nodes / ${seed.totalNodes} total`
        : ""),
  );

  if (passed !== summary.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
