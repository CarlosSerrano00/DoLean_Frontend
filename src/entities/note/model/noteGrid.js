export const TIMELINE_SECONDS = 20;
export const BAR_SECONDS = 2;
export const BEAT_SECONDS = 0.5;
export const SNAP_SECONDS = 0.05;

export function getBarCount(totalSeconds = TIMELINE_SECONDS, barSeconds = BAR_SECONDS) {
  const safeBarSeconds = Number(barSeconds) > 0 ? Number(barSeconds) : BAR_SECONDS;
  return Math.max(1, Math.ceil(totalSeconds / safeBarSeconds));
}

export function getBarMarks(totalSeconds = TIMELINE_SECONDS, barSeconds = BAR_SECONDS) {
  const safeDuration = Number(totalSeconds) > 0 ? Number(totalSeconds) : TIMELINE_SECONDS;
  const safeBarSeconds = Number(barSeconds) > 0 ? Number(barSeconds) : BAR_SECONDS;
  const count = getBarCount(safeDuration, safeBarSeconds);
  return Array.from({ length: count + 1 }, (_, index) => ({
    index: index + 1,
    time: index * safeBarSeconds,
    left: (Math.min(index * safeBarSeconds, safeDuration) / safeDuration) * 100
  }));
}
