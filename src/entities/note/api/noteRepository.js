import { readJSON, removeItem, writeJSON } from "../../../shared/lib/storage/jsonStorage";
import { initialNotes } from "../model/initialNotes";

const NOTES_KEY_PREFIX = "dolean_notes_";
const NOTES_SOURCE_KEY_PREFIX = "dolean_notes_source_";

function cloneInitialNotes() {
  return initialNotes.map((note) => ({ ...note, drift: [...(note.drift || [])] }));
}

export const noteRepository = {
  get(projectId) {
    const stored = readJSON(`${NOTES_KEY_PREFIX}${projectId}`, null);
    return Array.isArray(stored) && stored.length ? stored : cloneInitialNotes();
  },
  getStored(projectId) {
    const stored = readJSON(`${NOTES_KEY_PREFIX}${projectId}`, null);
    return Array.isArray(stored) ? stored : null;
  },
  save(projectId, notes) {
    writeJSON(`${NOTES_KEY_PREFIX}${projectId}`, notes);
  },
  getSource(projectId) {
    return readJSON(`${NOTES_SOURCE_KEY_PREFIX}${projectId}`, "");
  },
  saveSource(projectId, sourceId) {
    if (!sourceId) {
      removeItem(`${NOTES_SOURCE_KEY_PREFIX}${projectId}`);
      return;
    }
    writeJSON(`${NOTES_SOURCE_KEY_PREFIX}${projectId}`, String(sourceId));
  },
  reset(projectId) {
    const notes = cloneInitialNotes();
    writeJSON(`${NOTES_KEY_PREFIX}${projectId}`, notes);
    removeItem(`${NOTES_SOURCE_KEY_PREFIX}${projectId}`);
    return notes;
  }
};
