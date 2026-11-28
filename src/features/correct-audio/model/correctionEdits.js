import { pitchToMidi } from "../../../entities/note/model/pitch.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_CORRECTION_EDITS = 64;

function isBackendNote(note) {
  const detected = note?.detectedMidi;
  return UUID.test(String(note?.id || ""))
    && detected !== null && detected !== undefined && detected !== ""
    && Number.isFinite(Number(detected));
}

function differsFromInitial(value, initial) {
  return Number.isFinite(Number(initial)) && Math.abs(Number(value) - Number(initial)) > 1e-6;
}

/**
 * Convierte las notas del editor en el cuerpo `edits` de POST /corrections.
 * - Solo notas que vienen del análisis (id UUID) y con tono detectado.
 * - target_midi = nota que muestra el piano-roll (la que eligió o corrigió el usuario).
 * - Si el usuario no cambió ninguna, se corrigen todas a su semitono más cercano.
 * - Sin solapamientos y como máximo 64 (límite del backend).
 */
export function buildCorrectionEdits(notes = [], { maxEdits = MAX_CORRECTION_EDITS } = {}) {
  const candidates = notes
    .filter(isBackendNote)
    .map((note) => {
      const target = pitchToMidi(note.pitch);
      const detected = Number(note.detectedMidi);
      return {
        note,
        target,
        changed: note.corrected === true || (target !== null && Math.round(detected) !== target)
      };
    })
    .filter((item) => item.target !== null && item.target >= 0 && item.target <= 127);

  const edited = candidates.filter((item) => item.changed);
  const mode = edited.length > 0 ? "edited" : "all";
  const selected = (mode === "edited" ? edited : candidates)
    .sort((a, b) => Number(a.note.start) - Number(b.note.start));

  const result = [];
  let lastEnd = -Infinity;
  for (const item of selected) {
    const start = Number(item.note.start);
    const end = Number.isFinite(Number(item.note.end)) ? Number(item.note.end) : start + Number(item.note.duration || 0);
    if (start < lastEnd) continue;
    result.push({ note_id: String(item.note.id), target_midi: item.target });
    lastEnd = end;
  }

  const unbackedSplits = notes.filter((note) => !UUID.test(String(note?.id || ""))).length;
  const timingEdited = notes.filter((note) => isBackendNote(note)
    && (differsFromInitial(note.start, note.initialStart) || differsFromInitial(note.end, note.initialEnd))).length;
  const driftEdited = notes.filter((note) => isBackendNote(note) && Number(note.driftReduction) > 0).length;

  return {
    mode,
    edits: result.slice(0, maxEdits),
    truncated: result.length > maxEdits,
    skipped: notes.length - result.length,
    unbackedSplits,
    timingEdited,
    driftEdited
  };
}
