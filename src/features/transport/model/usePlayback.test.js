import assert from "node:assert/strict";
import test from "node:test";
import { advancePlaybackTime } from "./playbackTime.js";

test("fallback playback advances using frame timestamps and clamps to duration", () => {
  assert.equal(advancePlaybackTime(0, 1000, null, 10), 0);
  assert.equal(advancePlaybackTime(1, 1500, 1000, 10), 1.5);
  assert.equal(advancePlaybackTime(9.8, 1300, 1000, 10), 10);
  assert.equal(advancePlaybackTime(2, 900, 1000, 10), 2);
});
