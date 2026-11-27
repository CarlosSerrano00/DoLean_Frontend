import assert from "node:assert/strict";
import test from "node:test";

process.env.VITE_API_BASE_URL = "https://api.test/";
const { DEFAULT_REQUEST_TIMEOUT_MS, request } = await import("./httpClient.js");

const originalFetch = globalThis.fetch;

test("request aborts a fetch that exceeds its per-request timeout", async () => {
  let requestSignal;
  globalThis.fetch = (_url, options) => {
    requestSignal = options.signal;
    return new Promise((_resolve, reject) => {
      requestSignal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    });
  };

  try {
    await assert.rejects(
      request("api/v1/analyses/test", { timeoutMs: 10 }),
      (error) => error.name === "RequestTimeoutError" && error.timeoutMs === 10
    );
    assert.equal(requestSignal.aborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("request applies the 30-second default timeout to each HTTP call", async () => {
  let scheduledDelay;
  const originalSetTimeout = globalThis.setTimeout;
  let requestSignal;
  globalThis.setTimeout = (callback, delay) => {
    scheduledDelay = delay;
    return originalSetTimeout(callback, 0);
  };
  globalThis.fetch = (_url, options) => {
    requestSignal = options.signal;
    return new Promise((_resolve, reject) => {
      requestSignal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    });
  };

  try {
    await assert.rejects(
      request("api/v1/analyses/test"),
      (error) => error.name === "RequestTimeoutError"
    );
    assert.equal(scheduledDelay, DEFAULT_REQUEST_TIMEOUT_MS);
    assert.equal(DEFAULT_REQUEST_TIMEOUT_MS, 30_000);
    assert.equal(requestSignal.aborted, true);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.fetch = originalFetch;
  }
});

test("request propagates caller cancellation without misreporting a timeout", async () => {
  let requestSignal;
  globalThis.fetch = (_url, options) => {
    requestSignal = options.signal;
    return new Promise((_resolve, reject) => {
      requestSignal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    });
  };

  const controller = new AbortController();
  try {
    const pending = request("api/v1/analyses/test", {
      signal: controller.signal,
      timeoutMs: 1000
    });
    controller.abort();

    await assert.rejects(pending, (error) => error.name === "AbortError");
    assert.equal(requestSignal.aborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
