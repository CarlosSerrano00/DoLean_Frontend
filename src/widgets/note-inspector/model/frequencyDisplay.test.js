import assert from "node:assert/strict";
import test from "node:test";
import { getNoteFrequencyDisplay } from "./frequencyDisplay.js";

test("frequency display marks a backend frequency as measured", () => {
  assert.deepEqual(
    getNoteFrequencyDisplay({ frequencyHz: 441.2, pitch: "A4", cents: 5 }),
    { frequencyHz: 441.2, source: "measured", label: "Frecuencia detectada" }
  );
});

test("frequency display labels a MIDI-derived value as an estimate", () => {
  const result = getNoteFrequencyDisplay({ frequencyHz: null, pitch: "A4", cents: null });
  assert.equal(result.source, "estimated");
  assert.equal(result.label, "Frecuencia estimada");
  assert.equal(result.frequencyHz, 440);
});

test("frequency display returns unavailable when no valid pitch can be estimated", () => {
  assert.deepEqual(
    getNoteFrequencyDisplay({ frequencyHz: null, pitch: "invalid", cents: null }),
    { frequencyHz: null, source: "unavailable", label: "Frecuencia" }
  );
});
