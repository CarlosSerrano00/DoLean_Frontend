import { request } from "../../../shared/api/httpClient.js";

const AUDIO_FILES_PATH = "api/v1/audio-files";
const ANALYSES_PATH = "api/v1/analyses";
const JOBS_PATH = "api/v1/jobs";

function encoded(value) {
  return encodeURIComponent(String(value));
}

export function startAudioAnalysis(audioFileId, accessToken, options = {}) {
  if (!audioFileId) {
    return Promise.reject(new Error("Selecciona un archivo de audio antes de iniciar el análisis."));
  }

  return request(`${AUDIO_FILES_PATH}/${encoded(audioFileId)}/analyses`, {
    method: "POST",
    accessToken,
    ...options
  });
}

export function getAnalysis(analysisId, accessToken, options = {}) {
  if (!analysisId) {
    return Promise.reject(new Error("No hay un análisis para consultar."));
  }

  return request(`${ANALYSES_PATH}/${encoded(analysisId)}`, {
    accessToken,
    ...options
  });
}

export function getAnalysisJob(jobId, accessToken, options = {}) {
  if (!jobId) {
    return Promise.reject(new Error("No hay un trabajo de análisis para consultar."));
  }

  return request(`${JOBS_PATH}/${encoded(jobId)}`, {
    accessToken,
    ...options
  });
}

export function listAnalysisNotes(analysisId, accessToken, { limit = 500, offset = 0, ...options } = {}) {
  if (!analysisId) {
    return Promise.reject(new Error("No hay un análisis del que consultar notas."));
  }

  const query = new URLSearchParams({
    limit: String(Math.max(1, Math.min(500, Number(limit) || 500))),
    offset: String(Math.max(0, Number(offset) || 0))
  });

  return request(
    `${ANALYSES_PATH}/${encoded(analysisId)}/notes?${query.toString()}`,
    { accessToken, ...options }
  );
}

/**
 * GET /analyses/{id}/key → { detected, used, alternatives, margin, histogram, suggestions }.
 * scale: detected | chromatic | custom (con tonic y mode).
 */
export function getAnalysisKey(analysisId, accessToken, { scale = "detected", tonic, mode, ...options } = {}) {
  if (!analysisId) return Promise.reject(new Error("No hay un análisis del que consultar la tonalidad."));
  const query = new URLSearchParams({ scale });
  if (scale === "custom") {
    if (tonic) query.set("tonic", tonic);
    if (mode) query.set("mode", mode);
  }
  return request(`${ANALYSES_PATH}/${encoded(analysisId)}/key?${query.toString()}`, { accessToken, ...options });
}

/**
 * No hay un endpoint que liste los análisis de un audio: se busca el más reciente en
 * GET /users/me/progress (cada item trae audio_file_id y analysis_id). Devuelve null si no hay.
 */
export async function findLatestAnalysisForAudio(audioFileId, accessToken, options = {}) {
  if (!audioFileId || !accessToken) return null;
  const progress = await request(`api/v1/users/me/progress?limit=500`, { accessToken, ...options });
  const items = Array.isArray(progress?.items) ? progress.items : [];
  const matches = items
    .filter((item) => String(item?.audio_file_id) === String(audioFileId) && item?.analysis_id)
    .sort((a, b) => String(b.analyzed_at || "").localeCompare(String(a.analyzed_at || "")));
  return matches[0] ? { analysisId: String(matches[0].analysis_id), jobId: "", status: "completed" } : null;
}
