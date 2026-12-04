export function getErrorMessage(payload, status) {
  if (typeof payload === "object" && payload !== null) {
    if (typeof payload.error?.message === "string") return payload.error.message;
    if (typeof payload.detail === "string") return payload.detail;
    if (typeof payload.message === "string") return payload.message;
  }

  if (status === 401) return "El correo o la contraseña son incorrectos.";
  if (status === 409) return "Ya existe una cuenta con ese correo.";
  if (status === 422) return "Revisa los datos ingresados e inténtalo nuevamente.";
  if (status === 503) return "El servicio no está disponible. Intenta de nuevo en un momento.";
  return `La solicitud falló con el estado ${status}.`;
}

/**
 * Código estable del error: `error.code` del cuerpo o la cabecera `X-Error-Code`
 * (expuesta por CORS). Si no hay ninguno, `http_<status>` como hace el backend.
 */
export function getErrorCode(payload, response) {
  if (typeof payload?.error?.code === "string" && payload.error.code) return payload.error.code;
  const header = response?.headers?.get?.("x-error-code");
  if (header) return header;
  return response?.status ? `http_${response.status}` : "";
}

/** Retry-After en segundos (entero o fecha HTTP). `null` si no viene o no es válido. */
export function parseRetryAfter(value, now = Date.now()) {
  if (value === null || value === undefined || value === "") return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(value);
  if (Number.isFinite(date)) return Math.max(0, Math.ceil((date - now) / 1000));
  return null;
}

/** "12 min", "45 s", "1 h 5 min" */
export function formatWait(seconds) {
  const total = Math.max(0, Math.ceil(Number(seconds) || 0));
  if (total < 60) return `${total} s`;
  const minutes = Math.ceil(total / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}
