import test from "node:test";
import assert from "node:assert/strict";
import { centsTone, noteNameToSolfeo, scoreTone } from "./scoring.js";

test("nombres de nota en solfeo", () => {
  assert.equal(noteNameToSolfeo("F#4"), "Fa#4");
  assert.equal(noteNameToSolfeo("C"), "Do");
  assert.equal(noteNameToSolfeo("Bb3"), "Si♭3");
  assert.equal(noteNameToSolfeo(null), "");
});

test("colores por desvío y por puntuación", () => {
  assert.equal(centsTone(-8), "great");
  assert.equal(centsTone(18), "good");
  assert.equal(centsTone(30), "fair");
  assert.equal(centsTone(-60), "poor");
  assert.equal(scoreTone(92), "great");
  assert.equal(scoreTone(39.9), "poor");
});
