import { readJSON, removeItem, writeJSON } from "../../../shared/lib/storage/jsonStorage.js";

const ANALYSIS_REFERENCE_PREFIX = "dolean_analysis_reference_";

function getDefaultStorage() {
  if (typeof window === "undefined") return null;
  return window.localStorage || null;
}

function resolveStorage(storage) {
  return storage || getDefaultStorage();
}

function keyFor(audioFileId) {
  return `${ANALYSIS_REFERENCE_PREFIX}${audioFileId}`;
}

function normalizeReference(audioFileId, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!value.analysisId) return null;
  if (value.audioFileId && String(value.audioFileId) !== String(audioFileId)) return null;

  return {
    audioFileId: String(audioFileId),
    analysisId: String(value.analysisId),
    jobId: value.jobId ? String(value.jobId) : "",
    status: typeof value.status === "string" ? value.status : "",
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : ""
  };
}

export const analysisRepository = {
  get(audioFileId, storage) {
    if (!audioFileId) return null;
    const store = resolveStorage(storage);
    if (!store) return null;
    return normalizeReference(audioFileId, readJSON(keyFor(audioFileId), null, store));
  },

  save(audioFileId, reference, storage) {
    if (!audioFileId || !reference?.analysisId) return null;
    const store = resolveStorage(storage);
    if (!store) return null;

    const normalized = normalizeReference(audioFileId, {
      ...reference,
      audioFileId,
      updatedAt: reference.updatedAt || new Date().toISOString()
    });
    if (!normalized) return null;

    writeJSON(keyFor(audioFileId), normalized, store);
    return normalized;
  },

  clear(audioFileId, storage) {
    if (!audioFileId) return;
    const store = resolveStorage(storage);
    if (!store) return;
    removeItem(keyFor(audioFileId), store);
  },

  keyFor
};
