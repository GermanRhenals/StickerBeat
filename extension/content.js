/**
 * Panel flotante dentro de WhatsApp Web. Recibe el sticker preparado desde la
 * página de StickerBeat, lo descarga a través del service worker (que tiene
 * permiso de host) y pide al puente de la página que lo envíe como sticker
 * nativo con sonido.
 */
(() => {
  const TAG = "stickerbeat-bridge";
  const STORAGE_KEY = "stickerbeatPending";
  const HOST_ID = "stickerbeat-panel";

  let pending = null;
  let pageStatus = { ready: false, missing: [] };
  let statusChecked = false;
  let statusRequestId = null;
  let requestId = null;
  let busy = false;
  let step = null;
  let error = null;
  let sent = null;
  let open = false;

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText = "all: initial;";
  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; }
      .sb-fab {
        position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
        display: flex; align-items: center; justify-content: center;
        width: 54px; height: 54px; padding: 0; border: 0; border-radius: 50%;
        background: linear-gradient(135deg, #c6ff4a, #8ef04a 58%, #8b6cff);
        box-shadow: 0 10px 30px rgba(0,0,0,.45); cursor: pointer;
        font: 800 15px/1 system-ui, sans-serif; color: #0b0f08;
      }
      .sb-fab:hover { filter: brightness(1.06); }
      .sb-badge {
        position: absolute; top: -2px; right: -2px; width: 13px; height: 13px;
        border-radius: 50%; background: #25d366; border: 2px solid #07080c;
      }
      .sb-panel {
        position: fixed; right: 20px; bottom: 86px; z-index: 2147483000;
        width: 340px; max-width: calc(100vw - 32px); max-height: calc(100vh - 120px);
        overflow: auto; border: 1px solid rgba(255,255,255,.12); border-radius: 18px;
        background: #0b0e14; color: #eef1f7; box-shadow: 0 24px 70px rgba(0,0,0,.6);
        font: 13px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
      }
      .sb-head {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 14px 16px; border-bottom: 1px solid rgba(255,255,255,.08);
        background: radial-gradient(320px 120px at 0 0, rgba(198,255,74,.12), transparent 70%);
      }
      .sb-brand { display: flex; align-items: center; gap: 10px; }
      .sb-logo {
        display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px;
        background: linear-gradient(135deg, #c6ff4a, #8ef04a 58%, #8b6cff);
        color: #0b0f08; font: 800 12px/1 system-ui, sans-serif;
      }
      .sb-brand strong { display: block; font-size: 14px; }
      .sb-brand small { display: block; color: #98a2b3; font-size: 10.5px; }
      .sb-close {
        width: 28px; height: 28px; border: 0; border-radius: 8px; cursor: pointer;
        background: rgba(255,255,255,.07); color: #dfe4ee; font-size: 17px; line-height: 1;
      }
      .sb-close:hover { background: rgba(255,255,255,.12); }
      .sb-body { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px 16px; }
      .sb-empty p { margin: 0 0 10px; color: #b6bfcd; }
      .sb-empty a {
        display: inline-flex; align-items: center; justify-content: center; width: 100%;
        height: 40px; border-radius: 10px; background: rgba(37,211,102,.16);
        color: #bfffd0; font-weight: 700; text-decoration: none;
      }
      .sb-preview-wrap {
        position: relative; display: grid; place-items: center; height: 150px;
        border: 1px solid rgba(255,255,255,.1); border-radius: 12px; overflow: hidden;
        background-color: #0c0e14;
        background-image:
          linear-gradient(45deg, #171a23 25%, transparent 25%),
          linear-gradient(-45deg, #171a23 25%, transparent 25%),
          linear-gradient(45deg, transparent 75%, #171a23 75%),
          linear-gradient(-45deg, transparent 75%, #171a23 75%);
        background-position: 0 0, 0 10px, 10px -10px, -10px 0;
        background-size: 20px 20px;
      }
      .sb-preview-wrap img { max-width: 82%; max-height: 82%; object-fit: contain; }
      .sb-pill {
        position: absolute; top: 8px; left: 8px; padding: 3px 6px; border-radius: 5px;
        border: 1px solid rgba(37,211,102,.35); background: rgba(8,10,15,.75);
        color: #bfffd0; font-size: 9px; font-weight: 800; letter-spacing: .07em;
      }
      .sb-info { display: flex; flex-direction: column; gap: 1px; }
      .sb-info strong { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .sb-info span { color: #98a2b3; font-size: 11px; }
      .sb-label { color: #98a2b3; font-size: 11px; font-weight: 600; }
      .sb-select {
        width: 100%; height: 38px; padding: 0 10px; border-radius: 9px;
        border: 1px solid rgba(255,255,255,.12); background: #11151d; color: #eef1f7;
        font: inherit; font-size: 12px;
      }
      .sb-hint { margin: 0; color: #98a2b3; font-size: 11px; line-height: 1.45; }
      .sb-send {
        width: 100%; height: 44px; margin-top: 2px; border: 0; border-radius: 11px;
        background: #25d366; color: #06240f; font: 800 13px/1 system-ui, sans-serif;
        cursor: pointer;
      }
      .sb-send:hover:not(:disabled) { filter: brightness(1.06); }
      .sb-send:disabled { opacity: .45; cursor: not-allowed; }
      .sb-status { margin: 0; color: #b6bfcd; font-size: 11px; }
      .sb-error { margin: 0; padding: 8px 10px; border-radius: 8px; background: rgba(255,120,120,.1); color: #ffb4b4; font-size: 11.5px; }
      .sb-sent { margin: 0; padding: 8px 10px; border-radius: 8px; background: rgba(37,211,102,.12); color: #bfffd0; font-size: 11.5px; }
      .sb-note { margin: 2px 0 0; padding-top: 10px; border-top: 1px solid rgba(255,255,255,.08); color: #78828f; font-size: 10.5px; line-height: 1.45; }
      [hidden] { display: none !important; }
    </style>
    <button class="sb-fab" id="sb-fab" title="StickerBeat" aria-label="Abrir StickerBeat">
      SB<span class="sb-badge" id="sb-badge" hidden></span>
    </button>
    <section class="sb-panel" id="sb-panel" hidden aria-label="StickerBeat">
      <header class="sb-head">
        <div class="sb-brand">
          <span class="sb-logo">SB</span>
          <div><strong>StickerBeat</strong><small>Sticker con sonido</small></div>
        </div>
        <button class="sb-close" id="sb-close" aria-label="Cerrar">×</button>
      </header>
      <div class="sb-body">
        <div class="sb-empty" id="sb-empty">
          <p>Crea un sticker en StickerBeat y pulsa <strong>«Abrir WhatsApp Web con este sticker»</strong>.</p>
          <a href="http://localhost:3000" target="_blank" rel="noreferrer">Abrir StickerBeat</a>
        </div>
        <div class="sb-ready" id="sb-ready" hidden>
          <div class="sb-preview-wrap">
            <img id="sb-preview" alt="Vista previa del sticker" />
            <span class="sb-pill">NATIVO</span>
          </div>
          <div class="sb-info">
            <strong id="sb-title">Sticker</strong>
            <span id="sb-meta"></span>
          </div>
          <label class="sb-label" for="sb-destination">Destino</label>
          <select class="sb-select" id="sb-destination">
            <option value="open-chat">Chat abierto (recomendado)</option>
            <option value="own-chat-forward">Mi chat y reenviar</option>
          </select>
          <p class="sb-hint" id="sb-hint"></p>
          <button class="sb-send" id="sb-send">Enviar sticker</button>
        </div>
        <p class="sb-status" id="sb-status">Comprobando WhatsApp…</p>
        <p class="sb-error" id="sb-error" hidden></p>
        <p class="sb-sent" id="sb-sent" hidden></p>
        <p class="sb-note">Herramienta no oficial, sin relación con WhatsApp. Abre el chat de destino antes de enviar. Puede dejar de funcionar si WhatsApp cambia.</p>
      </div>
    </section>
  `;

  document.documentElement.appendChild(host);

  const $ = (id) => shadow.getElementById(id);
  const fab = $("sb-fab");
  const badge = $("sb-badge");
  const panel = $("sb-panel");
  const closeButton = $("sb-close");
  const empty = $("sb-empty");
  const ready = $("sb-ready");
  const preview = $("sb-preview");
  const title = $("sb-title");
  const meta = $("sb-meta");
  const destination = $("sb-destination");
  const hint = $("sb-hint");
  const sendButton = $("sb-send");
  const statusLine = $("sb-status");
  const errorLine = $("sb-error");
  const sentLine = $("sb-sent");

  const STEP_LABELS = {
    fetching: "Leyendo el sticker desde StickerBeat…",
    "finding-chat": "Buscando el chat abierto…",
    "uploading-sound": "Subiendo el audio a WhatsApp…",
    sending: "Enviando el sticker…",
    waiting: "Esperando la confirmación de WhatsApp…",
    "opening-forward": "Abriendo el menú de reenvío…",
  };

  function postToPage(message) {
    window.postMessage({ ...message, tag: TAG, to: "page" }, location.origin);
  }

  function errorText(code, detail) {
    switch (code) {
      case "not-ready":
        return "WhatsApp aún está cargando. Espera a que termine de iniciar sesión y vuelve a intentarlo.";
      case "no-open-chat":
        return "Abre el chat de destino en WhatsApp Web y pulsa Enviar de nuevo.";
      case "no-own-chat":
        return "No se encontró tu chat personal. Usa «Chat abierto» en su lugar.";
      case "upload-failed":
        return "WhatsApp rechazó el audio. Vuelve a generar el sticker en StickerBeat.";
      case "send-failed":
        return "WhatsApp no pudo enviar el sticker. Revisa tu conexión e inténtalo otra vez.";
      case "whatsapp-changed":
        return "WhatsApp cambió sus módulos internos. Actualiza la extensión o usa el flujo del móvil.";
      default:
        return `No se pudo enviar el sticker${detail ? `: ${detail}` : "."}`;
    }
  }

  function render() {
    fab.hidden = open;
    badge.hidden = !(pending && !open);
    panel.hidden = !open;

    if (!open) return;

    empty.hidden = Boolean(pending);
    ready.hidden = !pending;

    if (pending) {
      if (preview.getAttribute("src") !== pending.webpUrl) {
        preview.setAttribute("src", pending.webpUrl);
      }
      title.textContent = pending.title || "Sticker de StickerBeat";
      meta.textContent = `${pending.side}×${pending.side} · ${pending.seconds} s de audio`;
    }

    if (busy) {
      sendButton.disabled = true;
      sendButton.textContent = "Enviando…";
      statusLine.textContent = STEP_LABELS[step] || "Enviando…";
    } else if (sent) {
      sendButton.disabled = false;
      sendButton.textContent = "Enviar otra vez";
      statusLine.textContent = "WhatsApp está listo.";
    } else {
      sendButton.disabled = !pageStatus.ready;
      sendButton.textContent = "Enviar sticker";
      if (!statusChecked) {
        statusLine.textContent = "Comprobando WhatsApp…";
      } else if (pageStatus.missing.length > 0) {
        statusLine.textContent = `WhatsApp cambió: faltan ${pageStatus.missing.join(", ")}.`;
      } else if (!pageStatus.ready) {
        statusLine.textContent = "WhatsApp aún está cargando. Espera unos segundos.";
      } else {
        statusLine.textContent = "WhatsApp listo.";
      }
    }

    if (pending) {
      hint.textContent = pageStatus.ready
        ? "Abre el chat de destino. Si eliges «Mi chat y reenviar», WhatsApp abrirá el menú de reenvío."
        : "Espera a que WhatsApp termine de cargar para poder enviar.";
    }

    errorLine.hidden = !error;
    errorLine.textContent = error || "";
    sentLine.hidden = !sent;
    sentLine.textContent = sent
      ? sent.forwarding
        ? "Sticker enviado a tu chat. Elige el destinatario en el menú de reenvío."
        : "Sticker enviado al chat abierto."
      : "";
  }

  function refreshStatus() {
    const id = crypto.randomUUID();
    statusRequestId = id;
    postToPage({ kind: "status", id });
    window.setTimeout(() => {
      if (statusRequestId !== id) return;
      statusChecked = true;
      render();
    }, 1500);
  }

  function openPanel() {
    open = true;
    render();
    refreshStatus();
    loadPending();
  }

  function closePanel() {
    open = false;
    render();
  }

  function loadPending() {
    try {
      chrome.storage.local.get(STORAGE_KEY, (result) => {
        if (chrome.runtime.lastError) return;
        const value = result && result[STORAGE_KEY];
        if (value && value.webpUrl) {
          pending = value;
          open = true;
        }
        render();
      });
    } catch {
      // extensión recargada
    }
  }

  function fetchFiles(item) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        {
          type: "stickerbeat:fetch",
          webpUrl: item.webpUrl,
          audioUrl: item.audioUrl,
        },
        (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (!response || !response.ok) {
            reject(
              new Error(
                (response && response.error) || "No se pudo leer el sticker."
              )
            );
            return;
          }
          resolve(response);
        }
      );
    });
  }

  async function send() {
    if (!pending || busy) return;

    busy = true;
    error = null;
    sent = null;
    step = "fetching";
    render();

    try {
      const files = await fetchFiles(pending);
      const id = crypto.randomUUID();
      requestId = id;
      postToPage({
        kind: "send",
        id,
        webp: files.webp,
        audio: files.audio,
        seconds: pending.seconds,
        side: pending.side,
        destination: destination.value,
      });
    } catch (cause) {
      busy = false;
      step = null;
      error = String((cause && cause.message) || cause);
      render();
    }
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (
      !data ||
      typeof data !== "object" ||
      data.tag !== TAG ||
      data.to !== "content"
    ) {
      return;
    }

    if (data.kind === "status" && data.id === statusRequestId) {
      statusRequestId = null;
      statusChecked = true;
      pageStatus = data.status || { ready: false, missing: [] };
      render();
      return;
    }

    if (data.id !== requestId) return;

    if (data.kind === "progress") {
      step = data.step;
      render();
      return;
    }

    if (data.kind === "sent") {
      busy = false;
      step = null;
      sent = { forwarding: Boolean(data.forwarding) };
      requestId = null;
      try {
        chrome.storage.local.remove(STORAGE_KEY);
      } catch {
        // extensión recargada
      }
      render();
      return;
    }

    if (data.kind === "failed") {
      busy = false;
      step = null;
      error = errorText(data.code, data.detail);
      requestId = null;
      render();
    }
  });

  fab.addEventListener("click", openPanel);
  closeButton.addEventListener("click", closePanel);
  sendButton.addEventListener("click", () => void send());

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !(STORAGE_KEY in changes)) return;
      const value = changes[STORAGE_KEY].newValue;
      if (value && value.webpUrl) {
        pending = value;
        error = null;
        sent = null;
        openPanel();
      } else if (!busy) {
        pending = null;
        render();
      }
    });
  } catch {
    // extensión recargada
  }

  try {
    chrome.runtime.onMessage.addListener((message) => {
      if (message && message.type === "stickerbeat:toggle-panel") {
        if (open) closePanel();
        else openPanel();
      }
    });
  } catch {
    // extensión recargada
  }

  // Evita que los clics del panel activen el foco del chat de WhatsApp.
  for (const type of ["pointerdown", "mousedown", "click"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }

  setInterval(() => {
    if (!host.isConnected) document.documentElement.appendChild(host);
  }, 1500);

  loadPending();
  render();
})();
