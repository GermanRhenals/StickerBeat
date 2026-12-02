"use client";

import { useEffect, useRef, useState } from "react";
import type { CropMode, PublicAsset } from "@/lib/shared/types";
import {
  MAX_SOUND_STICKER_DURATION,
  MAX_STICKER_DURATION,
  MIN_SELECTION,
} from "@/lib/shared/constants";
import { apiUrl } from "@/lib/client/api";
import { clamp, formatDuration } from "@/lib/shared/format";
import { Timeline } from "./timeline";
import {
  IconAlert,
  IconArrowLeft,
  IconCheck,
  IconFilm,
  IconGrid,
  IconMusic,
  IconPause,
  IconPlay,
  IconScissors,
  IconSpinner,
  IconVolume,
  IconVolumeOff,
} from "./icons";

export type EditorOptions = {
  focusX: number;
  focusY: number;
  mode: CropMode;
  fps: number;
};

export type Trim = { start: number; end: number };

type Props = {
  asset: PublicAsset;
  trim: Trim;
  onTrim: (trim: Trim) => void;
  options: EditorOptions;
  onOptions: (options: EditorOptions) => void;
  exporting: boolean;
  error: { message: string; hint?: string; code?: string } | null;
  onExport: () => void;
  onBack: () => void;
};

const FPS_OPTIONS = [10, 12, 15, 20];
const FOCUS_POINTS = [0, 0.5, 1];

const EXPORT_MESSAGES = [
  "Cortando el fragmento…",
  "Comprimiendo el sticker WebP…",
  "Preparando la fuente para sticker con sonido…",
  "Generando el clip con sonido…",
  "Creando el GIF…",
  "Casi listo…",
];

