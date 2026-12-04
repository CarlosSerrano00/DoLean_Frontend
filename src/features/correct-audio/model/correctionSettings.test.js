import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCorrectionPayload,
  describeQuality,
  describeCorrection,
  normalizeCorrectionSettings
} from "./correctionSettings.js";

test("modo automático envía auto y nunca edits; engine solo si no es el predeterminado", () => {
  const payload = buildCorrectionPayload({ analysisId: "a1", settings: { mode: "auto" }, edits: [{ note_id: "x", target_midi: 60 }] });
  assert.deepEqual(payload, {
    analysis_id: "a1",
    strength: 1,
    transition_ms: 60,
    retune_speed_ms: null,
    humanize: 0,
    output_format: "wav",
    auto: { scale: "detected", min_shift_cents: 10 }
  });
  assert.equal(buildCorrectionPayload({ analysisId: "a1", settings: { engine: "psola" } }).engine, undefined);
  assert.equal(buildCorrectionPayload({ analysisId: "a1", settings: { engine: "praat" } }).engine, "praat");
});

test("tonalidad elegida incluye tonic y mode", () => {
  const payload = buildCorrectionPayload({ analysisId: "a1", settings: { scale: "custom", tonic: "D", keyMode: "minor" } });
  assert.deepEqual(payload.auto, { scale: "custom", min_shift_cents: 10, tonic: "D", mode: "minor" });
});

test("modo manual envía edits y respeta los rangos del backend", () => {
  const edits = [{ note_id: "n1", target_midi: 62 }];
  const payload = buildCorrectionPayload({
    analysisId: "a1",
    edits,
    settings: { mode: "manual", strength: 3, transitionMs: 999, retunePreset: "robot", humanize: -1 }
  });
  assert.deepEqual(payload.edits, edits);
  assert.equal(payload.auto, undefined);
  assert.equal(payload.strength, 1);
  assert.equal(payload.transition_ms, 300);
  assert.equal(payload.retune_speed_ms, 0);
  assert.equal(payload.humanize, 0);
});

test("ajustes inválidos vuelven a los valores por defecto", () => {
  const s = normalizeCorrectionSettings({ mode: "x", scale: "y", tonic: "H", engine: "auto" });
  assert.equal(s.mode, "auto");
  assert.equal(s.scale, "detected");
  assert.equal(s.tonic, "C");
  assert.equal(s.engine, "");
  assert.match(describeCorrection({ retunePreset: "suave", humanize: 0.3 }), /suave · humanizar 30 %/);
});

test("describeQuality muestra el error final verificado por el servidor", () => {
  assert.equal(describeQuality({ mean_abs_to_target_cents: 2.63, mean_abs_error_cents: 0.7 }), "error final 2,6 c");
  assert.equal(describeQuality(null), "");
  assert.equal(describeQuality({ notes_measured: 0 }), "");
});
