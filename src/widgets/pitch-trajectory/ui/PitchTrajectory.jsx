import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Waves } from "lucide-react";
import {
  buildFrequencyTicks,
  buildTimeTicks,
  findPitchSegmentAtTime,
  frequencyToY,
  getFrequencyRange
} from "../../../entities/analysis";
import { formatCents, formatTime, formatTimePrecise } from "../../../shared/lib/format";

const DEFAULT_HEIGHT = 148;

function cssColor(element, name, fallback) {
  if (!element) return fallback;
  const value = getComputedStyle(element).getPropertyValue(name).trim();
  return value || fallback;
}

export function PitchTrajectory({
  segments = [],
  duration = 1,
  currentTime = 0,
  selectedId = null,
  height = DEFAULT_HEIGHT,
  emptyMessage = "No hay datos de frecuencia fundamental para este análisis.",
  onSeek,
  onSelect
}) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [hoverTime, setHoverTime] = useState(null);

  const safeDuration = Number(duration) > 0 ? Number(duration) : 1;
  const range = useMemo(() => getFrequencyRange(segments), [segments]);
  const frequencyTicks = useMemo(() => buildFrequencyTicks(range), [range]);
  const timeTicks = useMemo(() => buildTimeTicks(safeDuration, 6), [safeDuration]);
  const hoverSegment = useMemo(() => (
    hoverTime === null
      ? null
      : findPitchSegmentAtTime(segments, hoverTime, safeDuration * 0.012)
  ), [hoverTime, segments, safeDuration]);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;

    const update = () => setWidth(Math.max(0, element.clientWidth));
    update();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0) return;

    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);

    const context = canvas.getContext("2d");
    if (!context) return;

    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const borderColor = cssColor(canvas, "--border-soft", "#2a3341");
    const mutedColor = cssColor(canvas, "--muted-dim", "#909aad");
    const accentColor = cssColor(canvas, "--accent", "#8174f8");
    const accentStrong = cssColor(canvas, "--accent-strong", "#9589ff");
    const playheadColor = cssColor(canvas, "--text-strong", "#f2f5fa");

    context.lineWidth = 1;
    frequencyTicks.forEach((tick) => {
      const y = Math.round(frequencyToY(tick.frequency, range, height)) + 0.5;
      context.strokeStyle = borderColor;
      context.globalAlpha = 0.72;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    });

    timeTicks.forEach((tick) => {
      const x = Math.round(tick.ratio * width) + 0.5;
      context.strokeStyle = borderColor;
      context.globalAlpha = tick.ratio === 0 || tick.ratio === 1 ? 0.65 : 0.38;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, height);
      context.stroke();
    });

    context.globalAlpha = 1;
    context.lineCap = "round";
    context.lineJoin = "round";

    segments.forEach((segment) => {
      const start = Math.max(0, Math.min(safeDuration, segment.start));
      const end = Math.max(start, Math.min(safeDuration, segment.end));
      if (end <= start) return;

      const x1 = (start / safeDuration) * width;
      const x2 = (end / safeDuration) * width;
      const y = frequencyToY(segment.frequency, range, height);
      const selected = selectedId !== null && String(selectedId) === String(segment.id);
      const confidence = Number.isFinite(segment.confidence) ? segment.confidence : 0.7;

      context.beginPath();
      context.strokeStyle = selected ? accentStrong : accentColor;
      context.globalAlpha = selected ? 1 : 0.45 + confidence * 0.5;
      context.lineWidth = selected ? 3.2 : 2;
      if (selected) {
        context.shadowColor = accentStrong;
        context.shadowBlur = 7;
      }
      context.moveTo(x1, y);
      context.lineTo(x2, y);
      context.stroke();
      context.shadowBlur = 0;

      context.fillStyle = selected ? accentStrong : accentColor;
      context.globalAlpha = selected ? 1 : 0.72;
      [x1, x2].forEach((x) => {
        context.beginPath();
        context.arc(x, y, selected ? 2.4 : 1.7, 0, Math.PI * 2);
        context.fill();
      });
    });

    const playheadX = (Math.max(0, Math.min(currentTime, safeDuration)) / safeDuration) * width;
    context.globalAlpha = 1;
    context.strokeStyle = playheadColor;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(Math.round(playheadX) + 0.5, 0);
    context.lineTo(Math.round(playheadX) + 0.5, height);
    context.stroke();

    if (hoverTime !== null) {
      const hoverX = (Math.max(0, Math.min(hoverTime, safeDuration)) / safeDuration) * width;
      context.strokeStyle = mutedColor;
      context.globalAlpha = 0.5;
      context.setLineDash([3, 3]);
      context.beginPath();
      context.moveTo(Math.round(hoverX) + 0.5, 0);
      context.lineTo(Math.round(hoverX) + 0.5, height);
      context.stroke();
      context.setLineDash([]);
    }

    context.fillStyle = mutedColor;
    context.globalAlpha = 1;
  }, [
    width,
    height,
    segments,
    range,
    frequencyTicks,
    timeTicks,
    currentTime,
    hoverTime,
    selectedId,
    safeDuration
  ]);

  function timeFromPointerEvent(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.width > 0 ? Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)) : 0;
    return ratio * safeDuration;
  }

  function handlePointerDown(event) {
    const clickedTime = timeFromPointerEvent(event);
    onSeek?.(clickedTime);
    if (onSelect) {
      const hit = findPitchSegmentAtTime(segments, clickedTime, safeDuration * 0.012);
      if (hit) onSelect(hit.id);
    }
  }

  function handlePointerMove(event) {
    setHoverTime(timeFromPointerEvent(event));
  }

  const readoutText = hoverSegment
    ? `${hoverSegment.pitch} · ${hoverSegment.frequency.toFixed(1)} Hz${
        Number.isFinite(hoverSegment.cents) ? ` (${formatCents(hoverSegment.cents)} c)` : ""
      }`
    : hoverTime !== null
      ? formatTimePrecise(hoverTime)
      : "";

  return (
    <section className="pitch-panel" aria-label="Trayectoria de frecuencia fundamental">
      <div className="pitch-head">
        <div className="pitch-heading">
          <span className="pitch-title"><Activity size={14} /> Trayectoria F0</span>
          <span className="pitch-subtitle">Frecuencia fundamental por segmento</span>
        </div>
        <div className="pitch-head-actions">
          {readoutText && (
            <span className="pitch-readout mono" aria-live="off">{readoutText}</span>
          )}
          <span className="pitch-range mono">
            {range.min.toFixed(0)}–{range.max.toFixed(0)} Hz
          </span>
          <span className="tag-soft">Datos reales · por segmento</span>
        </div>
      </div>

      <div className="pitch-body">
        <div className="pitch-axis" aria-hidden="true">
          {frequencyTicks.map((tick) => (
            <span
              key={`${tick.label}-${tick.frequency}`}
              className="pitch-axis-label mono"
              style={{
                top: `${Math.max(7, Math.min(height - 7, frequencyToY(tick.frequency, range, height)))}px`
              }}
            >
              {tick.label}
            </span>
          ))}
        </div>

        <div className="pitch-canvas-wrap" ref={wrapRef} style={{ height }}>
          <canvas
            ref={canvasRef}
            className="pitch-canvas"
            style={{ height }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoverTime(null)}
            role="slider"
            tabIndex={0}
            aria-label="Trayectoria de frecuencia fundamental y posición temporal"
            aria-valuemin={0}
            aria-valuemax={Math.round(safeDuration)}
            aria-valuenow={Math.round(currentTime)}
            onKeyDown={(event) => {
              if (!onSeek) return;
              const step = Math.max(0.25, safeDuration / 40);
              if (event.key === "ArrowRight") onSeek(Math.min(safeDuration, currentTime + step));
              if (event.key === "ArrowLeft") onSeek(Math.max(0, currentTime - step));
            }}
          />

          {!segments.length && (
            <div className="pitch-empty">
              <Waves size={18} />
              <span>{emptyMessage}</span>
            </div>
          )}
        </div>
      </div>

      <div className="pitch-foot">
        <span className="mono">{formatTime(0)}</span>
        <span className="pitch-foot-note">
          Línea plana por nota: el backend entrega una F0 mediana por segmento, no una curva por frame.
        </span>
        <span className="mono">{formatTime(safeDuration)}</span>
      </div>
    </section>
  );
}
