"use client";

import { useEffect, useState } from "react";
import type {
  ExportFile,
  ExportResult,
  PublicAsset,
} from "@/lib/shared/types";
import { formatBytes, formatDuration, slugify } from "@/lib/shared/format";
import { apiUrl, IS_STATIC_EXPORT } from "@/lib/client/api";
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
type WebSendState = { kind: "pending" | "ok" | "error"; text: string } | null;

const STICKER_WA_LIMIT = 500 * 1024;

export function ResultPanel({ result, asset, onReset, onEdit }: Props) {
  const [shareState, setShareState] = useState<ShareState>(null);
  const [webState, setWebState] = useState<WebSendState>(null);
  const [extensionReady, setExtensionReady] = useState(false);
  const base = slugify(asset.title) || "sticker";
  const outputUrl = (file: ExportFile) => apiUrl(file.url);
  const extensionAvailable = !IS_STATIC_EXPORT && extensionReady;

  useEffect(() => {
    let cancelled = false;

    const check = () => {
      if (
        !cancelled &&
        document.documentElement.dataset.stickerbeatExtension === "1"
      ) {
        setExtensionReady(true);
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; type?: string } | null;
      if (data?.source === "stickerbeat-extension" && data.type === "ready") {
        setExtensionReady(true);
      }
    };

    check();
    window.addEventListener("message", onMessage);
    const timers = [
      window.setTimeout(check, 400),
      window.setTimeout(check, 1500),
    ];

    return () => {
      cancelled = true;
      window.removeEventListener("message", onMessage);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  function sendToWhatsAppWeb() {
    const native = result.soundStickerNative;
    if (!native) {
      setWebState({
        kind: "error",
        text: "No se generó el par WebP + audio para WhatsApp Web. Vuelve a exportar el sticker.",
      });
      return;
    }
    if (!extensionAvailable) {
      setWebState({
        kind: "error",
        text: IS_STATIC_EXPORT
          ? "El envío con la extensión aún no está habilitado para GitHub Pages. Descarga el WebP y el audio Ogg/Opus por separado."
          : "Instala la extensión companion de StickerBeat (carpeta extension/) y recarga esta página.",
      });
      return;
    }

    const origin = window.location.origin;
    window.postMessage(
      {
        source: "stickerbeat-page",
        type: "prepare",
        payload: {
          jobId: result.jobId,
          title: asset.title,
          webpUrl: new URL(outputUrl(native.webp), origin).href,
          audioUrl: new URL(outputUrl(native.audio), origin).href,
          seconds: native.seconds,
          side: native.side,
          base: origin,
        },
      },
      origin
    );
    setWebState({
      kind: "pending",
      text: "Abriendo WhatsApp Web con tu sticker. Elige el chat y pulsa «Enviar sticker» en el panel de StickerBeat.",
    });
  }

  async function shareFile(file: ExportFile, filename: string) {
    setShareState(null);
    try {
      const response = await fetch(outputUrl(file));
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
          Envíalo como sticker con sonido desde WhatsApp Web con la extensión,
          o descarga la fuente para el móvil, el WebP clásico y el clip MP4 con
          audio. También incluimos un GIF.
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
                src={outputUrl(result.soundSticker)}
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
                <span className="result-kind">Móvil</span>
              </div>
              <p className="result-meta">
                {result.soundSticker.width}×{result.soundSticker.height} ·{" "}
                {formatBytes(result.soundSticker.bytes)} ·{" "}
                {formatDuration(result.soundSticker.duration, true)} ·{" "}
                {asset.hasAudio ? "audio original" : "sin audio original"}
              </p>
              <p className="result-ok">
                <IconCheck size={14} /> Fuente para el creador de WhatsApp
              </p>
              <div className="result-actions">
                <a
                  className="button button-primary"
                  href={`${outputUrl(result.soundSticker)}?download=1`}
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
            <img src={outputUrl(result.sticker)} alt="Vista previa del sticker animado" />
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
                href={`${outputUrl(result.sticker)}?download=1`}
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
              src={outputUrl(result.video)}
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
                href={`${outputUrl(result.video)}?download=1`}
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
              <img src={outputUrl(result.gif)} alt="Vista previa del GIF" />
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
                  href={`${outputUrl(result.gif)}?download=1`}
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

        {result.soundStickerNative ? (
          <div className="wa-web">
            <div className="wa-web-preview">
              <img
                src={outputUrl(result.soundStickerNative.webp)}
                alt="Vista previa del sticker con sonido"
              />
              <span className="result-badge badge-audio">
                <IconMusic size={12} /> NATIVO
              </span>
            </div>
            <div className="wa-web-body">
              <div className="wa-web-title">
                <strong>Enviar desde WhatsApp Web</strong>
                <span
                  className={`ext-status ${
                    extensionAvailable ? "is-ready" : "is-missing"
                  }`}
                >
                  {extensionAvailable
                    ? "Extensión lista"
                    : IS_STATIC_EXPORT
                      ? "No disponible en Pages"
                      : "Extensión no detectada"}
                </span>
              </div>
              <p className="wa-web-copy">
                La extensión sube el WebP y el audio Ogg/Opus por separado y los
                envía como un sticker nativo con sonido. El MP4 que se adjunta
                en el chat siempre llega como video; esta es la vía correcta
                desde el navegador.
              </p>
              <div className="wa-web-meta">
                <span>
                  {result.soundStickerNative.side}×
                  {result.soundStickerNative.side}
                </span>
                <span>{formatBytes(result.soundStickerNative.webp.bytes)}</span>
                <span>{result.soundStickerNative.seconds} s de audio</span>
              </div>
              <audio
                className="wa-web-audio"
                controls
                preload="metadata"
                src={outputUrl(result.soundStickerNative.audio)}
              />
              <div className="wa-web-actions">
                <button
                  type="button"
                  className="button button-wa"
                  onClick={sendToWhatsAppWeb}
                  disabled={!extensionAvailable}
                >
                  <IconWhatsApp size={19} /> Abrir WhatsApp Web con este sticker
                </button>
                <a
                  className="button button-secondary"
                  href={`${outputUrl(result.soundStickerNative.webp)}?download=1`}
                  download={`sticker-con-sonido-${base}.webp`}
                >
                  <IconDownload size={18} /> Descargar WebP del sticker
                </a>
                <a
                  className="button button-ghost"
                  href={`${outputUrl(result.soundStickerNative.audio)}?download=1`}
                  download={`audio-sticker-${base}.ogg`}
                >
                  <IconDownload size={18} /> Descargar audio Ogg/Opus
                </a>
                {IS_STATIC_EXPORT ? (
                  <p className="mini-help">
                    El envío directo con la extensión está disponible en la
                    versión local, no en GitHub Pages.
                  </p>
                ) : !extensionReady ? (
                  <details className="ext-help">
                    <summary>¿Cómo instalo la extensión?</summary>
                    <ol>
                      <li>
                        Abre <code>chrome://extensions</code> y activa el modo
                        desarrollador.
                      </li>
                      <li>
                        Pulsa <em>Cargar descomprimida</em> y elige la carpeta{" "}
                        <code>extension/</code> del proyecto.
                      </li>
                      <li>Recarga esta página y vuelve a pulsar el botón.</li>
                    </ol>
                  </details>
                ) : null}
              </div>
              <p className="wa-web-copy">
                El sticker nativo con sonido consta de estos dos archivos; no
                adjuntes el MP4 directamente al chat, porque llegará como video.
                En el móvil, usa la fuente MP4 con <em>Stickers → Crear</em>. En
                WhatsApp Web, usa el botón de envío de StickerBeat.
              </p>
              {webState ? (
                <p
                  className={`share-message ${
                    webState.kind === "error" ? "is-error" : ""
                  }`}
                  role="status"
                >
                  {webState.text}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="wa-grid">
          <div className="wa-option wa-option-primary">
            <span className="wa-step">1</span>
            <div>
              <strong>Sticker con sonido (móvil)</strong>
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
              <strong>Alternativa: como video</strong>
              <ol>
                <li>Descarga el clip <code>.mp4</code>.</li>
                <li>En el chat toca 📎 → <em>Video</em>.</li>
                <li>
                  Se reproduce con su audio, pero <em>no</em> es un sticker.
                </li>
              </ol>
            </div>
          </div>
        </div>

        <p className="wa-note">
          <IconInfo size={15} /> En WhatsApp Web no existe un creador oficial de
          stickers con sonido. La extensión de StickerBeat usa el envío nativo
          (WebP + Ogg/Opus) desde el navegador. Es una herramienta no oficial:
          puede dejar de funcionar cuando WhatsApp cambie y su uso corre por tu
          cuenta. En el móvil también puedes usar <em>Stickers</em> →{" "}
          <em>Crear</em> con la fuente MP4.
        </p>

        <button
          type="button"
          className="button button-ghost button-large wa-video-button"
          onClick={() => void shareFile(result.video, `clip-${base}.mp4`)}
        >
          <IconWhatsApp size={20} /> Compartir clip como video (no sticker)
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
