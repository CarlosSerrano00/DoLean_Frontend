import { midiToFrequency, midiToPitch } from "../../note/model/pitch.js";

export const DEFAULT_FREQUENCY_RANGE = Object.freeze({ min: 55, max: 2200 });

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function buildPitchSegments(notes = []) {
  if (!Array.isArray(notes)) return [];

  return notes
    .filter((note) => {
      const frequency = Number(note?.frequencyHz);
      const start = Number(note?.start);
      const end = Number(note?.end);
      return Number.isFinite(frequency) && frequency > 0
        && Number.isFinite(start) && Number.isFinite(end) && end > start;
    })
    .map((note) => ({
      id: note.id,
      pitch: note.pitch,
      frequency: Number(note.frequencyHz),
      cents: (
        note?.cents !== null
        && note?.cents !== undefined
        && note?.cents !== ""
        && Number.isFinite(Number(note.cents))
      ) ? Number(note.cents) : null,
      start: Number(note.start),
      end: Number(note.end),
      confidence: Number.isFinite(Number(note.confidence)) ? clamp(Number(note.confidence), 0, 1) : null
    }))
    .sort((left, right) => left.start - right.start || left.end - right.end);
}

export function findPitchSegmentAtTime(segments = [], time, toleranceSeconds = 0) {
  if (!Array.isArray(segments) || !segments.length) return null;
  const target = Number(time);
  if (!Number.isFinite(target)) return null;

  const exact = segments.find((segment) => target >= segment.start && target <= segment.end);
  if (exact) return exact;

  const tolerance = Math.max(0, Number(toleranceSeconds) || 0);
  if (tolerance <= 0) return null;

  let nearest = null;
  let nearestDistance = tolerance;
  for (const segment of segments) {
    const distance = target < segment.start ? segment.start - target : target - segment.end;
    if (distance <= nearestDistance) {
      nearest = segment;
      nearestDistance = distance;
    }
  }
  return nearest;
}

export function getFrequencyRange(segments = [], { paddingOctaves = 0.22 } = {}) {
  const frequencies = segments
    .map((segment) => Number(segment.frequency))
    .filter((frequency) => Number.isFinite(frequency) && frequency > 0);

  if (!frequencies.length) return { ...DEFAULT_FREQUENCY_RANGE };

  let min = Math.min(...frequencies);
  let max = Math.max(...frequencies);
  if (max / min < 1.01) {
    const ratio = Math.pow(2, 0.35);
    min /= ratio;
    max *= ratio;
  }

  const factor = Math.pow(2, paddingOctaves);
  return {
    min: Math.max(20, min / factor),
    max: Math.min(20000, max * factor)
  };
}

export function frequencyToRatio(frequency, range = DEFAULT_FREQUENCY_RANGE) {
  const value = Number(frequency);
  const min = Number(range.min);
  const max = Number(range.max);
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return 0;
  }
  return clamp(Math.log2(value / min) / Math.log2(max / min), 0, 1);
}

export function frequencyToY(frequency, range, height) {
  const safeHeight = Math.max(0, Number(height) || 0);
  return safeHeight * (1 - frequencyToRatio(frequency, range));
}

export function buildFrequencyTicks(range = DEFAULT_FREQUENCY_RANGE, { maxTicks = 7 } = {}) {
  const min = Number(range.min);
  const max = Number(range.max);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [];

  const noteTicks = [];
  for (let midi = 12; midi <= 120; midi += 12) {
    const frequency = midiToFrequency(midi);
    if (frequency >= min && frequency <= max) {
      noteTicks.push({ frequency, label: midiToPitch(midi) });
    }
  }

  if (noteTicks.length > maxTicks) {
    const stride = Math.ceil(noteTicks.length / maxTicks);
    return noteTicks.filter((tick, index) => index % stride === 0 || index === noteTicks.length - 1);
  }

  if (noteTicks.length >= 2) return noteTicks;

  return Array.from({ length: maxTicks }, (_, index) => {
    const ratio = index / Math.max(1, maxTicks - 1);
    const frequency = min * Math.pow(max / min, ratio);
    return {
      frequency,
      label: frequency >= 1000 ? `${(frequency / 1000).toFixed(1)}k` : `${Math.round(frequency)}`
    };
  });
}

export function buildTimeTicks(duration, count = 5) {
  const safeDuration = Number(duration);
  const safeCount = Math.max(2, Math.round(Number(count) || 5));
  if (!Number.isFinite(safeDuration) || safeDuration <= 0) return [];

  return Array.from({ length: safeCount }, (_, index) => {
    const time = (index / (safeCount - 1)) * safeDuration;
    return { time, ratio: time / safeDuration };
  });
}
