import { normalizeCorrectionSettings } from "./correctionSettings.js";

const SETTINGS_KEY = "dolean_correction_settings";
const META_KEY = "dolean_correction_meta";
const MAX_META = 200;

function storage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function read(key, fallback) {
  try {
    const raw = storage()?.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    storage()?.setItem(key, JSON.stringify(value));
  } catch {
    // Almacenamiento lleno o bloqueado: los ajustes solo duran esta sesión.
  }
}

/** Últimos ajustes de corrección que usó el usuario. */
export function loadCorrectionSettings() {
  return normalizeCorrectionSettings(read(SETTINGS_KEY, {}));
}

export function saveCorrectionSettings(settings) {
  write(SETTINGS_KEY, normalizeCorrectionSettings(settings));
}

/**
 * El backend no devuelve con qué ajustes se generó cada versión: se recuerdan aquí por
 * correction_request_id para rotular la lista de versiones.
 */
export function rememberCorrection(correctionRequestId, label) {
  if (!correctionRequestId) return;
  const meta = read(META_KEY, {});
  meta[correctionRequestId] = { label, at: Date.now() };
  const entries = Object.entries(meta).sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0)).slice(0, MAX_META);
  write(META_KEY, Object.fromEntries(entries));
}

export function correctionLabel(correctionRequestId) {
  if (!correctionRequestId) return "";
  return read(META_KEY, {})[correctionRequestId]?.label || "";
}
