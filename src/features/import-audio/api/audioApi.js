import { API_BASE_URL } from "../../../shared/api/config.js";
import { getErrorMessage } from "../../../shared/api/errorMessage.js";
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  RequestTimeoutError,
  request
} from "../../../shared/api/httpClient.js";

const PROJECTS_PATH = "api/v1/projects";

export function uploadProjectAudio(projectId, file, accessToken, onProgress = () => {}) {
  if (!API_BASE_URL) {
    return Promise.reject(
      new Error("Configura VITE_API_BASE_URL antes de cargar audio al backend.")
    );
  }
  if (!accessToken) {
    return Promise.reject(new Error("La sesión expiró. Inicia sesión nuevamente para cargar audio."));
  }

  const baseUrl = API_BASE_URL.endsWith("/") ? API_BASE_URL : `${API_BASE_URL}/`;
  const url = new URL(
    `api/v1/projects/${encodeURIComponent(projectId)}/audio-files`,
    baseUrl
  );
  const body = new FormData();
  body.append("upload", file, file.name);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.timeout = 300_000;
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    xhr.addEventListener("load", () => {
      const contentType = xhr.getResponseHeader("content-type") || "";
      let payload = xhr.responseText;
      if (contentType.includes("application/json")) {
        try {
          payload = JSON.parse(xhr.responseText);
        } catch (error) {
          reject(new Error("El backend devolvió una respuesta de carga inválida.", { cause: error }));
          return;
        }
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        const error = new Error(getErrorMessage(payload, xhr.status));
        error.status = xhr.status;
        error.code = payload?.error?.code || xhr.getResponseHeader("x-error-code") || `http_${xhr.status}`;
        error.payload = payload;
        reject(error);
        return;
      }
      resolve(payload);
    });
    xhr.addEventListener("error", () => {
      reject(new Error("No fue posible conectar con el backend para cargar el audio."));
    });
    xhr.addEventListener("timeout", () => {
      reject(new Error("La carga de audio tardó demasiado. Comprueba tu conexión e inténtalo de nuevo."));
    });
    xhr.addEventListener("abort", () => reject(new Error("La carga de audio fue cancelada.")));
    xhr.send(body);
  });
}

export function listProjectAudio(projectId, accessToken, options = {}) {
  return request(`${PROJECTS_PATH}/${encodeURIComponent(projectId)}/audio-files?limit=100`, {
    accessToken,
    ...options
  });
}

/** GET /audio-files/{id}: metadatos actuales del audio. */
export function getAudioFile(audioFileId, accessToken, options = {}) {
  return request(`api/v1/audio-files/${encodeURIComponent(audioFileId)}`, { accessToken, ...options });
}

/** DELETE /audio-files/{id}: borra el original y su versión normalizada. */
export function deleteAudioFile(audioFileId, accessToken) {
  return request(`api/v1/audio-files/${encodeURIComponent(audioFileId)}`, {
    method: "DELETE",
    accessToken
  });
}

export async function downloadProjectAudio(
  audioFile,
  accessToken,
  { signal, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS } = {}
) {
  if (!API_BASE_URL) {
    throw new Error("Configura VITE_API_BASE_URL antes de descargar audio del backend.");
  }
  if (!accessToken) {
    throw new Error("La sesión expiró. Inicia sesión nuevamente para descargar audio.");
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError("timeoutMs debe ser un número positivo.");
  }

  const baseUrl = API_BASE_URL.endsWith("/") ? API_BASE_URL : `${API_BASE_URL}/`;
  const url = new URL(`api/v1/audio-files/${encodeURIComponent(audioFile.id)}/download`, baseUrl);
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener("abort", abortFromCaller, { once: true });
  }
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal
    });

    if (!response.ok) {
      const contentType = response.headers.get("content-type") || "";
      const payload = contentType.includes("application/json")
        ? await response.json()
        : await response.text();
      const error = new Error(getErrorMessage(payload, response.status));
      error.status = response.status;
      throw error;
    }

    const blob = await response.blob();
    return new File([blob], audioFile.original_filename, {
      type: audioFile.content_type || blob.type || "application/octet-stream"
    });
  } catch (error) {
    if (timedOut) throw new RequestTimeoutError(timeoutMs);
    if (signal?.aborted || error?.name === "AbortError") throw error;
    if (Number.isInteger(error?.status)) throw error;
    if (!response) {
      throw new Error("No fue posible conectar con el backend para descargar el audio.", {
        cause: error
      });
    }
    throw new Error("No fue posible leer el audio descargado.", { cause: error });
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}
