"use client";

import { useRef, useState } from "react";
import { clamp, formatDuration } from "@/lib/shared/format";

type Props = {
  duration: number;
  start: number;
  end: number;
  currentTime: number;
  minDuration: number;
  maxDuration: number;
  disabled?: boolean;
  onRange: (start: number, end: number) => void;
  onSeek: (time: number) => void;
};

type DragMode = "start" | "end" | "move" | "seek";

type DragState = {
  mode: DragMode;
  pointerId: number;
  baseTime: number;
  baseStart: number;
  baseEnd: number;
};

export function Timeline({
  duration,
  start,
  end,
  currentTime,
  minDuration,
  maxDuration,
  disabled = false,
  onRange,
  onSeek,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [dragging, setDragging] = useState(false);

  const safeDuration = Math.max(duration, 0.1);
  const startPct = clamp((start / safeDuration) * 100, 0, 100);
  const endPct = clamp((end / safeDuration) * 100, 0, 100);
  const playPct = clamp((currentTime / safeDuration) * 100, 0, 100);

  function timeFromEvent(clientX: number): number {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return clamp((clientX - rect.left) / rect.width, 0, 1) * safeDuration;
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled || !trackRef.current) return;

    const rect = trackRef.current.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const time = timeFromEvent(event.clientX);
    const startPx = (start / safeDuration) * rect.width;
    const endPx = (end / safeDuration) * rect.width;

    let mode: DragMode;
    if (Math.abs(x - startPx) <= 18) mode = "start";
    else if (Math.abs(x - endPx) <= 18) mode = "end";
    else if (x > startPx && x < endPx) mode = "move";
    else mode = "seek";

    trackRef.current.setPointerCapture(event.pointerId);
    dragRef.current = {
      mode,
      pointerId: event.pointerId,
      baseTime: time,
      baseStart: start,
      baseEnd: end,
    };
    setDragging(true);
    if (mode === "seek") onSeek(time);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const time = timeFromEvent(event.clientX);

    if (drag.mode === "seek") {
      onSeek(time);
      return;
    }

    if (drag.mode === "start") {
      let nextStart = time;
      const lower = Math.max(0, end - maxDuration);
      const upper = end - minDuration;
      nextStart = clamp(nextStart, lower, Math.max(lower, upper));
      onRange(nextStart, end);
      return;
    }

    if (drag.mode === "end") {
      let nextEnd = time;
      const lower = start + minDuration;
      const upper = Math.min(safeDuration, start + maxDuration);
      nextEnd = clamp(nextEnd, lower, Math.max(lower, upper));
      onRange(start, nextEnd);
      return;
    }

    const span = drag.baseEnd - drag.baseStart;
    const delta = time - drag.baseTime;
    const maxStart = Math.max(0, safeDuration - span);
    const nextStart = clamp(drag.baseStart + delta, 0, maxStart);
    onRange(nextStart, Math.min(safeDuration, nextStart + span));
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    try {
      trackRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // el puntero ya se liberó
    }
  }

  function adjustEdge(edge: "start" | "end", delta: number) {
    if (disabled) return;
    if (edge === "start") {
      const lower = Math.max(0, end - maxDuration);
      const upper = end - minDuration;
      onRange(clamp(start + delta, lower, Math.max(lower, upper)), end);
    } else {
      const lower = start + minDuration;
      const upper = Math.min(safeDuration, start + maxDuration);
      onRange(start, clamp(end + delta, lower, Math.max(lower, upper)));
    }
  }

  function onKeyDown(edge: "start" | "end", event: React.KeyboardEvent) {
    const step = event.shiftKey ? 1 : 0.1;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      adjustEdge(edge, -step);
    } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      adjustEdge(edge, step);
    }
  }

  const ticks = Array.from({ length: 5 }, (_, index) => {
    const time = (safeDuration / 4) * index;
    return { time, label: formatDuration(time) };
  });

  return (
    <div
      className={`timeline${dragging ? " is-dragging" : ""}${
        disabled ? " is-disabled" : ""
      }`}
    >
      <div className="timeline-labels" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick.time}>{tick.label}</span>
        ))}
      </div>

      <div
        ref={trackRef}
        className="timeline-track"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        role="presentation"
      >
        <div className="timeline-grid" aria-hidden="true" />
        <div
          className="timeline-shade"
          style={{ left: `${endPct}%`, right: 0 }}
          aria-hidden="true"
        />
        <div
          className="timeline-shade"
          style={{ left: 0, right: `${100 - startPct}%` }}
          aria-hidden="true"
        />

        <div
          className="timeline-selection"
          style={{ left: `${startPct}%`, width: `${Math.max(endPct - startPct, 1)}%` }}
        >
          <div
            className="timeline-handle timeline-handle-start"
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label="Inicio del recorte"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, Math.round(end - minDuration))}
            aria-valuenow={Number(start.toFixed(1))}
            aria-valuetext={`${formatDuration(start, true)} segundos`}
            onKeyDown={(event) => onKeyDown("start", event)}
            title="Arrastra o usa las flechas para ajustar el inicio"
          >
            <span className="timeline-grip" />
          </div>
          <div
            className="timeline-handle timeline-handle-end"
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label="Fin del recorte"
            aria-valuemin={Math.round(start + minDuration)}
            aria-valuemax={Math.round(Math.min(safeDuration, start + maxDuration))}
            aria-valuenow={Number(end.toFixed(1))}
            aria-valuetext={`${formatDuration(end, true)} segundos`}
            onKeyDown={(event) => onKeyDown("end", event)}
            title="Arrastra o usa las flechas para ajustar el final"
          >
            <span className="timeline-grip" />
          </div>
        </div>

        <div
          className="timeline-playhead"
          style={{ left: `${playPct}%` }}
          aria-hidden="true"
        />
      </div>

      <div className="timeline-meta">
        <span className="timeline-range">
          {formatDuration(start, true)} <span>→</span> {formatDuration(end, true)}
        </span>
        <span className="timeline-hint">
          Arrastra los bordes · máximo {maxDuration} s
        </span>
      </div>
    </div>
  );
}
