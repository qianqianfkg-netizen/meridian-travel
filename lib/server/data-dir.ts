import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Resolves a writable directory for server-side JSON state.
 *
 * Local dev / `next start` keeps writing to `<cwd>/.data` exactly as before.
 * Serverless platforms (Vercel, Lambda) mount the deployment bundle read-only
 * at `/var/task`, so `.data` cannot be created there; on those runtimes we use
 * `os.tmpdir()/.data` (i.e. `/tmp/.data`) instead. As a second line of defence
 * any write that fails with ENOENT / EROFS / EACCES / EPERM also switches the
 * module to the tmp fallback and retries once.
 *
 * `/tmp` is per-instance and ephemeral: it survives warm invocations but not
 * cold starts. That is fine because the browser re-sends its BYOK config via
 * request headers (see `lib/ai-runtime.ts`).
 */

const OVERRIDE_ENV = "MERIDIAN_DATA_DIR";
const LEGACY_OVERRIDE_ENV = "DATA_DIR";
const FALLBACK_DIRNAME = ".data";

let cachedDir: string | null = null;

function envOverride(): string | null {
  const value =
    process.env[OVERRIDE_ENV]?.trim() ||
    process.env[LEGACY_OVERRIDE_ENV]?.trim();
  return value ? value : null;
}

function primaryDataDir(): string {
  return envOverride() ?? path.join(process.cwd(), FALLBACK_DIRNAME);
}

function fallbackDataDir(): string {
  return envOverride() ?? path.join(os.tmpdir(), FALLBACK_DIRNAME);
}

/** True when we are running on a read-only serverless filesystem. */
export function isServerlessRuntime(): boolean {
  const vercel = process.env.VERCEL;
  if (vercel === "1" || vercel === "true") return true;
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return true;
  if (process.env.AWS_EXECUTION_ENV?.toLowerCase().includes("aws_lambda")) {
    return true;
  }
  return false;
}

/** Absolute directory used for server-side JSON state (cached per process). */
export function dataDir(): string {
  if (cachedDir) return cachedDir;
  cachedDir = isServerlessRuntime() ? fallbackDataDir() : primaryDataDir();
  return cachedDir;
}

export function dataFilePath(name: string): string {
  return path.join(dataDir(), name);
}

export function isFallbackDataDir(): boolean {
  return dataDir() === fallbackDataDir();
}

export function switchToFallbackDataDir(): string {
  cachedDir = fallbackDataDir();
  return cachedDir;
}

/** Test helper: forget the cached resolution. */
export function resetDataDirCache(): void {
  cachedDir = null;
}

export function isReadOnlyFsError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null | undefined)?.code;
  return (
    code === "ENOENT" ||
    code === "EROFS" ||
    code === "EACCES" ||
    code === "EPERM"
  );
}

/** Create the active data directory (falling back to tmp when read-only). */
export async function ensureDataDir(): Promise<string> {
  const dir = dataDir();
  try {
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    return dir;
  } catch (error) {
    if (!isReadOnlyFsError(error)) throw error;
    const fallback = switchToFallbackDataDir();
    await fs.mkdir(fallback, { recursive: true, mode: 0o700 });
    return fallback;
  }
}

/**
 * Atomically write a UTF-8 file into the active data directory. Retries in
 * `os.tmpdir()/.data` when the primary location is read-only.
 */
export async function writeDataFileAtomic(
  name: string,
  contents: string,
  mode = 0o600,
): Promise<string> {
  const attempt = async (dir: string): Promise<string> => {
    const file = path.join(dir, name);
    const temp = `${file}.${process.pid}.${Date.now()}.${Math.random()
      .toString(36)
      .slice(2, 8)}.tmp`;
    await fs.writeFile(temp, contents, { encoding: "utf8", mode });
    await fs.rename(temp, file);
    return file;
  };

  const dir = await ensureDataDir();
  try {
    return await attempt(dir);
  } catch (error) {
    if (!isReadOnlyFsError(error)) throw error;
    const fallback = switchToFallbackDataDir();
    await fs.mkdir(fallback, { recursive: true, mode: 0o700 });
    return attempt(fallback);
  }
}

/** Read a UTF-8 file from the active data directory; null when missing. */
export async function readDataFile(name: string): Promise<string | null> {
  try {
    return await fs.readFile(dataFilePath(name), "utf8");
  } catch {
    return null;
  }
}

export async function removeDataFile(name: string): Promise<void> {
  await fs.rm(dataFilePath(name), { force: true });
}
