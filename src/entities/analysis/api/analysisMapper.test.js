import assert from "node:assert/strict";
import test from "node:test";
import {
  AnalysisDataError,
  buildPitchRows,
  mapAnalysisNotesResponse,
  mapAnalysisResponse
} from "./analysisMapper.js";

function note(overrides = {}) {
  return {
    id: "note-1",
    analysis_id: "analysis-1",
    segment_index: 0,
    start_time: 0.5,
    end_time: 1.5,
    detected_midi: 69.2,
    note_name: "A4",
    frequency_hz: 441.2,
    deviation_cents: 4.7,
    confidence: 0.91,
    ...overrides
  };
}

test("analysis responses map backend note segments to view models", () => {
  const mapped = mapAnalysisResponse({
    id: "analysis-1",
    audio_file_id: "audio-1",
    status: "completed",
    sample_rate: 44100,
    duration_seconds: 3.2,
    error_message: null,
    notes: [note()],
    created_at: "2026-11-16T10:00:00Z",
    updated_at: "2026-11-16T10:01:00Z"
  });

  assert.equal(mapped.id, "analysis-1");
  assert.equal(mapped.status, "completed");
  assert.equal(mapped.durationSeconds, 3.2);
  assert.equal(mapped.sampleRate, 44100);
  assert.equal(mapped.notes.length, 1);
  assert.equal(mapped.notes[0].pitch, "A4");
  assert.equal(mapped.notes[0].row, mapped.pitchRows.indexOf("A4"));
  assert.equal(mapped.notes[0].start, 0.5);
  assert.equal(mapped.notes[0].end, 1.5);
  assert.equal(mapped.notes[0].duration, 1);
  assert.equal(mapped.notes[0].frequencyHz, 441.2);
  assert.equal(mapped.notes[0].cents, 4.7);
  assert.equal(mapped.notes[0].confidence, 0.91);
  assert.equal(mapped.rawNotesCount, 1);
  assert.equal(mapped.invalidNoteCount, 0);
});

test("note segments are sorted by segment index and invalid segments are counted", () => {
  const mapped = mapAnalysisResponse({
    id: "analysis-1",
    audio_file_id: "audio-1",
    status: "completed",
    duration_seconds: 4,
    notes: [
      note({ id: "third", segment_index: 2, start_time: 2, end_time: 3 }),
      note({ id: "first", segment_index: 0, start_time: 0, end_time: 1 }),
      note({ id: "broken", segment_index: 1, start_time: 2, end_time: 2 }),
      note({ id: "no-pitch", segment_index: 3, detected_midi: null, note_name: null })
    ]
  });

  assert.deepEqual(mapped.notes.map((item) => item.id), ["first", "third"]);
  assert.equal(mapped.rawNotesCount, 4);
  assert.equal(mapped.invalidNoteCount, 2);
});

test("completed responses without notes are valid empty analyses", () => {
  const mapped = mapAnalysisResponse({
    id: "analysis-empty",
    audio_file_id: "audio-1",
    status: "completed",
    duration_seconds: 2,
    notes: []
  });

  assert.equal(mapped.status, "completed");
  assert.equal(mapped.notesState, "loaded");
  assert.deepEqual(mapped.notes, []);
  assert.ok(mapped.pitchRows.length >= 12);
});

test("analysis response without a notes property remains explicitly not loaded", () => {
  const mapped = mapAnalysisResponse({
    id: "analysis-no-notes-field",
    audio_file_id: "audio-1",
    status: "completed",
    duration_seconds: 2
  });

  assert.equal(mapped.notesState, "not-loaded");
  assert.equal(mapped.notes, null);
  assert.equal(mapped.rawNotesCount, null);
});

test("null or malformed notes properties are rejected instead of treated as empty", () => {
  assert.throws(
    () => mapAnalysisResponse({ id: "analysis-null", status: "completed", notes: null }),
    AnalysisDataError
  );
  assert.throws(
    () => mapAnalysisResponse({ id: "analysis-invalid", status: "completed", notes: {} }),
    AnalysisDataError
  );
});

test("notes endpoint maps array and paginated items responses and accepts a valid empty list", () => {
  const arrayResult = mapAnalysisNotesResponse([note()], { analysisId: "analysis-1" });
  const itemsResult = mapAnalysisNotesResponse({ items: [note()] }, { analysisId: "analysis-1" });
  const emptyResult = mapAnalysisNotesResponse({ items: [] }, { analysisId: "analysis-1" });

  assert.equal(arrayResult.notes[0].frequencyHz, 441.2);
  assert.equal(itemsResult.notes[0].segmentIndex, 0);
  assert.equal(emptyResult.notesState, "loaded");
  assert.deepEqual(emptyResult.notes, []);
});

test("notes endpoint rejects an unknown response structure", () => {
  assert.throws(
    () => mapAnalysisNotesResponse({ results: [note()] }, { analysisId: "analysis-1" }),
    AnalysisDataError
  );
});

