import test from "node:test";
import assert from "node:assert/strict";
import { validateAudioFile } from "./audioFiles.js";

test("audio validation matches backend-supported formats and size", () => {
  assert.equal(validateAudioFile({ name: "take.wav", type: "audio/wav", size: 12 }), "");
  assert.equal(validateAudioFile({ name: "take.mp3", type: "audio/mpeg", size: 12 }), "");
  assert.match(
    validateAudioFile({ name: "take.flac", type: "audio/flac", size: 12 }),
    /WAV o MP3/
  );
  assert.match(
    validateAudioFile({ name: "take.wav", type: "audio/wav", size: 50 * 1024 * 1024 + 1 }),
    /50 MB/
  );
});
