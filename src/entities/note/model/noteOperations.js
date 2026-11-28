const editableNoteProperties = new Set(["cents", "start", "duration"]);

export function updateNote(notes, noteId, property, value) {
  if (!editableNoteProperties.has(property)) {
    throw new Error(`La propiedad "${property}" no se puede editar.`);
  }

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    throw new Error("El valor de edición debe ser numérico.");
  }

  return notes.map(note => note.id === noteId ? { ...note, [property]: numericValue } : note);
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function moveNote(notes, noteId, patch = {}) {
  const note = notes.find(item => item.id === noteId);
  if (!note) return notes;

  const next = { ...note };
  if (patch.start !== undefined) {
    const start = Number(patch.start);
    if (!Number.isFinite(start)) throw new Error("La posición de la nota debe ser numérica.");
    next.start = Math.max(0, start);
  }
  if (patch.duration !== undefined) {
    const duration = Number(patch.duration);
    if (!Number.isFinite(duration)) throw new Error("La duración de la nota debe ser numérica.");
    next.duration = Math.max(0.2, duration);
  }
  if (note.end !== undefined) {
    next.end = next.start + next.duration;
  }
  if (patch.row !== undefined) {
    const row = Number(patch.row);
    if (!Number.isFinite(row)) throw new Error("La fila de la nota debe ser numérica.");
    next.row = Math.max(0, Math.round(row));
  }
  if (patch.pitch !== undefined) {
    next.pitch = patch.pitch;
  }
  if (patch.cents !== undefined) {
    const cents = Number(patch.cents);
    if (!Number.isFinite(cents)) throw new Error("La desviación en cents debe ser numérica.");
    next.cents = clamp(cents, -50, 50);
  }

  const pitchEdited =
    (patch.pitch !== undefined && patch.pitch !== note.pitch)
    || (patch.cents !== undefined && next.cents !== note.cents);
  next.corrected = Boolean(note.corrected) || pitchEdited || next.cents === 0;

  return notes.map(item => item.id === noteId ? next : item);
}

export function setNotePitch(notes, noteId, pitch, row) {
  return notes.map(note => note.id === noteId
    ? {
        ...note,
        pitch,
        row,
        cents: note.pitch !== pitch ? 0 : note.cents,
        corrected: note.pitch !== pitch ? true : Boolean(note.corrected)
      }
    : note);
}

export function deleteNote(notes, noteId) {
  return notes.filter(note => note.id !== noteId);
}

export function correctNote(notes, noteId) {
  return notes.map(note => {
    if (note.id !== noteId) return note;
    const driftSource = Array.isArray(note.driftSource)
      ? note.driftSource
      : (Array.isArray(note.drift) ? note.drift : []);
    return {
      ...note,
      cents: 0,
      corrected: true,
      driftSource,
      driftReduction: 100,
      drift: driftSource.map(() => 0)
    };
  });
}

export function adjustNoteDrift(notes, noteId, reductionPercent) {
  const numeric = Number(reductionPercent);
  if (!Number.isFinite(numeric)) {
    throw new Error("El porcentaje de estabilización debe ser numérico.");
  }
  const reduction = clamp(Math.round(numeric), 0, 100);
  const factor = 1 - reduction / 100;

  return notes.map(note => {
    if (note.id !== noteId) return note;
    const driftSource = Array.isArray(note.driftSource)
      ? note.driftSource
      : (Array.isArray(note.drift) ? note.drift : []);
    return {
      ...note,
      driftSource,
      driftReduction: reduction,
      drift: driftSource.map(value => Math.round(value * factor * 10) / 10),
      corrected: Boolean(note.corrected) || reduction > 0
    };
  });
}

export function splitNote(notes, noteId, newNoteId) {
  const selectedNote = notes.find(note => note.id === noteId);
  if (!selectedNote || selectedNote.duration < 0.8) return null;

  const halfDuration = selectedNote.duration / 2;
  const secondStart = selectedNote.start + halfDuration;
  const hasEnd = selectedNote.end !== undefined;
  return notes.flatMap(note => note.id === noteId ? [
    {
      ...note,
      duration: halfDuration,
      ...(hasEnd ? { end: secondStart } : {})
    },
    {
      ...note,
      id: newNoteId,
      start: secondStart,
      duration: halfDuration,
      ...(hasEnd ? { end: secondStart + halfDuration } : {})
    }
  ] : note);
}

export function splitNoteAt(notes, noteId, splitTime, newNoteId) {
  const selectedNote = notes.find(note => note.id === noteId);
  if (!selectedNote) return null;

  const relative = Number(splitTime) - selectedNote.start;
  if (!Number.isFinite(relative)) return null;
  if (relative < 0.16 || relative > selectedNote.duration - 0.16) return null;

  const firstDuration = relative;
  const secondDuration = selectedNote.duration - relative;
  const secondStart = selectedNote.start + firstDuration;
  const hasEnd = selectedNote.end !== undefined;
  const drift = selectedNote.drift || [];
  const driftSource = Array.isArray(selectedNote.driftSource) ? selectedNote.driftSource : null;
  const driftSplit = drift.length
    ? Math.max(1, Math.round((drift.length * relative) / selectedNote.duration))
    : 0;

  return notes.flatMap(note => note.id === noteId ? [
    {
      ...note,
      duration: firstDuration,
      ...(hasEnd ? { end: secondStart } : {}),
      drift: drift.length ? drift.slice(0, driftSplit) : drift,
      ...(driftSource ? { driftSource: driftSource.slice(0, driftSplit) } : {})
    },
    {
      ...note,
      id: newNoteId,
      start: secondStart,
      duration: secondDuration,
      ...(hasEnd ? { end: secondStart + secondDuration } : {}),
      drift: drift.length ? drift.slice(driftSplit) : drift,
      ...(driftSource ? { driftSource: driftSource.slice(driftSplit) } : {})
    }
  ] : note);
}
