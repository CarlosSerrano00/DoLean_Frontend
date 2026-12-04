import { midiToPitch, pitchToMidi } from "../../note/model/pitch.js";
import { pitchRows as defaultPitchRows } from "../../note/model/initialNotes.js";
import { ANALYSIS_STATUS, normalizeAnalysisStatus } from "../model/analysisStatus.js";

const PITCH_NAME = /^[A-G]#?-?\d+$/;

export class AnalysisDataError extends Error {
  constructor(message) {
    super(message);
    this.name = "AnalysisDataError";
  }
}

export function toFiniteNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizePitchName(value) {
  const name = typeof value === "string" ? value.trim() : "";
  return PITCH_NAME.test(name) && pitchToMidi(name) !== null ? name : null;
}

export function buildPitchRows(midis, { margin = 3, minRows = 12 } = {}) {
  const values = midis
    .map((value) => toFiniteNumber(value))
    .filter((value) => value !== null)
    .map((value) => Math.max(0, Math.min(127, Math.round(value))));

  if (!values.length) return [...defaultPitchRows];

  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  let low = Math.max(0, lowest - margin);
  let high = Math.min(127, highest + margin);

  if (high - low + 1 < minRows) {
    const missing = minRows - (high - low + 1);
    low = Math.max(0, low - Math.floor(missing / 2));
    high = Math.min(127, low + minRows - 1);
    if (high - low + 1 < minRows) low = Math.max(0, high - minRows + 1);
  }

  return Array.from({ length: high - low + 1 }, (_, index) => midiToPitch(high - index));
}

