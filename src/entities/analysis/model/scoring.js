/** Utilidades de presentación para puntuación, tonalidad y notas (notación de solfeo). */

const SOLFEO = {
  C: "Do", "C#": "Do#", Db: "Re♭", D: "Re", "D#": "Re#", Eb: "Mi♭", E: "Mi", F: "Fa", "F#": "Fa#",
  Gb: "Sol♭", G: "Sol", "G#": "Sol#", Ab: "La♭", A: "La", "A#": "La#", Bb: "Si♭", B: "Si"
};

/** "F#4" → "Fa#4"; "C" → "Do". Deja intacto lo que no reconoce. */
export function noteNameToSolfeo(name) {
  if (typeof name !== "string") return "";
  return name.replace(/^([A-G](?:#|b)?)/, (match) => SOLFEO[match] || match);
}

/** Color por |desvío|: ≤10 verde, ≤20 verde claro, ≤35 naranja, resto rojo. */
export function centsTone(cents) {
  const value = Math.abs(Number(cents));
  if (!Number.isFinite(value)) return "unknown";
  if (value <= 10) return "great";
  if (value <= 20) return "good";
  if (value <= 35) return "fair";
  return "poor";
}

/** Tono visual de la puntuación 0–100 (mismos cortes que score_label). */
export function scoreTone(score) {
  const value = Number(score);
  if (!Number.isFinite(value)) return "unknown";
  if (value >= 90) return "great";
  if (value >= 75) return "good";
  if (value >= 60) return "ok";
  if (value >= 40) return "fair";
  return "poor";
}
