"use client";

import { useEffect, useRef, useState } from "react";
import type { Health, PublicAsset } from "@/lib/shared/types";
import { MAX_UPLOAD_BYTES } from "@/lib/shared/constants";
import { formatBytes } from "@/lib/shared/format";
import {
  API_CONFIGURED,
  postForm,
  postJson,
  toErrorMessage,
} from "@/lib/client/api";
import {
  IconAlert,
  IconArrowRight,
  IconInfo,
  IconLink,
  IconPaste,
  IconSpinner,
  IconUpload,
} from "./icons";

type Props = {
  health: Health | null;
  healthFailed: boolean;
  busy: "resolve" | "upload" | null;
  onBusy: (kind: "resolve" | "upload" | null) => void;
  onAsset: (asset: PublicAsset) => void;
  onError: (error: { message: string; hint?: string; code?: string } | null) => void;
};

const RESOLVE_MESSAGES = [
  "Conectando con la plataforma…",
  "Extrayendo la información del video…",
  "Descargando el video…",
  "Preparando la vista previa…",
];

const UPLOAD_MESSAGES = [
  "Subiendo tu video…",
  "Convirtiéndolo a un formato compatible…",
  "Generando la miniatura…",
];

function useElapsed(active: boolean): number {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!active) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [active]);

  return elapsed;
}

