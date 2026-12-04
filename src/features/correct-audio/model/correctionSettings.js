/**
 * Ajustes de la corrección que acepta POST /audio-files/{id}/corrections.
 * Rangos del backend: strength 0–1, transition_ms 0–300, retune_speed_ms null | 0–1000,
 * humanize 0–1, engine psola (predeterminado) | praat | world.
 */

export const ENGINE_INFO = {
  psola: { label: "PSOLA", hint: "Fluido y natural; el más rápido." },
  praat: { label: "Praat", hint: "Alternativa basada en Praat; más lenta." },
  world: { label: "WORLD", hint: "Vocoder WORLD; experimental." }
};

/** Velocidad de corrección: null = natural (solo el desvío medio de cada nota). */
export const RETUNE_PRESETS = [
  { id: "natural", label: "Natural", value: null, hint: "Mueve cada nota entera; conserva vibrato y deslizamientos." },
  { id: "suave", label: "Suave", value: 200, hint: "Corrige la deriva lenta y conserva el vibrato." },
  { id: "media", label: "Media", value: 80, hint: "Más firme; el vibrato se atenúa un poco." },
  { id: "robot", label: "Efecto Auto-Tune", value: 0, hint: "Fija la altura al instante (sonido robótico a propósito)." }
];

export const SCALE_OPTIONS = [
  { id: "detected", label: "Tonalidad detectada" },
  { id: "chromatic", label: "Cromática (semitono más cercano)" },
  { id: "custom", label: "Elegir tonalidad" }
];

export const TONICS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const DEFAULT_CORRECTION_SETTINGS = {
  mode: "auto", // "auto" (escala) | "manual" (notas del piano roll)
  scale: "detected",
  tonic: "C",
  keyMode: "major",
  minShiftCents: 10,
  strength: 1,
  transitionMs: 60,
  retunePreset: "natural",
  humanize: 0,
  engine: "" // "" = el predeterminado del servidor
};

const clampNumber = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
};

export function retuneValue(presetId) {
  const preset = RETUNE_PRESETS.find((item) => item.id === presetId);
  return preset ? preset.value : null;
}

/** Normaliza ajustes guardados (localStorage) a rangos válidos. */
export function normalizeCorrectionSettings(raw = {}) {
  const base = { ...DEFAULT_CORRECTION_SETTINGS, ...(raw && typeof raw === "object" ? raw : {}) };
  return {
    mode: base.mode === "manual" ? "manual" : "auto",
    scale: SCALE_OPTIONS.some((item) => item.id === base.scale) ? base.scale : "detected",
    tonic: TONICS.includes(base.tonic) ? base.tonic : "C",
    keyMode: base.keyMode === "minor" ? "minor" : "major",
    minShiftCents: clampNumber(base.minShiftCents, 0, 100, 10),
    strength: clampNumber(base.strength, 0, 1, 1),
    transitionMs: Math.round(clampNumber(base.transitionMs, 0, 300, 60)),
    retunePreset: RETUNE_PRESETS.some((item) => item.id === base.retunePreset) ? base.retunePreset : "natural",
    humanize: clampNumber(base.humanize, 0, 1, 0),
    engine: Object.hasOwn(ENGINE_INFO, base.engine) ? base.engine : ""
  };
}

/**
 * Cuerpo de POST /corrections. Con `mode: "manual"` usa `edits`; con `auto`, la escala.
 * Nunca envía ambos. `engine` solo se envía si el usuario eligió uno distinto del predeterminado.
 */
export function buildCorrectionPayload({ analysisId, settings, edits = [], defaultEngine = "psola" }) {
  const s = normalizeCorrectionSettings(settings);
  const payload = {
    analysis_id: analysisId,
    strength: Math.round(s.strength * 100) / 100,
    transition_ms: s.transitionMs,
    retune_speed_ms: retuneValue(s.retunePreset),
    humanize: Math.round(s.humanize * 100) / 100,
    output_format: "wav"
  };
  if (s.mode === "manual") {
    payload.edits = edits;
  } else {
    const auto = { scale: s.scale, min_shift_cents: s.minShiftCents };
    if (s.scale === "custom") {
      auto.tonic = s.tonic;
      auto.mode = s.keyMode;
    }
    payload.auto = auto;
  }
  if (s.engine && s.engine !== defaultEngine) payload.engine = s.engine;
  return payload;
}

/** Resumen legible de una corrección para la lista de versiones. */
export function describeCorrection(settings) {
  const s = normalizeCorrectionSettings(settings);
  const parts = [];
  if (s.mode === "manual") parts.push("Manual");
  else if (s.scale === "custom") parts.push(`Auto · ${s.tonic} ${s.keyMode === "minor" ? "menor" : "mayor"}`);
  else parts.push(s.scale === "chromatic" ? "Auto · cromática" : "Auto · tonalidad detectada");
  parts.push(`intensidad ${Math.round(s.strength * 100)} %`);
  const preset = RETUNE_PRESETS.find((item) => item.id === s.retunePreset);
  if (preset && preset.id !== "natural") parts.push(preset.label.toLowerCase());
  if (s.humanize > 0) parts.push(`humanizar ${Math.round(s.humanize * 100)} %`);
  if (s.engine) parts.push(ENGINE_INFO[s.engine].label);
  return parts.join(" · ");
}

/** Estimación orientativa del tiempo de proceso (plan gratuito) para el mensaje de espera. */
/** "Error final: 2,6 c" a partir de version.quality (verificación del servidor), o "". */
export function describeQuality(quality) {
  const value = Number(quality?.mean_abs_to_target_cents ?? quality?.mean_abs_error_cents);
  if (!quality || !Number.isFinite(value)) return "";
  return `error final ${value.toFixed(1).replace(".", ",")} c`;
}

export function estimateCorrectionSeconds(durationSeconds, engine = "psola") {
  const duration = Math.max(1, Number(durationSeconds) || 30);
  const perSecond = engine === "praat" ? 0.6 : engine === "world" ? 0.5 : 0.5;
  return Math.round(8 + duration * perSecond);
}
