import { API_BASE_URL } from "./config.js";
import { getErrorCode, getErrorMessage, parseRetryAfter } from "./errorMessage.js";

export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

export class RequestTimeoutError extends Error {
  constructor(timeoutMs) {
    super(`La solicitud al backend excedió el límite de ${Math.ceil(timeoutMs / 1000)} segundos.`);
    this.name = "RequestTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

export class NetworkRequestError extends Error {
  constructor(message, cause) {
    super(message, { cause });
    this.name = "NetworkRequestError";
  }
}

function createAbortError() {
  const error = new Error("La solicitud fue cancelada.");
  error.name = "AbortError";
  return error;
}

export async function request(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("Configura VITE_API_BASE_URL antes de realizar solicitudes al backend.");
  }

  const baseUrl = API_BASE_URL.endsWith("/") ? API_BASE_URL : `${API_BASE_URL}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);
  const {
    accessToken,
    headers,
    signal,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    ...fetchOptions
  } = options;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError("timeoutMs debe ser un número positivo.");
  }

  const requestHeaders = new Headers(headers);
  if (accessToken) requestHeaders.set("Authorization", `Bearer ${accessToken}`);
  if (fetchOptions.body && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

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
      ...fetchOptions,
      headers: requestHeaders,
      signal: controller.signal
    });

    if (response.status === 204) return null;

    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const requestError = new Error(getErrorMessage(payload, response.status));
      requestError.status = response.status;
      requestError.payload = payload;
      requestError.code = getErrorCode(payload, response);
      requestError.details = payload?.error?.details ?? null;
      requestError.retryAfter = parseRetryAfter(response.headers.get("retry-after"));
      throw requestError;
    }

    return payload;
  } catch (error) {
    if (timedOut) throw new RequestTimeoutError(timeoutMs);
    if (signal?.aborted) throw createAbortError();
    if (error?.name === "AbortError") throw error;
    if (Number.isInteger(error?.status)) throw error;

    if (response) {
      throw new Error("El backend devolvió una respuesta que no se pudo leer.", { cause: error });
    }
    throw new NetworkRequestError(
      "No fue posible conectar con el servidor. Si estaba inactivo o reiniciándose puede tardar hasta un minuto: espera unos segundos e inténtalo de nuevo.",
      error
    );
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}
