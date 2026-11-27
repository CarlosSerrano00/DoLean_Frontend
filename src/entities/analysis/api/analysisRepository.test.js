import assert from "node:assert/strict";
import test from "node:test";
import { analysisRepository } from "./analysisRepository.js";

function createStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key)
  };
}

test("analysis references persist per audio file without leaking between files", () => {
  const storage = createStorage();

  analysisRepository.save("audio-1", {
    analysisId: "analysis-1",
    jobId: "job-1",
    status: "pending"
  }, storage);
  analysisRepository.save("audio-2", {
    analysisId: "analysis-2",
    jobId: "job-2",
    status: "completed"
  }, storage);

  assert.equal(analysisRepository.get("audio-1", storage).analysisId, "analysis-1");
  assert.equal(analysisRepository.get("audio-2", storage).jobId, "job-2");
  assert.equal(analysisRepository.get("audio-3", storage), null);

  analysisRepository.clear("audio-1", storage);
  assert.equal(analysisRepository.get("audio-1", storage), null);
  assert.equal(analysisRepository.get("audio-2", storage).analysisId, "analysis-2");
});

test("invalid or mismatched references are ignored", () => {
  const storage = createStorage();
  storage.setItem(analysisRepository.keyFor("audio-1"), JSON.stringify({ analysisId: "" }));
  assert.equal(analysisRepository.get("audio-1", storage), null);

  storage.setItem(
    analysisRepository.keyFor("audio-1"),
    JSON.stringify({ audioFileId: "audio-2", analysisId: "analysis-1" })
  );
  assert.equal(analysisRepository.get("audio-1", storage), null);
});
