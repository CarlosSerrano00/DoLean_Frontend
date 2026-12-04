import { useEffect, useRef, useState } from "react";
import { clamp, formatCents, formatTime, roundTo } from "../../../shared/lib/format";
import { SNAP_SECONDS, getBarMarks } from "../../../entities/note";
import { isBlackKey } from "../../../entities/note";

export function PianoRoll({
  notes = [],
  pitchRows = [],
  selectedId,
  tool,
  totalDuration,
  currentTime,
  readOnly = false,
  emptyMessage = "",
  onSelect,
  onClearSelection,
  onSeek,
  onEditStart,
  onEditEnd,
  onPreviewNote,
  onCommitNote,
  onSplitNoteAt,
  onDeleteNote
}) {
  const gridRef = useRef(null);
  const dragRef = useRef(null);
  const callbacksRef = useRef(null);
  const [draggingId, setDraggingId] = useState(null);
  const [hoverTime, setHoverTime] = useState(null);
  const safeDuration = Math.max(0.1, Number(totalDuration) || 0.1);

  callbacksRef.current = { onEditStart, onEditEnd, onPreviewNote, onSplitNoteAt };

  useEffect(() => {
    if (draggingId === null) return undefined;

    function handlePointerMove(event) {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;

      if (!drag.edited) {
        drag.edited = true;
        callbacksRef.current.onEditStart();
      }

      if (drag.mode === "resize") {
        const delta = (dx / drag.width) * drag.duration;
        const nextDuration = clamp(
          drag.original.duration + delta,
          0.2,
          drag.duration - drag.original.start
        );
        callbacksRef.current.onPreviewNote(drag.noteId, {
          duration: roundTo(nextDuration, SNAP_SECONDS)
        });
        return;
      }

      const deltaTime = (dx / drag.width) * drag.duration;
      const nextStart = clamp(
        drag.original.start + deltaTime,
        0,
        drag.duration - drag.original.duration
      );
      const rowDelta = Math.round(dy / drag.rowHeight);
      const nextRow = clamp(drag.original.row + rowDelta, 0, drag.pitchRows.length - 1);
      callbacksRef.current.onPreviewNote(drag.noteId, {
        start: roundTo(nextStart, SNAP_SECONDS),
        row: nextRow,
        pitch: drag.pitchRows[nextRow]
      });
    }

    function finishDrag() {
      const wasEditing = Boolean(dragRef.current?.edited);
      dragRef.current = null;
      setDraggingId(null);
      if (wasEditing) callbacksRef.current.onEditEnd?.();
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
    };
  }, [draggingId]);

  function timeFromClientX(clientX, element) {
    const rect = element.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    return ratio * safeDuration;
  }

  function handleGridPointerDown(event) {
    if (event.target.closest?.(".note-block")) return;
    onClearSelection?.();
    onSeek?.(timeFromClientX(event.clientX, event.currentTarget));
    setHoverTime(null);
  }

  function handleRulerPointerDown(event) {
    onSeek?.(timeFromClientX(event.clientX, event.currentTarget));
  }

  function handlePointerMoveOnGrid(event) {
    if (dragRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    setHoverTime(ratio * safeDuration);
  }

  function beginInteraction(event, note, mode) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    onSelect?.(note.id);

    if (readOnly) return;

    if (tool === "split") {
      onSplitNoteAt?.(note.id, timeFromClientX(event.clientX, gridRef.current));
      return;
    }

    if (tool === "select" && mode !== "resize") return;

    const grid = gridRef.current;
    if (!grid) return;
    const rect = grid.getBoundingClientRect();
    dragRef.current = {
      noteId: note.id,
      mode: tool === "resize" ? "resize" : mode,
      startX: event.clientX,
      startY: event.clientY,
      original: { ...note },
      width: rect.width,
      rowHeight: rect.height / Math.max(1, pitchRows.length),
      duration: safeDuration,
      pitchRows,
      edited: false
    };
    setDraggingId(note.id);
  }

  function handleNoteKeyDown(event, note) {
    const maxStart = Math.max(0, safeDuration - note.duration);
    if (readOnly) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onSelect?.(note.id);
      }
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onDeleteNote?.(note.id);
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      onCommitNote?.(note.id, {
        start: roundTo(clamp(note.start + direction * 0.1, 0, maxStart), SNAP_SECONDS)
      });
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const direction = event.key === "ArrowUp" ? -1 : 1;
      const row = clamp(note.row + direction, 0, Math.max(0, pitchRows.length - 1));
      onCommitNote?.(note.id, { row, pitch: pitchRows[row] });
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect?.(note.id);
    }
  }

  const barSeconds = safeDuration > 60 ? 10 : safeDuration > 30 ? 5 : 2;
  const marks = getBarMarks(safeDuration, barSeconds);

  return (
    <div
      className={`piano-roll ${readOnly ? "is-readonly" : ""}`}
      style={{ "--rows": Math.max(1, pitchRows.length) }}
    >
      <div className="roll-ruler-row">
        <div className="ruler-corner">
          <span>{barSeconds === 2 ? "COMPÁS" : "TIEMPO"}</span>
          <span className="mono">{barSeconds === 2 ? "4/4" : `${barSeconds} s`}</span>
        </div>
        <div
          className="ruler-track"
          onPointerDown={handleRulerPointerDown}
          role="slider"
          aria-label="Posición temporal"
          aria-valuemin={0}
          aria-valuemax={Math.round(safeDuration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") onSeek?.(clamp(currentTime + 0.5, 0, safeDuration));
            if (event.key === "ArrowLeft") onSeek?.(clamp(currentTime - 0.5, 0, safeDuration));
          }}
        >
          {marks.map((mark) => (
            <span
              key={mark.index}
              className={`ruler-mark ${mark.left >= 99.9 ? "at-end" : ""}`}
              style={{ left: `${mark.left}%` }}
            >
              <strong>{mark.index}</strong>
              <small className="mono">{formatTime(mark.time)}</small>
            </span>
          ))}
          {hoverTime !== null && (
            <span className="ruler-hover-time mono" style={{ left: `${(hoverTime / safeDuration) * 100}%` }}>
              {formatTime(hoverTime)}
            </span>
          )}
          <span
            className="ruler-playhead"
            style={{ left: `${(currentTime / safeDuration) * 100}%` }}
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="roll-body">
        <div className="piano-keys" aria-hidden="true">
          {pitchRows.map((pitch) => (
            <div
              key={pitch}
              className={`piano-key ${isBlackKey(pitch) ? "is-black" : "is-white"} ${
                pitch.startsWith("C") ? "is-c" : ""
              }`}
            >
              <span>{pitch}</span>
            </div>
          ))}
        </div>

        <div
          className="roll-grid"
          ref={gridRef}
          onPointerDown={handleGridPointerDown}
          onPointerMove={handlePointerMoveOnGrid}
          onPointerLeave={() => setHoverTime(null)}
        >
          <div className="piano-rows" aria-hidden="true">
            {pitchRows.map((pitch) => (
              <div key={pitch} className={`piano-row ${isBlackKey(pitch) ? "is-black" : ""}`} />
            ))}
          </div>
          <div className="grid-lines" aria-hidden="true" />

          {notes.map((note) => {
            const centsText = Number.isFinite(note.cents)
              ? `${formatCents(note.cents)} cents`
              : "cents sin dato";
            const frequencyText = Number.isFinite(note.frequencyHz)
              ? ` · ${note.frequencyHz.toFixed(2)} Hz`
              : "";
            const end = Number.isFinite(note.end) ? note.end : note.start + note.duration;
            const hasCents = Number.isFinite(note.cents);
            const absCents = hasCents ? Math.abs(note.cents) : null;
            const tone = absCents === null ? "unknown" : absCents <= 10 ? "great" : absCents <= 20 ? "good" : absCents <= 35 ? "fair" : "poor";

            return (
              <div
                key={note.id}
                className={`note-block ${selectedId === note.id ? "note-selected" : ""} ${
                  note.corrected ? "note-corrected" : ""
                } ${draggingId === note.id ? "is-dragging" : ""} ${
                  readOnly ? "is-readonly" : ""
                } tone-${note.corrected ? "great" : tone}`}
                role="button"
                tabIndex={0}
                aria-pressed={selectedId === note.id}
                aria-label={`${note.pitch}, ${formatTime(note.start)} a ${formatTime(end)}${frequencyText}`}
                style={{
                  top: `calc(${note.row} * var(--row-h))`,
                  left: `${(note.start / safeDuration) * 100}%`,
                  width: `${(note.duration / safeDuration) * 100}%`
                }}
                onPointerDown={(event) => beginInteraction(event, note, "move")}
                onKeyDown={(event) => handleNoteKeyDown(event, note)}
                onFocus={() => onSelect?.(note.id)}
                title={`${note.pitch} · ${centsText}${frequencyText} · ${formatTime(note.start)}–${formatTime(end)}`}
              >
                {hasCents && !note.corrected && (
                  // Altura real (detected_midi): la fila es el semitono más cercano y la
                  // línea marca cuánto se desvía, en fracción de fila (100 cents = 1 fila).
                  <span
                    className="note-real-pitch"
                    aria-hidden="true"
                    style={{ top: `calc(50% - ${(Math.max(-50, Math.min(50, note.cents)) / 100).toFixed(3)} * var(--row-h))` }}
                  />
                )}
                <span className="note-pitch">{note.pitch}</span>
                <span className={`note-cents mono ${note.corrected ? "is-clean" : ""}`}>
                  {Number.isFinite(note.cents) ? formatCents(note.cents) : "—"}
                </span>
                <span className="sr-only">
                  {" "}{centsText} · {note.duration.toFixed(2)} segundos
                </span>
                {!readOnly && (
                  <span
                    className="note-resize-handle"
                    onPointerDown={(event) => beginInteraction(event, note, "resize")}
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}

          {!notes.length && emptyMessage && (
            <div className="piano-roll-empty" role="status">{emptyMessage}</div>
          )}

          <span
            className="roll-playhead"
            style={{ left: `${(currentTime / safeDuration) * 100}%` }}
            aria-hidden="true"
          >
            <i />
          </span>

          {hoverTime !== null && (
            <span
              className="roll-hover-line"
              style={{ left: `${(hoverTime / safeDuration) * 100}%` }}
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </div>
  );
}
