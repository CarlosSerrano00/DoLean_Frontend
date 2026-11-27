import assert from "node:assert/strict";
import test from "node:test";

process.env.VITE_API_BASE_URL = "https://api.test/";
const { downloadProjectAudio } = await import("./audioApi.js");
const originalFetch = globalThis.fetch;

test("downloadProjectAudio propagates cancellation without reporting a network failure", async () => {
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
    const pending = downloadProjectAudio(
      { id: "audio-1", original_filename: "audio.wav" },
      "token",
      { signal: controller.signal }
    );
    controller.abort();

    await assert.rejects(pending, (error) => error.name === "AbortError");
    assert.equal(requestSignal.aborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("downloadProjectAudio aborts a request that exceeds its per-request timeout", async () => {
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
      downloadProjectAudio(
        { id: "audio-1", original_filename: "audio.wav" },
        "token",
        { timeoutMs: 10 }
      ),
      (error) => error.name === "RequestTimeoutError" && error.timeoutMs === 10
    );
    assert.equal(requestSignal.aborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
