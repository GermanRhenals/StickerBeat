"use client";

import { useState } from "react";
import type {
  ExportFile,
  ExportResult,
  PublicAsset,
} from "@/lib/shared/types";
import { formatBytes, formatDuration, slugify } from "@/lib/shared/format";
import {
  IconAlert,
  IconArrowLeft,
  IconCheck,
  IconDownload,
  IconFilm,
  IconImage,
  IconInfo,
  IconMusic,
  IconShare,
  IconSparkles,
  IconWhatsApp,
} from "./icons";

type Props = {
  result: ExportResult;
  asset: PublicAsset;
  onReset: () => void;
  onEdit: () => void;
};

type ShareState = { kind: "ok" | "error"; text: string } | null;

const STICKER_WA_LIMIT = 500 * 1024;

export function ResultPanel({ result, asset, onReset, onEdit }: Props) {
  const [shareState, setShareState] = useState<ShareState>(null);
  const base = slugify(asset.title) || "sticker";

  async function shareFile(file: ExportFile, filename: string) {
    setShareState(null);
    try {
      const response = await fetch(file.url);
      if (!response.ok) throw new Error("fetch");
      const blob = await response.blob();
      const share = new File([blob], filename, { type: file.mime });

      const canShareFiles =
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [share] });

      if (!canShareFiles) {
        setShareState({
          kind: "error",
          text: "Tu navegador no permite compartir archivos directamente. Descárgalo y adjúntalo en WhatsApp.",
        });
        return;
      }

      await navigator.share({
        files: [share],
        text: "Hecho con StickerBeat",
      });
      setShareState({
        kind: "ok",
        text: "Compartido. Si no se abrió WhatsApp, ábrelo manualmente.",
      });
    } catch (error) {
      if ((error as DOMException)?.name === "AbortError") return;
      setShareState({
        kind: "error",
        text: "No se pudo abrir el menú de compartir. Descarga el archivo y envíalo manualmente.",
      });
    }
  }

  return (
    <div className="result">
      <div className="result-header">
        <span className="result-eyebrow">
          <IconSparkles size={15} /> Listo en {formatDuration(result.duration, true)}
        </span>
        <h2>Tu sticker está listo</h2>
        <p>
          Descarga la fuente para crear un sticker con sonido dentro de
          WhatsApp, el WebP clásico y el clip MP4 con audio. También incluimos un
          GIF.
        </p>
      </div>

      {result.warnings.length > 0 ? (
        <div className="alert alert-warn" role="status">
          <IconAlert size={18} />
          <div>
            {result.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </div>
        </div>
      ) : null}

      <div className="result-grid">
        {result.soundSticker ? (
          <article className="result-card result-card-sound">
            <div className="result-preview video-preview">
              <video
                src={result.soundSticker.url}
                controls
                loop
                playsInline
                preload="metadata"
              />
              <span className="result-badge badge-audio">
                <IconMusic size={12} /> CON SONIDO
              </span>
            </div>
            <div className="result-body">
              <div className="result-title-row">
                <h3>Sticker con sonido</h3>
                <span className="result-kind">Nuevo</span>
              </div>
              <p className="result-meta">
                {result.soundSticker.width}×{result.soundSticker.height} ·{" "}
                {formatBytes(result.soundSticker.bytes)} ·{" "}
                {formatDuration(result.soundSticker.duration, true)} ·{" "}
                {asset.hasAudio ? "audio original" : "sin audio original"}
              </p>
              <p className="result-ok">
                <IconCheck size={14} /> Fuente lista para el creador de WhatsApp
              </p>
              <div className="result-actions">
                <a
                  className="button button-primary"
                  href={`${result.soundSticker.url}?download=1`}
                  download={`sticker-sonido-${base}.mp4`}
                >
                  <IconDownload size={18} /> Descargar
                </a>
                <button
                  type="button"
                  className="button button-ghost icon-only"
                  onClick={() =>
                    void shareFile(
                      result.soundSticker!,
                      `sticker-sonido-${base}.mp4`
                    )
                  }
                  title="Compartir fuente con sonido"
                  aria-label="Compartir fuente con sonido"
                >
                  <IconShare size={18} />
                </button>
              </div>
            </div>
          </article>
        ) : null}

        <article className="result-card">
          <div className="result-preview checker">
            {/* WebP animado */}
            <img src={result.sticker.url} alt="Vista previa del sticker animado" />
            <span className="result-badge">WEBP</span>
          </div>
          <div className="result-body">
            <div className="result-title-row">
              <h3>Sticker clásico</h3>
              <span className="result-kind">WebP</span>
            </div>
            <p className="result-meta">
              {result.sticker.width}×{result.sticker.height} ·{" "}
              {formatBytes(result.sticker.bytes)} · {formatDuration(result.duration, true)}
            </p>
            {result.sticker.bytes > STICKER_WA_LIMIT ? (
              <p className="result-warn">
                <IconAlert size={14} /> Supera los 500 KB recomendados.
              </p>
            ) : (
              <p className="result-ok">
                <IconCheck size={14} /> Bajo el límite · WebP sin audio
              </p>
            )}
            <div className="result-actions">
              <a
                className="button button-secondary"
                href={`${result.sticker.url}?download=1`}
                download={`sticker-${base}.webp`}
              >
                <IconDownload size={18} /> Descargar
              </a>
              <button
                type="button"
                className="button button-ghost icon-only"
                onClick={() => void shareFile(result.sticker, `sticker-${base}.webp`)}
                title="Compartir sticker"
                aria-label="Compartir sticker"
              >
                <IconShare size={18} />
              </button>
            </div>
          </div>
        </article>

        <article className="result-card result-card-video">
          <div className="result-preview video-preview">
            <video
              src={result.video.url}
              controls
              loop
              playsInline
              preload="metadata"
            />
            <span className="result-badge badge-audio">
              <IconFilm size={12} /> CON SONIDO
            </span>
          </div>
          <div className="result-body">
            <div className="result-title-row">
              <h3>Clip con sonido</h3>
              <span className="result-kind">MP4</span>
            </div>
            <p className="result-meta">
              {result.video.width}×{result.video.height} ·{" "}
              {formatBytes(result.video.bytes)} ·{" "}
              {asset.hasAudio ? "audio original" : "sin audio"}
            </p>
            <p className="result-ok">
              <IconCheck size={14} /> Se envía como video y suena al abrirlo
            </p>
            <div className="result-actions">
              <a
                className="button button-secondary"
                href={`${result.video.url}?download=1`}
                download={`clip-${base}.mp4`}
              >
                <IconDownload size={18} /> Descargar
              </a>
              <button
                type="button"
                className="button button-ghost icon-only"
                onClick={() => void shareFile(result.video, `clip-${base}.mp4`)}
                title="Compartir clip con sonido"
                aria-label="Compartir clip con sonido"
              >
                <IconShare size={18} />
              </button>
            </div>
          </div>
        </article>

        {result.gif ? (
          <article className="result-card result-card-gif">
            <div className="result-preview">
              <img src={result.gif.url} alt="Vista previa del GIF" />
              <span className="result-badge">GIF</span>
            </div>
            <div className="result-body">
              <div className="result-title-row">
                <h3>GIF</h3>
                <span className="result-kind">Sin audio</span>
              </div>
              <p className="result-meta">
                {result.gif.width}×{result.gif.height} ·{" "}
                {formatBytes(result.gif.bytes)}
              </p>
              <p className="result-ok">
                <IconImage size={14} /> Para chats que no aceptan stickers
              </p>
              <div className="result-actions">
                <a
                  className="button button-ghost"
                  href={`${result.gif.url}?download=1`}
                  download={`clip-${base}.gif`}
                >
                  <IconDownload size={18} /> Descargar
                </a>
              </div>
            </div>
          </article>
        ) : null}
      </div>

      <div className="wa-panel">
        <div className="wa-head">
          <span className="wa-icon">
            <IconWhatsApp size={24} />
          </span>
          <div>
            <h3>Enviar a WhatsApp</h3>
            <p>Sticker con sonido nativo, WebP clásico o clip de video.</p>
          </div>
        </div>

        <div className="wa-grid">
          <div className="wa-option wa-option-primary">
            <span className="wa-step">1</span>
            <div>
              <strong>Sticker con sonido (nativo)</strong>
              <ol>
                <li>Descarga la fuente <code>.mp4</code>.</li>
                <li>
                  En WhatsApp abre <em>Stickers</em> → <em>Crear</em> y elige ese
                  video.
                </li>
                <li>
                  Toca el botón de audio y mantén el <em>audio original</em>.
                </li>
                <li>
                  Envíalo: el sticker lleva altavoz y suena al tocarlo.
                </li>
              </ol>
            </div>
          </div>

          <div className="wa-option">
            <span className="wa-step">2</span>
            <div>
              <strong>Sticker clásico (WebP)</strong>
              <ol>
                <li>Descarga el archivo <code>.webp</code>.</li>
                <li>
                  Ábrelo con <em>Sticker Maker</em>, <em>Sticker.ly</em> u otra
                  app de stickers.
                </li>
                <li>Añádelo a un paquete y envíalo desde WhatsApp.</li>
              </ol>
            </div>
          </div>

          <div className="wa-option">
            <span className="wa-step">3</span>
            <div>
              <strong>Si tu cuenta aún no tiene sonido</strong>
              <ol>
                <li>Descarga el clip <code>.mp4</code>.</li>
                <li>En el chat toca 📎 → <em>Video</em>.</li>
                <li>Envíalo: se reproduce con su audio original.</li>
              </ol>
            </div>
          </div>
        </div>

        <p className="wa-note">
          <IconInfo size={15} /> WhatsApp ya tiene stickers con sonido (en
          despliegue gradual), pero se crean dentro de la app y el audio viaja
          aparte del WebP. Los paquetes .webp de terceros todavía no pueden
          incluir sonido. Si no ves <em>Crear</em> o el botón de audio,
          actualiza WhatsApp o envía el clip como video.
        </p>

        <button
          type="button"
          className="button button-wa button-large"
          onClick={() => void shareFile(result.video, `clip-${base}.mp4`)}
        >
          <IconWhatsApp size={20} /> Compartir clip con sonido
        </button>

        {shareState ? (
          <p
            className={`share-message ${shareState.kind === "error" ? "is-error" : ""}`}
            role="status"
          >
            {shareState.text}
          </p>
        ) : null}
      </div>

      <div className="result-footer">
        <button type="button" className="button button-secondary" onClick={onEdit}>
          <IconArrowLeft size={18} /> Ajustar recorte
        </button>
        <button type="button" className="button button-ghost" onClick={onReset}>
          Crear otro sticker
        </button>
        <span className="result-expiry">
          Los archivos se borran del servidor a las 3 horas.
        </span>
      </div>
    </div>
  );
}
