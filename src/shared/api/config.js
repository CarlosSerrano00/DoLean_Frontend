const viteApiBaseUrl = import.meta.env?.VITE_API_BASE_URL || "";
const nodeApiBaseUrl = typeof process === "undefined"
  ? ""
  : process.env?.VITE_API_BASE_URL || "";

/**
 * Normaliza la URL del backend: sin barra final y sin el prefijo /api/v1,
 * porque los repositorios ya agregan "api/v1/...". Así nunca se duplica.
 */
export function normalizeApiBaseUrl(value = "") {
  let base = String(value).trim().replace(/\/+$/, "");
  while (/\/api\/v1$/i.test(base)) base = base.replace(/\/api\/v1$/i, "").replace(/\/+$/, "");
  return base;
}

export const API_BASE_URL = normalizeApiBaseUrl(viteApiBaseUrl || nodeApiBaseUrl);