export function Editor({
  asset,
  trim,
  onTrim,
  options,
  onOptions,
  exporting,
  error,
  onExport,
  onBack,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [current, setCurrent] = useState(trim.start);
  const [elapsed, setElapsed] = useState(0);

  const duration = Math.max(asset.duration, 0.5);
  const maxDuration = Math.min(MAX_STICKER_DURATION, duration);
  const selection = trim.end - trim.start;
  const progressMessages = EXPORT_MESSAGES[Math.min(EXPORT_MESSAGES.length - 1, Math.floor(elapsed / 6))];

  useEffect(() => {
    if (!exporting) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [exporting]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.readyState >= 1) {
      video.currentTime = trim.start;
    }
    setCurrent(trim.start);
  }, [asset.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 1) return;
    if (video.currentTime < trim.start || video.currentTime > trim.end) {
      video.currentTime = trim.start;
      setCurrent(trim.start);
    }
  }, [trim.start, trim.end]);

  function seekTo(time: number) {
    const video = videoRef.current;
    if (!video) return;
    const next = clamp(time, 0, duration);
    try {
      video.currentTime = next;
      setCurrent(next);
    } catch {
      // metadata todavía no disponible
    }
  }

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (video.currentTime < trim.start || video.currentTime >= trim.end - 0.02) {
        seekTo(trim.start);
      }
      void video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  }

  function handleTimeUpdate() {
    const video = videoRef.current;
    if (!video) return;
    setCurrent(video.currentTime);
    if (video.currentTime >= trim.end - 0.02) {
      try {
        video.currentTime = trim.start;
      } catch {
        // ignorar
      }
    }
  }

  function setPreset(seconds: number) {
    const length = Math.min(seconds, duration, MAX_STICKER_DURATION);
    let start = trim.start;
    if (start + length > duration) start = Math.max(0, duration - length);
    onTrim({ start, end: Math.min(duration, start + length) });
  }

  const presets = Array.from(
    new Set([
      ...[1, 3, 5, 10].filter((value) => value < duration - 0.05),
      Math.min(duration, MAX_STICKER_DURATION),
    ])
  ).sort((a, b) => a - b);

  const sourceLabel =
    asset.kind === "upload"
      ? "Archivo subido"
      : (() => {
          try {
            return new URL(asset.sourceUrl || "").hostname.replace(/^www\./, "");
          } catch {
            return "Enlace";
          }
        })();

  return (
    <div className="editor">
      <div className="editor-top">
        <button type="button" className="button button-ghost button-small" onClick={onBack}>
          <IconArrowLeft size={17} /> Cambiar video
        </button>
        <div className="asset-heading">
          <h2 title={asset.title}>{asset.title}</h2>
          <div className="asset-meta">
            <span>{sourceLabel}</span>
            <span className="dot" />
            <span>{formatDuration(duration)}</span>
            <span className="dot" />
            <span>
              {asset.width}×{asset.height}
            </span>
            {asset.hasAudio ? (
              <>
                <span className="dot" />
                <span className="meta-audio">
                  <IconMusic size={13} /> con audio
                </span>
              </>
            ) : (
              <>
                <span className="dot" />
                <span>sin audio</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="editor-grid">
        <div className="preview-column">
          <div className={`preview-square mode-${options.mode}`}>
            <video
              ref={videoRef}
              className="preview-video"
              src={apiUrl(asset.src)}
              poster={asset.poster ? apiUrl(asset.poster) : undefined}
              preload="metadata"
              playsInline
              muted={muted}
              style={{
                objectPosition: `${options.focusX * 100}% ${options.focusY * 100}%`,
              }}
              onTimeUpdate={handleTimeUpdate}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onLoadedMetadata={() => seekTo(trim.start)}
              onClick={togglePlay}
            />

            <span className="preview-tag">
              <IconScissors size={13} /> Así se verá tu sticker
            </span>

            <button
              type="button"
              className={`preview-play${playing ? " is-playing" : ""}`}
              onClick={togglePlay}
              aria-label={playing ? "Pausar vista previa" : "Reproducir selección"}
            >
              {playing ? <IconPause size={26} /> : <IconPlay size={26} />}
            </button>

            <div className="preview-actions">
              <span className="preview-time">
                {formatDuration(Math.max(0, current - trim.start), true)} /{" "}
                {formatDuration(selection, true)}
              </span>
              {asset.hasAudio ? (
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setMuted((value) => !value)}
                  aria-label={muted ? "Activar sonido" : "Silenciar vista previa"}
                  title={muted ? "Activar sonido" : "Silenciar"}
                >
                  {muted ? <IconVolumeOff size={17} /> : <IconVolume size={17} />}
                </button>
              ) : null}
            </div>
          </div>

          <div className="preview-note">
            <IconMusic size={15} />
            <span>
              Generamos el <strong>WebP + audio nativo</strong> para WhatsApp Web
              y una fuente MP4 de hasta {MAX_SOUND_STICKER_DURATION} s para el
              creador del móvil.
            </span>
          </div>
        </div>

        <div className="controls-column">
          <Timeline
            duration={duration}
            start={trim.start}
            end={trim.end}
            currentTime={current}
            minDuration={MIN_SELECTION}
            maxDuration={maxDuration}
            disabled={exporting}
            onRange={(start, end) => onTrim({ start, end })}
            onSeek={seekTo}
          />

          <div className="control-block">
            <div className="control-heading">
              <span>Duración del clip</span>
              <span className="control-value">{selection.toFixed(1)} s</span>
            </div>
            <div className="preset-row">
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`preset${
                    Math.abs(selection - preset) < 0.06 ? " is-active" : ""
                  }`}
                  onClick={() => setPreset(preset)}
                  disabled={exporting}
                >
                  {preset >= duration - 0.05
                    ? `Todo (${formatDuration(preset)})`
                    : `${preset} s`}
                </button>
              ))}
            </div>
            {asset.hasAudio && selection > MAX_SOUND_STICKER_DURATION ? (
              <p className="mini-help">
                El sticker con sonido nativo usará los primeros{" "}
                {MAX_SOUND_STICKER_DURATION} s de audio. El WebP y el clip
                mantienen {formatDuration(selection)}.
              </p>
            ) : null}
          </div>

          <div className="control-block">
            <div className="control-heading">
              <span>
                <IconGrid size={15} /> Encuadre
              </span>
              <span className="control-value">
                {options.mode === "cover" ? "Rellenar" : "Ajustar"}
              </span>
            </div>
            <div className="crop-row">
              <div className="focus-grid" role="group" aria-label="Posición del encuadre">
                {FOCUS_POINTS.map((y) =>
                  FOCUS_POINTS.map((x) => {
                    const active =
                      Math.abs(options.focusX - x) < 0.01 &&
                      Math.abs(options.focusY - y) < 0.01;
                    return (
                      <button
                        key={`${x}-${y}`}
                        type="button"
                        className={`focus-cell${active ? " is-active" : ""}`}
                        onClick={() => onOptions({ ...options, focusX: x, focusY: y })}
                        aria-label={`Encuadre ${x === 0 ? "izquierda" : x === 1 ? "derecha" : "centro"}, ${
                          y === 0 ? "arriba" : y === 1 ? "abajo" : "medio"
                        }`}
                        aria-pressed={active}
                        disabled={exporting}
                      >
                        {active ? <span className="focus-dot" /> : null}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="crop-options">
                <div className="segmented" role="group" aria-label="Modo de encuadre">
                  <button
                    type="button"
                    className={options.mode === "cover" ? "is-active" : ""}
                    onClick={() => onOptions({ ...options, mode: "cover" })}
                    disabled={exporting}
                  >
                    Rellenar
                  </button>
                  <button
                    type="button"
                    className={options.mode === "fit" ? "is-active" : ""}
                    onClick={() => onOptions({ ...options, mode: "fit" })}
                    disabled={exporting}
                  >
                    Ajustar
                  </button>
                </div>
                <p className="mini-help">
                  {options.mode === "cover"
                    ? "El video llena el cuadrado y se recorta lo que sobra."
                    : "Se ve el video completo con fondo transparente."}
                </p>
              </div>
            </div>
          </div>

          <div className="control-block control-inline">
            <label className="control-heading" htmlFor="fps-select">
              <span>
                <IconFilm size={15} /> Fluidez
              </span>
            </label>
            <select
              id="fps-select"
              className="select"
              value={options.fps}
              onChange={(event) =>
                onOptions({ ...options, fps: Number(event.target.value) })
              }
              disabled={exporting}
            >
              {FPS_OPTIONS.map((fps) => (
                <option key={fps} value={fps}>
                  {fps} fps{fps === 15 ? " (recomendado)" : ""}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <div className="alert alert-error" role="alert">
              <IconAlert size={18} />
              <div>
                <strong>{error.message}</strong>
                {error.hint ? <p>{error.hint}</p> : null}
              </div>
            </div>
          ) : null}

          <button
            type="button"
            className="button button-primary button-large export-button"
            onClick={onExport}
            disabled={exporting || selection < MIN_SELECTION}
          >
            {exporting ? (
              <>
                <IconSpinner size={19} /> Generando…
              </>
            ) : (
              <>
                <IconCheck size={19} /> Generar archivos
              </>
            )}
          </button>

          {exporting ? (
            <div className="export-progress" role="status" aria-live="polite">
              <div className="processing-head">
                <IconSpinner size={16} />
                <span>{progressMessages}</span>
                <span className="processing-time">{elapsed}s</span>
              </div>
              <div className="progress-track">
                <div className="progress-indeterminate" />
              </div>
              <p className="processing-tip">
                Se genera el sticker con sonido para WhatsApp Web, la fuente
                para el móvil, el WebP, el clip MP4 y el GIF. No cierres esta
                pestaña.
              </p>
            </div>
          ) : (
            <p className="form-note center">
              Sticker con sonido para WhatsApp Web + fuente móvil (5 s) + WebP +
              clip MP4 + GIF. Listo en unos segundos.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
