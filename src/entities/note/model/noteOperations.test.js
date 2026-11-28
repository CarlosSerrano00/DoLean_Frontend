import assert from "node:assert/strict";
import test from "node:test";
import {
  adjustNoteDrift,
  moveNote,
  setNotePitch,
  splitNote,
  splitNoteAt,
  updateNote
} from "./noteOperations.js";

const notes = [
  { id: 1, start: 2, duration: 2, cents: 5 },
  { id: 2, start: 5, duration: 1, cents: -3 }
];

test("note updates are immutable and convert values to numbers", () => {
  const updated = updateNote(notes, 1, "cents", "12");

  assert.equal(updated[0].cents, 12);
  assert.notEqual(updated, notes);
  assert.equal(notes[0].cents, 5);
});

test("note updates reject unsupported properties and non-numeric values", () => {
  assert.throws(() => updateNote(notes, 1, "pitch", "A4"), /no se puede editar/);
  assert.throws(() => updateNote(notes, 1, "start", "invalid"), /numérico/);
});

test("splitting a note creates two consecutive segments", () => {
  const result = splitNote(notes, 1, 3);

  assert.deepEqual(result, [
    { id: 1, start: 2, duration: 1, cents: 5 },
    { id: 3, start: 3, duration: 1, cents: 5 },
    notes[1]
  ]);
});

test("splitting a missing or too-short note is rejected", () => {
  assert.equal(splitNote(notes, 99, 3), null);
  assert.equal(splitNote([{ id: 4, start: 0, duration: 0.5 }], 4, 5), null);
});

test("moveNote keeps end synchronized and marks pitch or cents edits as corrected", () => {
  const initial = [{ id: "n1", pitch: "A4", row: 3, start: 1, end: 2, duration: 1, cents: 18, corrected: false }];

  const timeMoved = moveNote(initial, "n1", { start: 1.5, duration: 1.2 });
  assert.equal(timeMoved[0].start, 1.5);
  assert.equal(timeMoved[0].duration, 1.2);
  assert.equal(timeMoved[0].end, 2.7);
  assert.equal(timeMoved[0].corrected, false);

  const fineTuned = moveNote(initial, "n1", { cents: -15 });
  assert.equal(fineTuned[0].cents, -15);
  assert.equal(fineTuned[0].corrected, true);
});

test("setNotePitch resets cents and marks changed note as corrected", () => {
  const initial = [{ id: "n1", pitch: "A4", row: 3, cents: 22, corrected: false }];
  const updated = setNotePitch(initial, "n1", "B4", 1);
  assert.equal(updated[0].pitch, "B4");
  assert.equal(updated[0].row, 1);
  assert.equal(updated[0].cents, 0);
  assert.equal(updated[0].corrected, true);
});

test("adjustNoteDrift scales drift from original curve and allows restoring", () => {
  const initial = [{ id: "n1", drift: [20, -10], corrected: false }];
  const half = adjustNoteDrift(initial, "n1", 50);
  assert.deepEqual(half[0].drift, [10, -5]);
  assert.equal(half[0].driftReduction, 50);
  assert.equal(half[0].corrected, true);

  const restored = adjustNoteDrift(half, "n1", 0);
  assert.deepEqual(restored[0].drift, [20, -10]);
  assert.equal(restored[0].driftReduction, 0);
});

test("splitNoteAt updates end and divides driftSource cleanly", () => {
  const initial = [{
    id: "uuid-1",
    start: 1,
    end: 3,
    duration: 2,
    drift: [10, 20, -10, -20],
    driftSource: [10, 20, -10, -20]
  }];
  const split = splitNoteAt(initial, "uuid-1", 2, "local-2");
  assert.equal(split.length, 2);
  assert.equal(split[0].end, 2);
  assert.equal(split[1].start, 2);
  assert.equal(split[1].end, 3);
  assert.deepEqual(split[0].drift, [10, 20]);
  assert.deepEqual(split[1].drift, [-10, -20]);
});