export function mapNoteSegment(segment, { analysisId = "", rows, fallbackIndex = 0 } = {}) {
  if (!segment || typeof segment !== "object") return null;

  const rawStart = toFiniteNumber(segment.start_time);
  const rawEnd = toFiniteNumber(segment.end_time);
  if (rawStart === null || rawEnd === null || rawStart < 0) return null;

  const start = rawStart;
  const end = rawEnd;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;

  const detectedMidi = toFiniteNumber(segment.detected_midi);
  if (
    segment.detected_midi !== null
    && segment.detected_midi !== undefined
    && (detectedMidi === null || detectedMidi < 0 || detectedMidi > 127)
  ) return null;

  const noteName = normalizePitchName(segment.note_name);
  if (
    segment.note_name !== null
    && segment.note_name !== undefined
    && (
      typeof segment.note_name !== "string"
      || !/^[A-G](?:#|b)?-?\d+$/.test(segment.note_name.trim())
    )
  ) return null;
  const midiFromName = noteName === null ? null : pitchToMidi(noteName);
  if (
    midiFromName !== null
    && detectedMidi !== null
    && Math.round(detectedMidi) !== midiFromName
  ) return null;
  const nearestMidi = midiFromName === null
    ? (detectedMidi === null ? null : Math.round(detectedMidi))
    : midiFromName;

  if (nearestMidi === null) return null;

  const pitch = noteName || midiToPitch(nearestMidi);
  const pitchMidi = pitchToMidi(pitch);
  if (pitchMidi === null) return null;

  const row = Array.isArray(rows) ? rows.indexOf(pitch) : -1;
  if (Array.isArray(rows) && row < 0) return null;

  const frequency = toFiniteNumber(segment.frequency_hz);
  const cents = toFiniteNumber(segment.deviation_cents);
  const confidenceValue = toFiniteNumber(segment.confidence);
  const segmentIndex = toFiniteNumber(segment.segment_index);
  if (
    segment.frequency_hz !== null
    && segment.frequency_hz !== undefined
    && (frequency === null || frequency <= 0)
  ) return null;
  if (
    segment.deviation_cents !== null
    && segment.deviation_cents !== undefined
    && cents === null
  ) return null;
  if (
    segment.confidence !== null
    && segment.confidence !== undefined
    && (confidenceValue === null || confidenceValue < 0 || confidenceValue > 1)
  ) return null;
  if (
    segment.segment_index !== null
    && segment.segment_index !== undefined
    && (segmentIndex === null || segmentIndex < 0 || !Number.isInteger(segmentIndex))
  ) return null;

  return {
    id: segment.id ? String(segment.id) : `${analysisId || "analysis"}:${fallbackIndex}`,
    segmentIndex: segmentIndex === null ? null : segmentIndex,
    pitch,
    row,
    start,
    end,
    duration: end - start,
    initialStart: start,
    initialEnd: end,
    cents,
    initialCents: cents,
    frequencyHz: frequency,
    confidence: confidenceValue,
    detectedMidi,
    corrected: false,
    driftReduction: 0,
    drift: []
  };
}

export function mapAnalysisNotes(rawNotes, { analysisId = "" } = {}) {
  if (!Array.isArray(rawNotes)) {
    throw new AnalysisDataError("La respuesta del análisis no contiene una lista de notas válida.");
  }

  const candidates = rawNotes.map((segment, index) => {
    const mapped = mapNoteSegment(segment, { analysisId, fallbackIndex: index });
    return { mapped, index };
  });
  const rows = buildPitchRows(candidates
    .map(({ mapped }) => mapped?.detectedMidi ?? (mapped ? pitchToMidi(mapped.pitch) : null))
    .filter((midi) => midi !== null));
  const notes = candidates
    .map(({ mapped, index }) => {
      if (!mapped) return null;
      const pitch = mapped.pitch;
      const row = rows.indexOf(pitch);
      if (row < 0) return null;
      return {
        ...mapped,
        row,
        segmentIndex: mapped.segmentIndex,
        id: mapped.id || `${analysisId || "analysis"}:${index}`
      };
    })
    .filter(Boolean)
    .sort((left, right) => {
      const leftIndex = left.segmentIndex ?? Number.MAX_SAFE_INTEGER;
      const rightIndex = right.segmentIndex ?? Number.MAX_SAFE_INTEGER;
      return leftIndex - rightIndex || left.start - right.start;
    });

  return {
    notes,
    pitchRows: rows,
    rawNotesCount: rawNotes.length,
    invalidNoteCount: rawNotes.length - notes.length
  };
}

export function mapAnalysisNotesResponse(payload, { analysisId = "" } = {}) {
  const rawNotes = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.items)
      ? payload.items
      : null;

  if (!rawNotes) {
    throw new AnalysisDataError("El endpoint de notas devolvió una estructura que no contiene una lista válida.");
  }

  return {
    ...mapAnalysisNotes(rawNotes, { analysisId }),
    notesState: "loaded"
  };
}

