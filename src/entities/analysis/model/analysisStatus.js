export const ANALYSIS_STATUS = {
  NO_AUDIO: "no-audio",
  LOADING: "loading",
  IDLE: "idle",
  STARTING: "starting",
  PENDING: "pending",
  PROCESSING: "processing",
  COMPLETED: "completed",
  EMPTY: "empty",
  FAILED: "failed",
  ERROR: "error",
  INVALID: "invalid",
  TIMEOUT: "timeout",
  CONFLICT: "conflict",
  CANCELLED: "cancelled"
};

export const ANALYSIS_STATUS_LABELS = {
  [ANALYSIS_STATUS.NO_AUDIO]: "Sin audio",
  [ANALYSIS_STATUS.LOADING]: "Consultando análisis…",
  [ANALYSIS_STATUS.IDLE]: "Sin analizar",
  [ANALYSIS_STATUS.STARTING]: "Iniciando análisis…",
  [ANALYSIS_STATUS.PENDING]: "Análisis en cola",
  [ANALYSIS_STATUS.PROCESSING]: "Procesando audio…",
  [ANALYSIS_STATUS.COMPLETED]: "Análisis completado",
  [ANALYSIS_STATUS.EMPTY]: "Análisis sin notas",
  [ANALYSIS_STATUS.FAILED]: "El análisis falló",
  [ANALYSIS_STATUS.ERROR]: "Error de comunicación",
  [ANALYSIS_STATUS.INVALID]: "Respuesta inválida",
  [ANALYSIS_STATUS.TIMEOUT]: "Tiempo de espera agotado",
  [ANALYSIS_STATUS.CONFLICT]: "Análisis ya en ejecución",
  [ANALYSIS_STATUS.CANCELLED]: "Consulta cancelada"
};

export const ANALYSIS_BUSY_STATUSES = new Set([
  ANALYSIS_STATUS.LOADING,
  ANALYSIS_STATUS.STARTING,
  ANALYSIS_STATUS.PENDING,
  ANALYSIS_STATUS.PROCESSING
]);

export const ANALYSIS_ERROR_STATUSES = new Set([
  ANALYSIS_STATUS.FAILED,
  ANALYSIS_STATUS.ERROR,
  ANALYSIS_STATUS.INVALID,
  ANALYSIS_STATUS.TIMEOUT,
  ANALYSIS_STATUS.CONFLICT
]);

const BACKEND_STATUSES = new Set([
  ANALYSIS_STATUS.PENDING,
  ANALYSIS_STATUS.PROCESSING,
  ANALYSIS_STATUS.COMPLETED,
  ANALYSIS_STATUS.FAILED
]);

export function normalizeAnalysisStatus(value) {
  const status = String(value || "").trim().toLowerCase();
  return BACKEND_STATUSES.has(status) ? status : ANALYSIS_STATUS.INVALID;
}

export function isAnalysisBusy(status) {
  return ANALYSIS_BUSY_STATUSES.has(status);
}

export function isAnalysisError(status) {
  return ANALYSIS_ERROR_STATUSES.has(status);
}

export function getAnalysisStatusLabel(status) {
  return ANALYSIS_STATUS_LABELS[status] || "Estado desconocido";
}