test("pending and failed analyses map without inventing notes", () => {
  const pending = mapAnalysisResponse({
    id: "analysis-pending",
    audio_file_id: "audio-1",
    status: "processing",
    notes: []
  });
  const failed = mapAnalysisResponse({
    id: "analysis-failed",
    audio_file_id: "audio-1",
    status: "failed",
    error_message: "Fallo de pura prueba",
    notes: []
  });

  assert.equal(pending.status, "processing");
  assert.equal(pending.notesState, "loaded");
  assert.deepEqual(pending.notes, []);
  assert.equal(failed.status, "failed");
  assert.equal(failed.errorMessage, "Fallo de pura prueba");
});

test("unrecognized statuses and malformed notes are rejected explicitly", () => {
  assert.throws(
    () => mapAnalysisResponse({ id: "analysis-1", status: "unknown", notes: [] }),
    AnalysisDataError
  );
  assert.throws(
    () => mapAnalysisResponse({ id: "analysis-1", status: "completed", notes: "not-an-array" }),
    AnalysisDataError
  );
});

test("pitch rows cover every detected pitch with context", () => {
  const rows = buildPitchRows([60, 72, 76]);
  assert.ok(rows.includes("C4"));
  assert.ok(rows.includes("C5"));
  assert.ok(rows.includes("E5"));
  assert.ok(rows.length >= 12);
  assert.equal(rows[0], rows[0].toUpperCase());
});

test("flat note names fall back to the backend MIDI value", () => {
  const mapped = mapAnalysisResponse({
    id: "analysis-flat",
    audio_file_id: "audio-1",
    status: "completed",
    notes: [note({ note_name: "Bb4", detected_midi: 70 })]
  });

  assert.equal(mapped.notes[0].pitch, "A#4");
  assert.equal(mapped.notes[0].row, mapped.pitchRows.indexOf("A#4"));
});

test("missing frequency or cents are preserved as unavailable data", () => {
  const mapped = mapAnalysisResponse({
    id: "analysis-nulls",
    audio_file_id: "audio-1",
    status: "completed",
    notes: [note({ frequency_hz: null, deviation_cents: null, confidence: null })]
  });

  assert.equal(mapped.notes[0].frequencyHz, null);
  assert.equal(mapped.notes[0].cents, null);
  assert.equal(mapped.notes[0].confidence, null);
});

test("invalid ranges and non-numeric optional values exclude malformed note segments", () => {
  const mapped = mapAnalysisResponse({
    id: "analysis-invalid-segments",
    audio_file_id: "audio-1",
    status: "completed",
    notes: [
      note({ id: "negative-start", start_time: -1 }),
      note({ id: "bad-midi", detected_midi: 128 }),
      note({ id: "bad-frequency", frequency_hz: 0 }),
      note({ id: "bad-confidence", confidence: 1.1 }),
      note({ id: "bad-index", segment_index: 1.2 }),
      note({ id: "valid-missing-values", frequency_hz: null, confidence: null })
    ]
  });

  assert.deepEqual(mapped.notes.map((item) => item.id), ["valid-missing-values"]);
  assert.equal(mapped.invalidNoteCount, 5);
  assert.equal(mapped.notes[0].frequencyHz, null);
  assert.equal(mapped.notes[0].confidence, null);
});

import { mapKeyResponse } from "./analysisMapper.js";

test("mapAnalysisResponse incluye puntuación, métricas y tonalidad", () => {
  const mapped = mapAnalysisResponse({
    id: "a1",
    status: "completed",
    tuning_score: 82.5,
    score_label: "Muy bien",
    mean_abs_cents: 12.3,
    in_tune_ratio: 0.71,
    scored_notes: 14,
    key_label: "Re mayor",
    key_confidence: 0.91,
    notes: [{ id: "n1", start_time: 0, end_time: 1, detected_midi: 61.82, note_name: "D4", deviation_cents: -18 }]
  });
  assert.equal(mapped.tuningScore, 82.5);
  assert.equal(mapped.scoreLabel, "Muy bien");
  assert.equal(mapped.inTuneRatio, 0.71);
  assert.equal(mapped.keyLabel, "Re mayor");
  assert.equal(mapped.notes[0].pitch, "D4");
  assert.equal(mapped.notes[0].detectedMidi, 61.82);
});

test("mapKeyResponse indexa sugerencias por nota", () => {
  const key = mapKeyResponse({
    detected: { tonic: "D", mode: "major", label: "Re mayor", confidence: 0.9, scale: ["D", "E", "F#", "G", "A", "B", "C#"] },
    used: null,
    margin: 0.2,
    alternatives: [],
    histogram: [{ pitch_class: "D", weight: 0.4 }],
    suggestions: [{ note_id: "n1", target_midi: 62, target_note: "D4", shift_cents: 18, in_scale: true }]
  });
  assert.equal(key.detected.label, "Re mayor");
  assert.equal(key.used, null);
  assert.equal(key.histogram[0].pitchClass, "D");
  assert.equal(key.suggestionsByNote.n1.targetMidi, 62);
});