export function SourceForm({
  health,
  healthFailed,
  busy,
  onBusy,
  onAsset,
  onError,
}: Props) {
  const [tab, setTab] = useState<"link" | "upload">("link");
  const [url, setUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const elapsed = useElapsed(Boolean(busy));

  const ytdlpOk = health?.tools.ytdlp.ok ?? true;
  const ffmpegOk = health?.tools.ffmpeg.ok ?? true;
  const maxUpload = health?.limits.maxUploadBytes ?? MAX_UPLOAD_BYTES;

  const messages = busy === "upload" ? UPLOAD_MESSAGES : RESOLVE_MESSAGES;
  const messageIndex =
    busy === "upload"
      ? Math.min(messages.length - 1, Math.floor(elapsed / 12))
      : elapsed < 4
        ? 0
        : elapsed < 15
          ? 1
          : elapsed < 45
            ? 2
            : 3;

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        urlInputRef.current?.focus();
      }
    } catch {
      urlInputRef.current?.focus();
    }
  }

  async function submitUrl(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !API_CONFIGURED) return;
    if (!url.trim()) {
      onError({ message: "Pega un enlace de video para continuar." });
      urlInputRef.current?.focus();
      return;
    }

    onError(null);
    onBusy("resolve");
    try {
      const data = await postJson<{ asset: PublicAsset }>("/api/resolve", {
        url: url.trim(),
      });
      onAsset(data.asset);
    } catch (error) {
      const info = toErrorMessage(error);
      onError(info);
      if (info.code === "BOT_CHECK" || info.code === "LOGIN_REQUIRED") {
        setTab("upload");
      }
    } finally {
      onBusy(null);
    }
  }

  async function uploadFile(file: File) {
    if (busy || !API_CONFIGURED) return;

    if (!file.type.startsWith("video/") && !/\.(mp4|m4v|mov|webm|mkv|avi|ogv)$/i.test(file.name)) {
      onError({ message: "Ese archivo no parece ser un video." });
      return;
    }

    if (file.size > maxUpload) {
      onError({
        message: `El archivo pesa ${formatBytes(file.size)} y el máximo es ${formatBytes(
          maxUpload
        )}.`,
      });
      return;
    }

    onError(null);
    onBusy("upload");
    try {
      const form = new FormData();
      form.append("file", file);
      const data = await postForm<{ asset: PublicAsset }>("/api/upload", form);
      onAsset(data.asset);
    } catch (error) {
      onError(toErrorMessage(error));
    } finally {
      onBusy(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="source">
      {health && !ffmpegOk ? (
        <div className="alert alert-error" role="alert">
          <IconAlert size={18} />
          <div>
            <strong>Falta ffmpeg en este equipo.</strong>
            <p>
              Abre una terminal en la carpeta del proyecto y ejecuta{" "}
              <code>npm run setup:tools</code>. Después recarga la página.
            </p>
          </div>
        </div>
      ) : null}

      {health && ffmpegOk && !ytdlpOk ? (
        <div className="alert alert-warn" role="status">
          <IconAlert size={18} />
          <div>
            <strong>yt-dlp no está disponible.</strong>
            <p>
              Puedes subir un video desde tu dispositivo, o ejecutar{" "}
              <code>npm run setup:tools</code> para habilitar enlaces.
            </p>
          </div>
        </div>
      ) : null}

      {!API_CONFIGURED ? (
        <div className="alert alert-warn" role="status">
          <IconAlert size={18} />
          <div>
            <strong>Falta conectar el backend de procesamiento.</strong>
            <p>
              GitHub Pages solo aloja esta web estática. Configura
              NEXT_PUBLIC_API_URL con la URL HTTPS del servidor Node para
              habilitar videos y stickers.
            </p>
          </div>
        </div>
      ) : healthFailed ? (
        <div className="alert alert-warn" role="status">
          <IconAlert size={18} />
          <div>
            <strong>No se pudo comprobar el entorno.</strong>
            <p>
              Intenta recargar. En GitHub Pages, verifica que el backend HTTPS
              esté en línea y permita el origen de esta página; en local,
              revisa la terminal del servidor.
            </p>
          </div>
        </div>
      ) : null}

      <div className="tabs" role="tablist" aria-label="Origen del video">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "link"}
          className={`tab${tab === "link" ? " is-active" : ""}`}
          onClick={() => setTab("link")}
        >
          <IconLink size={17} />
          Enlace
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "upload"}
          className={`tab${tab === "upload" ? " is-active" : ""}`}
          onClick={() => setTab("upload")}
        >
          <IconUpload size={17} />
          Subir video
        </button>
      </div>

      {tab === "link" ? (
        <form className="link-form" onSubmit={submitUrl}>
          <label className="field-label" htmlFor="video-url">
            Enlace del video
          </label>
          <div className="url-box">
            <span className="url-icon">
              <IconLink size={20} />
            </span>
            <input
              id="video-url"
              ref={urlInputRef}
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://youtube.com/watch?v=…"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              disabled={Boolean(busy)}
            />
            <button
              type="button"
              className="paste-button"
              onClick={handlePaste}
              disabled={Boolean(busy)}
              title="Pegar desde el portapapeles"
            >
              <IconPaste size={17} />
              <span>Pegar</span>
            </button>
          </div>

          <div className="platform-row" aria-label="Plataformas compatibles">
            <span className="platform-label">Compatible con</span>
            <div className="platform-chips">
              <span className="chip">YouTube</span>
              <span className="chip">TikTok</span>
              <span className="chip">Instagram</span>
              <span className="chip">Facebook</span>
              <span className="chip">X</span>
              <span className="chip">Vimeo</span>
            </div>
          </div>

          <button
            type="submit"
            className="button button-primary button-large"
            disabled={
              !API_CONFIGURED || Boolean(busy) || Boolean(health && !ffmpegOk)
            }
          >
            {busy === "resolve" ? (
              <>
                <IconSpinner size={19} /> Procesando…
              </>
            ) : (
              <>
                Crear sticker <IconArrowRight size={19} />
              </>
            )}
          </button>

          <p className="form-note">
            <IconInfo size={14} /> Videos públicos de hasta 30 min. La primera
            descarga puede tardar un poco.
          </p>
        </form>
      ) : (
        <div className="upload-panel">
          <div
            className={`dropzone${dragging ? " is-dragging" : ""}${
              busy === "upload" ? " is-busy" : ""
            }${!API_CONFIGURED ? " is-disabled" : ""}`}
            onClick={() =>
              API_CONFIGURED && !busy && fileInputRef.current?.click()
            }
            onKeyDown={(event) => {
              if (
                API_CONFIGURED &&
                (event.key === "Enter" || event.key === " ") &&
                !busy
              ) {
                event.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              if (API_CONFIGURED && !busy) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              if (!API_CONFIGURED) return;
              const file = event.dataTransfer.files?.[0];
              if (file) void uploadFile(file);
            }}
            role="button"
            tabIndex={API_CONFIGURED ? 0 : -1}
            aria-disabled={!API_CONFIGURED}
            aria-label="Subir un archivo de video"
          >
            <span className="dropzone-icon">
              <IconUpload size={26} />
            </span>
            <strong>{dragging ? "Suelta el video aquí" : "Arrastra tu video aquí"}</strong>
            <span className="dropzone-sub">
              o haz clic para elegir un archivo
            </span>
            <span className="dropzone-meta">
              MP4, MOV, WebM · hasta {formatBytes(maxUpload)}
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,.mkv,.avi,.ogv"
              hidden
              disabled={!API_CONFIGURED}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadFile(file);
              }}
            />
          </div>

          <p className="form-note">
            <IconInfo size={14} /> Súbelo así si el enlace está bloqueado o el
            video es privado. No se publica en ningún lado.
          </p>
        </div>
      )}

      {busy ? (
        <div className="processing" role="status" aria-live="polite">
          <div className="processing-head">
            <IconSpinner size={18} />
            <span>{messages[messageIndex]}</span>
            <span className="processing-time">{elapsed}s</span>
          </div>
          <div className="progress-track">
            <div className="progress-indeterminate" />
          </div>
          {busy === "resolve" && elapsed > 30 ? (
            <p className="processing-tip">
              Videos largos o plataformas lentas pueden tardar más. Si se queda
              atascado, cambia a “Subir video”.
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="legal-note">
        Usa solo videos de los que tengas derechos o permiso. Respeta las
        condiciones de cada plataforma.
      </p>
    </div>
  );
}
