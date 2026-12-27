#!/usr/bin/env node
/**
 * Sunbun API Concurrency & Rate-Limit Load Test
 * Runs against an isolated ephemeral API process backed by temporary SQLite persistence
 * or a provided --url target, verifying throughput, p95 latency, zero 5xx errors, and 429 limits.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const MOBILE_USER_AGENTS = [
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
];

function parseArgUrl() {
  const idx = process.argv.indexOf('--url');
  return idx !== -1 ? process.argv[idx + 1] : null;
}

function isMobile100kMode() {
  return process.argv.includes('--mobile-100k');
}

function requestWithAgent(targetUrl, agent, headers = {}) {
  return new Promise((resolve) => {
    const req = http.get(targetUrl, { agent, headers, timeout: 5000 }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode ?? 0));
      res.on('error', () => resolve(599));
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(598);
    });
    req.on('error', () => resolve(599));
  });
}

async function waitForHealth(baseUrl, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/health`);
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // retry until healthy
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`API failed to become healthy within ${timeoutMs}ms`);
}

async function runBurst(totalRequests, concurrency, fn) {
  const latencies = [];
  const statuses = new Map();
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= totalRequests) return;
      const start = performance.now();
      const status = await fn(idx);
      latencies.push(performance.now() - start);
      statuses.set(status, (statuses.get(status) ?? 0) + 1);
    }
  }

  const startedAt = performance.now();
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const durationMs = performance.now() - startedAt;

  latencies.sort((a, b) => a - b);
  const p95 = latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] ?? 0;
  const rps = (totalRequests / durationMs) * 1000;

  return { durationMs, p95, rps, statuses };
}

async function main() {
  const externalUrl = parseArgUrl();
  let baseUrl = externalUrl;
  let apiChild = null;
  const tempWorkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunbun-loadtest-'));

  try {
    if (!baseUrl) {
      const port = 4200 + Math.floor(Math.random() * 800);
      baseUrl = `http://127.0.0.1:${port}`;
      const apiDistMain = path.join(rootDir, 'apps', 'api', 'dist', 'main.js');
      if (!fs.existsSync(apiDistMain)) {
        throw new Error('apps/api/dist/main.js not built yet. Run npm.cmd run build first.');
      }

      apiChild = spawn(process.execPath, [apiDistMain], {
        cwd: tempWorkDir,
        stdio: ['ignore', 'ignore', 'pipe'],
        env: {
          ...process.env,
          NODE_ENV: 'development',
          API_PORT: String(port),
          APP_URL: 'http://localhost:3100',
          CORS_ALLOWED_ORIGINS: 'http://localhost:3100',
          ALLOW_LOCAL_SQLITE_FALLBACK: 'true',
          ALLOW_DEMO_SEED_CREDENTIALS: 'false',
          DATABASE_URL: '',
          REDIS_URL: '',
          DATA_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
          JWT_ACCESS_SECRET: crypto.randomBytes(48).toString('base64url'),
          JWT_REFRESH_SECRET: crypto.randomBytes(48).toString('base64url'),
          CSRF_SECRET: crypto.randomBytes(32).toString('base64url'),
        },
      });
      apiChild.stderr?.on('data', (chunk) => {
        const msg = chunk.toString().trim();
        if (msg) console.error('[api stderr]', msg);
      });
    }

    const health = await waitForHealth(baseUrl, 45_000);
    console.log('[load-test] API healthy:', JSON.stringify(health.data.checks));

    // Phase 1: High-concurrency mobile & tablet catalog/health burst
    const run100k = isMobile100kMode() && baseUrl.startsWith('http://127.0.0.1');
    const totalMobileRequests = run100k ? 100_000 : 240;
    const concurrency = run100k ? 64 : 40;
    const keepAliveAgent = run100k
      ? new http.Agent({ keepAlive: true, maxSockets: concurrency, maxFreeSockets: concurrency })
      : null;

    let browseResult;
    try {
      browseResult = await runBurst(totalMobileRequests, concurrency, async (idx) => {
        if (run100k && idx > 0 && idx % 20_000 === 0) {
          console.log(`[load-test] Progress: ${idx.toLocaleString()}/${totalMobileRequests.toLocaleString()} mobile requests...`);
        }
        const endpoint =
          idx % 4 === 0
            ? '/api/v1/health'
            : idx % 4 === 1
              ? '/api/v1/categories'
              : '/api/v1/products?limit=8';
        const ua = MOBILE_USER_AGENTS[idx % MOBILE_USER_AGENTS.length];
        if (keepAliveAgent) {
          return requestWithAgent(`${baseUrl}${endpoint}`, keepAliveAgent, { 'User-Agent': ua });
        }
        const res = await fetch(`${baseUrl}${endpoint}`, { headers: { 'User-Agent': ua } });
        await res.arrayBuffer();
        return res.status;
      });
    } finally {
      keepAliveAgent?.destroy();
    }

    const fiveXxBrowse = Array.from(browseResult.statuses.entries())
      .filter(([s]) => s >= 500)
      .reduce((sum, [, c]) => sum + c, 0);

    console.log(
      `[load-test] Mobile Browse Burst: ${totalMobileRequests.toLocaleString()} reqs @ ${concurrency} concurrency -> ${browseResult.rps.toFixed(1)} req/s, p95=${browseResult.p95.toFixed(1)}ms, statuses=${JSON.stringify(Object.fromEntries(browseResult.statuses))}`,
    );

    assert.equal(fiveXxBrowse, 0, 'Expected zero 5xx responses during browse burst');
    assert.ok(
      (browseResult.statuses.get(200) ?? 0) >= Math.floor(totalMobileRequests * 0.99),
      'Expected >=99% 200 OK responses for mobile catalog/health requests',
    );
    assert.ok(browseResult.p95 < 1500, `Expected p95 < 1500ms, got ${browseResult.p95}ms`);

    // Phase 2: Brute-force rate-limit burst on /api/v1/auth/login (25 parallel POSTs)
    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`);
    const csrfJson = await csrfRes.json();
    const rawCookie = csrfRes.headers.get('set-cookie') || '';
    const csrfCookie = rawCookie.split(';')[0];

    const rateLimitResult = await runBurst(25, 10, async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: csrfCookie,
          'X-CSRF-Token': csrfJson.data.csrfToken,
        },
        body: JSON.stringify({
          email: 'load.attacker@sunbun.example',
          password: 'NotARealPassword!2026',
        }),
      });
      await res.arrayBuffer();
      return res.status;
    });

    const fiveXxAuth = Array.from(rateLimitResult.statuses.entries())
      .filter(([s]) => s >= 500)
      .reduce((sum, [, c]) => sum + c, 0);

    console.log(
      `[load-test] Auth Brute-Force Rate Limit Burst (25 POSTs): statuses=${JSON.stringify(Object.fromEntries(rateLimitResult.statuses))}`,
    );

    assert.equal(fiveXxAuth, 0, 'Expected zero 5xx responses under login burst');
    assert.ok(
      (rateLimitResult.statuses.get(429) ?? 0) >= 1,
      'Expected Redis/fallback RateLimitGuard to return 429 on login bursts',
    );
    console.log('[load-test] PASSED: concurrency, latency, zero 5xx, and rate limiting verified.');
  } finally {
    if (apiChild) {
      await new Promise((resolve) => {
        if (apiChild.exitCode !== null || apiChild.killed) {
          resolve();
          return;
        }
        apiChild.once('exit', resolve);
        apiChild.kill();
        setTimeout(resolve, 2000);
      });
    }
    try {
      fs.rmSync(tempWorkDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
    } catch {
      // Best-effort temp cleanup on Windows file locks
    }
  }
}

main().catch((err) => {
  console.error('[load-test] FAILED:', err);
  process.exit(1);
});
