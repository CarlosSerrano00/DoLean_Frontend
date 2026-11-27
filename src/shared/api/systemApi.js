import { request } from "./httpClient.js";

/** GET /api/v1/health: la API responde. */
export function getApiHealth(options = {}) {
  return request("api/v1/health", { timeoutMs: 70_000, ...options });
}

/**
 * GET /api/v1/ready: estado de PostgreSQL, Redis y almacenamiento.
 * Devuelve el cuerpo también cuando el backend responde 503 (no listo).
 */
export async function getApiReadiness(options = {}) {
  try {
    return await request("api/v1/ready", { timeoutMs: 70_000, ...options });
  } catch (error) {
    if (error?.status === 503 && error.payload && typeof error.payload === "object") return error.payload;
    throw error;
  }
}