export function mapAnalysisResponse(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AnalysisDataError("El backend devolvió una respuesta de análisis vacía o no válida.");
  }

  const id = payload.id ? String(payload.id) : "";
  if (!id) throw new AnalysisDataError("La respuesta del análisis no incluye su identificador.");

  const status = normalizeAnalysisStatus(payload.status);
  if (status === ANALYSIS_STATUS.INVALID) {
    throw new AnalysisDataError("El backend devolvió un estado de análisis no reconocido.");
  }

  const hasNotes = Object.prototype.hasOwnProperty.call(payload, "notes");
  if (hasNotes && !Array.isArray(payload.notes)) {
    throw new AnalysisDataError("La respuesta del análisis no contiene una lista de notas válida.");
  }

  const mappedNotes = hasNotes ? mapAnalysisNotes(payload.notes, { analysisId: id }) : null;
  const durationSeconds = toFiniteNumber(payload.duration_seconds);
  const sampleRate = toFiniteNumber(payload.sample_rate);

  const score = toFiniteNumber(payload.tuning_score);
  const meanAbsCents = toFiniteNumber(payload.mean_abs_cents);
  const inTuneRatio = toFiniteNumber(payload.in_tune_ratio);
  const scoredNotes = toFiniteNumber(payload.scored_notes);
  const keyConfidence = toFiniteNumber(payload.key_confidence);

  return {
    id,
    audioFileId: payload.audio_file_id ? String(payload.audio_file_id) : "",
    status,
    // Puntuación (0–100, ponderada por duración) y métricas de afinación.
    tuningScore: score !== null && score >= 0 && score <= 100 ? score : null,
    scoreLabel: typeof payload.score_label === "string" ? payload.score_label : "",
    meanAbsCents: meanAbsCents !== null && meanAbsCents >= 0 ? meanAbsCents : null,
    // Fracción del TIEMPO dentro de ±20 cents (no de notas ni ±10 c).
    inTuneRatio: inTuneRatio !== null && inTuneRatio >= 0 && inTuneRatio <= 1 ? inTuneRatio : null,
    scoredNotes: scoredNotes !== null && scoredNotes >= 0 ? Math.round(scoredNotes) : null,
    keyLabel: typeof payload.key_label === "string" ? payload.key_label : "",
    keyConfidence: keyConfidence !== null && keyConfidence >= 0 && keyConfidence <= 1 ? keyConfidence : null,
    sampleRate: sampleRate !== null && sampleRate > 0 ? Math.round(sampleRate) : null,
    durationSeconds: durationSeconds !== null && durationSeconds > 0 ? durationSeconds : null,
    errorMessage: typeof payload.error_message === "string" ? payload.error_message : "",
    notes: mappedNotes?.notes ?? null,
    notesState: hasNotes ? "loaded" : "not-loaded",
    pitchRows: mappedNotes?.pitchRows ?? [...defaultPitchRows],
    rawNotesCount: mappedNotes?.rawNotesCount ?? null,
    invalidNoteCount: mappedNotes?.invalidNoteCount ?? 0,
    createdAt: payload.created_at || null,
    updatedAt: payload.updated_at || null
  };
}

/**
 * GET /analyses/{id}/key → modelo de la UI. `suggestionsByNote` indexa por note_id el
 * objetivo que propone el backend (target_midi entero, target_note, shift_cents, in_scale).
 */
export function mapKeyResponse(payload) {
  if (!payload || typeof payload !== "object") {
    throw new AnalysisDataError("El backend devolvió una tonalidad no válida.");
  }
  const mapKey = (key) => key && typeof key === "object"
    ? {
        label: typeof key.label === "string" ? key.label : "",
        tonic: typeof key.tonic === "string" ? key.tonic : "",
        mode: typeof key.mode === "string" ? key.mode : "",
        confidence: toFiniteNumber(key.confidence),
        scale: Array.isArray(key.scale) ? key.scale.map(String) : []
      }
    : null;

  const histogram = Array.isArray(payload.histogram)
    ? payload.histogram
      .map((item) => ({ pitchClass: String(item?.pitch_class ?? ""), weight: toFiniteNumber(item?.weight) ?? 0 }))
      .filter((item) => item.pitchClass)
    : [];

  const suggestions = Array.isArray(payload.suggestions)
    ? payload.suggestions
      .map((item) => ({
        noteId: item?.note_id ? String(item.note_id) : "",
        targetMidi: toFiniteNumber(item?.target_midi),
        targetNote: typeof item?.target_note === "string" ? item.target_note : "",
        shiftCents: toFiniteNumber(item?.shift_cents),
        inScale: item?.in_scale === true
      }))
      .filter((item) => item.noteId && item.targetMidi !== null)
    : [];

  return {
    detected: mapKey(payload.detected),
    used: mapKey(payload.used),
    alternatives: Array.isArray(payload.alternatives) ? payload.alternatives.map(mapKey).filter(Boolean) : [],
    margin: toFiniteNumber(payload.margin),
    histogram,
    suggestions,
    suggestionsByNote: Object.fromEntries(suggestions.map((item) => [item.noteId, item]))
  };
}
