import { API_BASE_URL } from "../../../shared/api/config.js";
import { getErrorMessage } from "../../../shared/api/errorMessage.js";
import { request } from "../../../shared/api/httpClient.js";

const enc = (value) => encodeURIComponent(String(value));

/**
 * POST /audio-files/{id}/corrections → 202 { correction_request_id, job_id, status, status_url, worker_wake_url }
 * `payload` sale de buildCorrectionPayload: { analysis_id, edits | auto, strength, transition_ms,
 * retune_speed_ms, humanize, engine?, output_format }.
 */
export function requestCorrection(audioFileId, payload, accessToken) {
  if (!audioFileId) return Promise.reject(new Error("Selecciona un audio antes de corregir."));
  if (!payload?.analysis_id) return Promise.reject(new Error("Analiza el audio antes de solicitar la corrección."));
  const hasEdits = Array.isArray(payload.edits) && payload.edits.length > 0;
  if (!hasEdits && !payload.auto) {
    return Promise.reject(new Error("No hay notas con tono detectable para corregir."));
  }
  return request(`api/v1/audio-files/${enc(audioFileId)}/corrections`, {
    method: "POST",
    accessToken,
    timeoutMs: 70_000,
    body: JSON.stringify(payload)
  });
}

/** GET /corrections/engines → { default, available } */
export function listCorrectionEngines(accessToken, options = {}) {
  return request("api/v1/corrections/engines", { accessToken, timeoutMs: 70_000, ...options });
}

export const WORKER_WAKE_INTERVAL_MS = 20_000;

/**
 * ¿Toca volver a despertar al worker? Solo mientras el trabajo sigue pendiente y como
 * máximo una vez cada WORKER_WAKE_INTERVAL_MS.
 */
export function shouldWakeWorker(wakeUrl, jobStatus, lastWakeAt, now = Date.now()) {
  if (!wakeUrl || jobStatus !== "pending") return false;
  return lastWakeAt == null || now - lastWakeAt >= WORKER_WAKE_INTERVAL_MS;
}

/**
 * Despierta al worker gratuito de Render. Render no lo despierta con peticiones que salen de
 * la API (también alojada en Render), pero sí con las del navegador. La respuesta no se lee
 * (modo no-cors) y cualquier error se ignora: solo importa que la petición llegue.
 */
export function wakeWorker(wakeUrl) {
  if (!wakeUrl || typeof fetch !== "function") return;
  fetch(wakeUrl, { mode: "no-cors", cache: "no-store" }).catch(() => {});
}

/** GET /audio-files/{id}/versions → versiones corregidas, la más reciente primero. */
export function listCorrectedVersions(audioFileId, accessToken, options = {}) {
  return request(`api/v1/audio-files/${enc(audioFileId)}/versions?limit=20`, { accessToken, ...options });
}

/** GET /versions/{id} */
export function getCorrectedVersion(versionId, accessToken, options = {}) {
  return request(`api/v1/versions/${enc(versionId)}`, { accessToken, ...options });
}

/** GET /versions/{id}/download → File WAV */
export async function downloadCorrectedVersion(version, accessToken, { signal } = {}) {
  if (!API_BASE_URL) throw new Error("Configura VITE_API_BASE_URL antes de descargar audio.");
  const url = new URL(`api/v1/versions/${enc(version.id)}/download`, `${API_BASE_URL}/`);
  let response;
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new Error("No fue posible conectar con el backend para descargar la versión corregida.", { cause: error });
  }
  if (!response.ok) {
    const type = response.headers.get("content-type") || "";
    const payload = type.includes("application/json") ? await response.json() : await response.text();
    const error = new Error(getErrorMessage(payload, response.status));
    error.status = response.status;
    throw error;
  }
  const blob = await response.blob();
  return new File([blob], `corregido-${version.id}.wav`, { type: version.content_type || "audio/wav" });
}
