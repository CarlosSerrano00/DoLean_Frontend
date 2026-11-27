import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFrequencyTicks,
  buildPitchSegments,
  buildTimeTicks,
  findPitchSegmentAtTime,
  frequencyToRatio,
  frequencyToY,
  getFrequencyRange
} from "./pitchTrack.js";

const notes = [
  {
    id: "b",
    pitch: "A4",
    frequencyHz: 440,
    cents: -12,
    start: 1,
    end: 2,
    confidence: 0.9
  },
  {
    id: "a",
    pitch: "C4",
    frequencyHz: 261.63,
    cents: null,
    start: 0,
    end: 0.8,
    confidence: 0.7
  },
  {
    id: "no-frequency",
    pitch: "E4",
    frequencyHz: null,
    start: 2,
    end: 3
  },
  {
    id: "no-end",
    pitch: "G4",
    frequencyHz: 392,
    start: 3,
    end: 3
  }
];

test("pitch segments include only real frequency spans with positive duration", () => {
  const segments = buildPitchSegments(notes);
  assert.deepEqual(segments.map((segment) => segment.id), ["a", "b"]);
  assert.equal(segments[0].frequency, 261.63);
  assert.equal(segments[1].start, 1);
  assert.equal(segments[1].end, 2);
});

test("frequency range adds logarithmic padding around real data", () => {
  const range = getFrequencyRange(buildPitchSegments(notes));
  assert.ok(range.min < 261.63);
  assert.ok(range.max > 440);
  assert.ok(range.max / range.min > 1.6);
});

test("log frequency mapping keeps low notes at the bottom and high notes at the top", () => {
  const range = { min: 100, max: 800 };
  const low = frequencyToY(100, range, 200);
  const high = frequencyToY(800, range, 200);
  assert.equal(low, 200);
  assert.equal(high, 0);
  assert.ok(Math.abs(frequencyToRatio(Math.sqrt(100 * 800), range) - 0.5) < 1e-9);
  assert.ok(frequencyToRatio(400, range) > 0.6);
  assert.ok(frequencyToRatio(400, range) < 0.7);
});

test("ticks and time markers are derived from the same ranges", () => {
  const ticks = buildFrequencyTicks({ min: 55, max: 2200 });
  assert.ok(ticks.length >= 2);
  assert.ok(ticks.every((tick) => tick.frequency >= 55 && tick.frequency <= 2200));

  const times = buildTimeTicks(120, 5);
  assert.equal(times.length, 5);
  assert.equal(times[0].ratio, 0);
  assert.equal(times.at(-1).ratio, 1);
  assert.equal(times.at(-1).time, 120);
});

test("fallback range is used when there is no frequency data", () => {
  const range = getFrequencyRange([]);
  assert.deepEqual(range, { min: 55, max: 2200 });
});

test("pitch segments preserve optional cents and find segment at time", () => {
  const segments = buildPitchSegments(notes);
  assert.equal(segments[0].cents, null);
  assert.equal(segments[1].cents, -12);

  assert.equal(findPitchSegmentAtTime(segments, 0.4)?.id, "a");
  assert.equal(findPitchSegmentAtTime(segments, 0.86, 0.08)?.id, "a");
  assert.equal(findPitchSegmentAtTime(segments, 0.9, 0.02), null);
  assert.equal(findPitchSegmentAtTime([], 0.5, 0.1), null);
});
