import { pitchToFrequency } from "../../../entities/note/model/pitch.js";

export function getNoteFrequencyDisplay(note) {
  const measuredFrequency = Number(note?.frequencyHz);
  if (Number.isFinite(measuredFrequency) && measuredFrequency > 0) {
    return {
      frequencyHz: measuredFrequency,
      source: "measured",
      label: "Frecuencia detectada"
    };
  }

  const estimatedFrequency = pitchToFrequency(
    note?.pitch,
    Number.isFinite(note?.cents) ? note.cents : 0
  );
  if (Number.isFinite(estimatedFrequency) && estimatedFrequency > 0) {
    return {
      frequencyHz: estimatedFrequency,
      source: "estimated",
      label: "Frecuencia estimada"
    };
  }

  return {
    frequencyHz: null,
    source: "unavailable",
    label: "Frecuencia"
  };
}
