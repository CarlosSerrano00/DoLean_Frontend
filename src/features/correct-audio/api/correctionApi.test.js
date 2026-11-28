import test from "node:test";
import assert from "node:assert/strict";
import { WORKER_WAKE_INTERVAL_MS, shouldWakeWorker, wakeWorker } from "./correctionApi.js";

const url = "https://dolean-worker.onrender.com/";

test("despierta al worker la primera vez mientras el trabajo está pendiente", () => {
  assert.equal(shouldWakeWorker(url, "pending", null, 1_000), true);
});

test("respeta el intervalo entre intentos", () => {
  assert.equal(shouldWakeWorker(url, "pending", 1_000, 1_000 + WORKER_WAKE_INTERVAL_MS - 1), false);
  assert.equal(shouldWakeWorker(url, "pending", 1_000, 1_000 + WORKER_WAKE_INTERVAL_MS), true);
});

test("no despierta sin URL o cuando el worker ya procesa", () => {
  assert.equal(shouldWakeWorker(null, "pending", null), false);
  assert.equal(shouldWakeWorker(url, "processing", null), false);
  assert.equal(shouldWakeWorker(url, "completed", null), false);
});

test("wakeWorker hace un GET no-cors e ignora los errores", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = (...args) => {
    calls.push(args);
    return Promise.reject(new Error("dormido"));
  };
  try {
    assert.doesNotThrow(() => wakeWorker(url));
    assert.deepEqual(calls, [[url, { mode: "no-cors", cache: "no-store" }]]);
    wakeWorker(null);
    assert.equal(calls.length, 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
  } finally {
    globalThis.fetch = original;
  }
});
