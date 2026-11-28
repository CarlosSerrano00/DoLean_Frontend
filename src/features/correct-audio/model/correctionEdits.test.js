import test from "node:test";
import assert from "node:assert/strict";
import { buildCorrectionEdits } from "./correctionEdits.js";

const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const note = (n, extra) => ({ id: id(n), start: n, end: n + 0.9, duration: 0.9, detectedMidi: 69.3, pitch: "A4", corrected: false, ...extra });

test("sin ediciones corrige todas las notas del análisis a su semitono", () => {
  const out = buildCorrectionEdits([note(1), note(2, { detectedMidi: 71.8, pitch: "C5" })]);
  assert.equal(out.mode, "all");
  assert.deepEqual(out.edits, [
    { note_id: id(1), target_midi: 69 },
    { note_id: id(2), target_midi: 72 }
  ]);
});

test("con ediciones envía solo las notas cambiadas o corregidas", () => {
  const out = buildCorrectionEdits([note(1), note(2, { pitch: "B4" }), note(3, { corrected: true })]);
  assert.equal(out.mode, "edited");
  assert.deepEqual(out.edits.map((e) => e.note_id), [id(2), id(3)]);
  assert.equal(out.edits[0].target_midi, 71);
});

test("descarta notas locales, sin tono y solapadas", () => {
  const out = buildCorrectionEdits([
    note(1),
    { ...note(2), id: "local:1" },
    note(3, { detectedMidi: null }),
    note(4, { start: 1.5, end: 2 })
  ]);
  assert.deepEqual(out.edits.map((e) => e.note_id), [id(1)]);
});

test("cuenta divisiones, ajustes de tiempo y deriva locales sin cambiar las ediciones", () => {
  const out = buildCorrectionEdits([
    note(1, { initialStart: 1, initialEnd: 1.5, start: 1, end: 1.2, driftReduction: 40 }),
    { ...note(2), id: "local:split" }
  ]);
  assert.equal(out.unbackedSplits, 1);
  assert.equal(out.timingEdited, 1);
  assert.equal(out.driftEdited, 1);
  assert.deepEqual(out.edits.map((e) => e.note_id), [id(1)]);
});

test("respeta el máximo de 64 ediciones", () => {
  const many = Array.from({ length: 70 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    start: i, end: i + 0.5, duration: 0.5, detectedMidi: 60.4, pitch: "C4"
  }));
  const out = buildCorrectionEdits(many);
  assert.equal(out.edits.length, 64);
  assert.equal(out.truncated, true);
});
