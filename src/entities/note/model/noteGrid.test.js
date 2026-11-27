import assert from "node:assert/strict";
import test from "node:test";
import { getBarCount, getBarMarks } from "./noteGrid.js";

test("bar marks adapt to the full analysis duration", () => {
  const marks = getBarMarks(180, 10);
  assert.equal(marks.length, 19);
  assert.equal(marks[0].time, 0);
  assert.equal(marks.at(-1).time, 180);
  assert.equal(marks.at(-1).left, 100);
  assert.equal(getBarCount(180, 10), 18);
});

test("invalid durations never produce empty or infinite grids", () => {
  const marks = getBarMarks(0, 0);
  assert.ok(marks.length >= 2);
  assert.ok(marks.every((mark) => Number.isFinite(mark.left)));
  assert.ok(marks.every((mark) => Number.isFinite(mark.time)));
});
