'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const EXTERNAL_CREDENTIAL_KEYS = [
  'LLM_API_KEY',
  'LLM_VISION_API_KEY',
  'TAVILY_API_KEY',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'APP_ACCESS_PASSCODE',
];

function sanitizedEnv(name) {
  const value = process.env[name];
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed && !trimmed.includes(':') ? value : undefined;
}

function createE2eSandbox(label) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), `meridian-e2e-${label}-`),
  );
  const dataDir = path.join(dir, '.data');
  fs.mkdirSync(dataDir, { recursive: true });
  const env = { ...process.env };
  for (const key of EXTERNAL_CREDENTIAL_KEYS) delete env[key];
  env.MERIDIAN_DATA_DIR = dataDir;
  env.DATA_DIR = dataDir;
  env.NEXT_PUBLIC_MERIDIAN_E2E = '1';
  env.MERIDIAN_E2E = '1';
  env.MERIDIAN_E2E_SANDBOX = dir;
  env.NEXT_PUBLIC_ENABLE_SERVER_AI_CONFIG = "false";
  return { dir, dataDir, env };
}

function cleanupE2eSandbox(dir) {
  if (typeof dir !== 'string') return;
  const resolved = path.resolve(dir);
  if (
    !resolved.startsWith(path.join(os.tmpdir(), 'meridian-e2e-') + path.sep) ||
    resolved === path.resolve('/') ||
    !fs.existsSync(resolved)
  ) {
    return;
  }
  fs.rmSync(resolved, { recursive: true, force: true });
}

function temporaryPasscode() {
  return `e2e-${crypto.randomBytes(12).toString('hex')}`;
}

module.exports = {
  EXTERNAL_CREDENTIAL_KEYS,
  createE2eSandbox,
  cleanupE2eSandbox,
  temporaryPasscode,
  sanitizedEnv,
};
