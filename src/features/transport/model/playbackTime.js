export function advancePlaybackTime(currentTime, frameTime, previousFrameTime, duration) {
  const delta = previousFrameTime === null
    ? 0
    : Math.max(0, frameTime - previousFrameTime) / 1000;
  return Math.min(duration, currentTime + delta);
}
