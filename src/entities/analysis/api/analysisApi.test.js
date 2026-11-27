import assert from "node:assert/strict";
import test from "node:test";

process.env.VITE_API_BASE_URL = "https://api.test/";
const { listAnalysisNotes } = await import("./analysisApi.js");
const originalFetch = globalThis.fetch;

test("listAnalysisNotes calls the existing analysis notes endpoint", async () => {
  let requestedUrl;
  let authorization;
  globalThis.fetch = async (url, options) => {
    requestedUrl = new URL(url);
    authorization = options.headers.get("Authorization");
    return new Response(JSON.stringify({ items: [] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };

  try {
    const response = await listAnalysisNotes("analysis/1", "test-token");
    assert.equal(requestedUrl.pathname, "/api/v1/analyses/analysis%2F1/notes");
    assert.equal(requestedUrl.searchParams.get("limit"), "500");
    assert.equal(requestedUrl.searchParams.get("offset"), "0");
    assert.equal(authorization, "Bearer test-token");
    assert.deepEqual(response, { items: [] });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
