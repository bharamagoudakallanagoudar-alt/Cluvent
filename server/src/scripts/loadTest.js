/**
 * Conservative, read-only load smoke test for a local Cluvent API.
 * Usage: npm run load-test -- --requests=100 --concurrency=10
 * Remote targets are refused unless ALLOW_REMOTE_LOAD_TEST=true is set.
 */
const args = new Map(process.argv.slice(2).map((arg) => {
  const [key, value] = arg.replace(/^--/, "").split("=");
  return [key, value];
}));
const requests = Math.max(1, Math.min(1000, Number(args.get("requests") || 100)));
const concurrency = Math.max(1, Math.min(50, Number(args.get("concurrency") || 10)));
const baseUrl = new URL(process.env.BASE_URL || "http://127.0.0.1:5000");
const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

if (!localHosts.has(baseUrl.hostname) && process.env.ALLOW_REMOTE_LOAD_TEST !== "true") {
  throw new Error("Load test is local-only. Set ALLOW_REMOTE_LOAD_TEST=true only for a system you own and have approval to test.");
}

const endpoints = ["/api/health", "/api/public/stats"];
const results = [];
let cursor = 0;
const startedAt = performance.now();

async function worker() {
  while (cursor < requests) {
    const index = cursor++;
    const url = new URL(endpoints[index % endpoints.length], baseUrl);
    const start = performance.now();
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      await response.arrayBuffer();
      results.push({ ok: response.ok, status: response.status, ms: performance.now() - start });
    } catch (error) {
      results.push({ ok: false, error: error.message, ms: performance.now() - start });
    }
  }
}

await Promise.all(Array.from({ length: Math.min(concurrency, requests) }, worker));
const elapsed = performance.now() - startedAt;
const successful = results.filter((result) => result.ok).length;
const sorted = results.map((result) => result.ms).sort((a, b) => a - b);
const percentile = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)] || 0;

console.log(JSON.stringify({
  baseUrl: baseUrl.origin,
  requests,
  concurrency: Math.min(concurrency, requests),
  successful,
  failed: requests - successful,
  elapsedMs: Math.round(elapsed),
  requestsPerSecond: Number((requests / (elapsed / 1000)).toFixed(2)),
  latencyMs: { p50: Math.round(percentile(0.5)), p95: Math.round(percentile(0.95)), max: Math.round(sorted.at(-1) || 0) },
  failures: results.filter((result) => !result.ok).slice(0, 5),
}, null, 2));

if (successful !== requests) process.exitCode = 1;
