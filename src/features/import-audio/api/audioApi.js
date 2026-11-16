import { API_BASE_URL } from "../../../shared/api/config";
import { getErrorMessage } from "../../../shared/api/errorMessage";
import { request } from "../../../shared/api/httpClient";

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
        reject(new Error(getErrorMessage(payload, xhr.status)));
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

export function listProjectAudio(projectId, accessToken) {
  return request(`${PROJECTS_PATH}/${encodeURIComponent(projectId)}/audio-files?limit=100`, {
    accessToken
  });
}

export async function downloadProjectAudio(audioFile, accessToken) {
  if (!API_BASE_URL) {
    throw new Error("Configura VITE_API_BASE_URL antes de descargar audio del backend.");
  }
  if (!accessToken) {
    throw new Error("La sesión expiró. Inicia sesión nuevamente para descargar audio.");
  }

  const baseUrl = API_BASE_URL.endsWith("/") ? API_BASE_URL : `${API_BASE_URL}/`;
  const url = new URL(`api/v1/audio-files/${encodeURIComponent(audioFile.id)}/download`, baseUrl);
  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
  } catch (error) {
    throw new Error("No fue posible conectar con el backend para descargar el audio.", {
      cause: error
    });
  }

  if (!response.ok) {
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json()
      : await response.text();
    throw new Error(getErrorMessage(payload, response.status));
  }

  const blob = await response.blob();
  return new File([blob], audioFile.original_filename, {
    type: audioFile.content_type || blob.type || "application/octet-stream"
  });
}
