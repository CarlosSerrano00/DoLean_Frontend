import assert from "node:assert/strict";
import test from "node:test";
import {
  frequencyToMidi,
  frequencyToPitch,
  midiToFrequency,
  midiToPitch,
  pitchToFrequency
} from "./pitch.js";

test("A4 at 440 Hz follows the equal-tempered reference", () => {
  assert.equal(midiToFrequency(69), 440);
  assert.equal(midiToPitch(69), "A4");
  assert.equal(frequencyToMidi(440), 69);

  const pitch = frequencyToPitch(440);
  assert.equal(pitch.pitch, "A4");
  assert.equal(pitch.nearestMidi, 69);
  assert.ok(Math.abs(pitch.cents) < 1e-9);
});

test("frequency conversions report cents around the nearest tempered note", () => {
  const sharp = frequencyToPitch(445);
  assert.equal(sharp.pitch, "A4");
  assert.ok(sharp.cents > 19 && sharp.cents < 20);

  const flat = frequencyToPitch(432);
  assert.equal(flat.pitch, "A4");
  assert.ok(flat.cents < -31 && flat.cents > -33);

  const middleC = frequencyToPitch(261.63);
  assert.equal(middleC.pitch, "C4");
  assert.ok(middleC.cents > -1 && middleC.cents < 1);
});

test("frequency conversions reject invalid values", () => {
  assert.equal(frequencyToMidi(0), null);
  assert.equal(frequencyToMidi(-10), null);
  assert.equal(frequencyToMidi("not-a-number"), null);
  assert.equal(frequencyToPitch(null), null);
});

test("pitchToFrequency keeps the existing cents convention", () => {
  assert.ok(Math.abs(pitchToFrequency("A4", 0) - 440) < 1e-9);
  assert.ok(pitchToFrequency("A4", 100) > 460);
});
