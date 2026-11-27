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
