/**
 * Puente con los módulos internos de WhatsApp Web. WhatsApp no tiene una API
 * pública para stickers con sonido, así que subimos el audio y enviamos el
 * sticker igual que lo hace su editor interno. Corre en el mundo de la página
 * (MAIN) para poder usar `window.require` / `importNamespace`.
 *
 * Los nombres de los módulos cambian entre versiones de WhatsApp. `missingModules()`
 * informa cuáles faltan para que el panel pueda avisar en vez de fallar en silencio.
 */
(() => {
  const TAG = "stickerbeat-bridge";
  const SOUND_FLAGS = [
    "sound_stickers_consumption_enabled",
    "sound_stickers_creation_enabled",
    "sound_stickers_audio_playing_enabled",
  ];

  const REQUIRED = [
    "WAWebChatCollection",
    "WAWebMsgCollection",
    "WAWebMediaPrep",
    "WAWebMediaOpaqueData",
    "WAWebUploadManager",
    "WAWebMmsMediaTypes",
    "WAWebSoundStickerUtils",
    "WAWebABProps",
    "WAWebModalManager",
    "WAWebStateUtils",
    "WAWebUserPrefsMeUser",
    "WAWebFindChatAction",
    "WAWebSendMsgResultAction",
    "WAWebAck",
    "react",
  ];

  class WhatsAppError extends Error {
    constructor(code, detail) {
      super(detail || code);
      this.name = "WhatsAppError";
      this.code = code;
    }
  }

  function post(to, message, transfer = []) {
    window.postMessage(
      { ...message, tag: TAG, to },
      location.origin,
      transfer
    );
  }

  function listen(as, handler) {
    window.addEventListener("message", (event) => {
      if (event.source !== window || event.origin !== location.origin) return;
      const data = event.data;
      if (
        !data ||
        typeof data !== "object" ||
        data.tag !== TAG ||
        data.to !== as
      ) {
        return;
      }
      handler(data);
    });
  }

  function loaderReady() {
    return (
      typeof window.require === "function" &&
      typeof window.__d === "function"
    );
  }

  function ns(name) {
    if (typeof window.importNamespace === "function") {
      try {
        const module = window.importNamespace(name);
        if (module) return module;
      } catch {
        // cae a require
      }
    }
    return window.require(name);
  }

  function def(name) {
    const module = ns(name);
    return module && module.default !== undefined ? module.default : module;
  }

  async function load(name, timeoutMs = 15000) {
    try {
      return ns(name);
    } catch {
      // módulo diferido: se carga abajo
    }
    if (typeof window.requireLazy !== "function") {
      throw new WhatsAppError(
        "whatsapp-changed",
        `El módulo ${name} no está disponible`
      );
    }
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            new WhatsAppError(
              "whatsapp-changed",
              `Se agotó el tiempo al cargar ${name}`
            )
          ),
        timeoutMs
      );
      window.requireLazy([name], () => {
        clearTimeout(timer);
        resolve();
      });
    });
    return ns(name);
  }

  function missingModules() {
    if (!loaderReady()) return ["loader"];
    return REQUIRED.filter((name) => {
      try {
        return !ns(name);
      } catch {
        return true;
      }
    });
  }

  let flagsForced = false;

  /** Los stickers con sonido llegan por despliegue gradual; activamos las banderas en este navegador. */
  function enableSoundStickers() {
    if (flagsForced) return;
    try {
      const props = ns("WAWebABProps");
      const original = props.getABPropConfigValue;
      props.getABPropConfigValue = function (name, ...rest) {
        if (SOUND_FLAGS.includes(name)) return true;
        return original.call(this, name, ...rest);
      };
    } catch {
      // algunas versiones solo usan el módulo de gating
    }
    try {
      const gating = ns("WAWebSoundStickerGating");
      gating.isSoundStickerConsumptionEnabled = () => true;
      gating.isSoundStickerCreationEnabled = () => true;
      gating.isSoundStickerPlaybackEnabled = () => true;
    } catch {
      // no está en todas las versiones
    }
    flagsForced = true;
  }

  function openChat() {
    return ns("WAWebChatCollection").ChatCollection.getActive() || null;
  }

  async function ownChat() {
    const me = ns("WAWebUserPrefsMeUser");
    const chats = ns("WAWebChatCollection").ChatCollection;
    let firstWid = null;

    for (const getter of [
      "getMaybeMePnUser",
      "getMeUserOrThrow",
      "getMaybeMeLidUser",
    ]) {
      try {
        const wid = me[getter] && me[getter]();
        if (!wid) continue;
        if (!firstWid) firstWid = wid;
        const chat =
          chats.get(wid) || chats.get(String(wid._serialized || wid));
        if (chat) return chat;
      } catch {
        // prueba el siguiente getter
      }
    }

    if (!firstWid) throw new WhatsAppError("no-own-chat");
    const result = await ns("WAWebFindChatAction").findOrCreateLatestChat(
      firstWid,
      "forwardSelectedModals"
    );
    return (result && result.chat) || result;
  }

  function toBase64(value) {
    if (value == null) return undefined;
    if (typeof value === "string") return value;
    const bytes =
      value instanceof ArrayBuffer
        ? new Uint8Array(value)
        : new Uint8Array(value.buffer);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }

  async function sha256(bytes) {
    return toBase64(await crypto.subtle.digest("SHA-256", bytes));
  }

  const silentQpl = new Proxy({}, { get: () => () => undefined });

  async function uploadSound(audio, seconds, chat) {
    const types = ns("WAWebMmsMediaTypes").MEDIA_TYPES;
    let uploadOrigin = 1;
    try {
      uploadOrigin = def("WAWebMediaGetUploadOriginForChat")(chat);
    } catch {
      // origen por defecto
    }

    const params = {
      blob: audio,
      type: types.AUDIO,
      signal: new AbortController().signal,
      uploadQpl: silentQpl,
      uploadOrigin,
      fileOrigin: undefined,
      userUploadAttemptCount: 0,
      forwardedFromWeb: false,
      isViewOnce: false,
      isHdPhoto: false,
    };

    let result;
    try {
      try {
        const metrics = def("WAWebCreateMediaUploadMetrics")(params);
        result = await def("WAWebUploadManagerMainThread").encryptAndUpload(
          params,
          metrics
        );
      } catch {
        result = await def("WAWebUploadManager").encryptAndUpload(params);
      }
    } catch (cause) {
      throw new WhatsAppError(
        "upload-failed",
        String((cause && cause.message) || cause)
      );
    }

    const bytes = new Uint8Array(await audio.arrayBuffer());
    const stickerAudio = {
      deprecatedMms3Url: result.url || undefined,
      directPath: result.directPath,
      mediaKey: toBase64(result.mediaKey),
      mediaKeyTimestamp: result.mediaKeyTimestamp,
      filehash: await sha256(bytes),
      encFilehash: toBase64(result.encFilehash),
      size: bytes.length,
      mimetype: "audio/ogg; codecs=opus",
      // WhatsApp guarda segundos enteros y falla el envío completo si es fracción.
      duration: Math.max(1, Math.round(seconds)),
    };

    if (!isCompleteSound(stickerAudio)) {
      throw new WhatsAppError(
        "upload-failed",
        "WhatsApp no aceptó el audio subido"
      );
    }
    return stickerAudio;
  }

  function isCompleteSound(stickerAudio) {
    try {
      return (
        ns("WAWebSoundStickerUtils").isCompleteStickerAudio(stickerAudio) ===
        true
      );
    } catch {
      return Boolean(stickerAudio.directPath && stickerAudio.mediaKey);
    }
  }

  async function sendSticker(chat, webp, side, stickerAudio) {
    const opaque = await def("WAWebMediaOpaqueData").createFromData(
      webp,
      "image/webp"
    );
    const MediaPrep = def("WAWebMediaPrep");
    const prep = new MediaPrep(
      "sticker",
      Promise.resolve({
        type: "sticker",
        mediaBlob: opaque,
        mimetype: "image/webp",
        size: webp.size,
        fullWidth: side,
        fullHeight: side,
        isAnimated: true,
        emojis: ["🔊"],
      })
    );

    const result = await prep.sendToChat({
      chat,
      options: { stickerAudio },
    });

    const ok = ns("WAWebSendMsgResultAction").SendMsgResult.OK;
    if (!result || result.messageSendResult !== ok) {
      throw new WhatsAppError(
        "send-failed",
        String((result && result.messageSendResult) || "sin resultado")
      );
    }
    return result.msg;
  }

  async function waitForServer(message, timeoutMs = 30000) {
    const ack = ns("WAWebAck").ACK;
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (message.ack >= ack.SENT) return;
      if (message.ack < 0) {
        throw new WhatsAppError("send-failed", `ack ${message.ack}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  async function openForward(message) {
    const React = ns("react");
    const modals = ns("WAWebModalManager");
    const flow = await load("WAWebForwardMessageFlowLoadable");
    let model = message;
    try {
      model = ns("WAWebMsgCollection").MsgCollection.get(message.id) || message;
    } catch {
      // usa el mensaje que tenemos
    }
    const close =
      modals.closeModalManager || (() => modals.ModalManager.close());
    modals.ModalManager.open(
      React.createElement(flow.ForwardMessageFlowLoadable, {
        msgs: [ns("WAWebStateUtils").unproxy(model)],
        onClose: close,
      }),
      { transition: "modal-flow" }
    );
  }

  async function sendSoundSticker(input) {
    const missing = missingModules();
    if (missing.length) {
      throw new WhatsAppError("whatsapp-changed", missing.join(", "));
    }

    enableSoundStickers();
    input.onStep("finding-chat");
    const chat = input.toOwnChat ? await ownChat() : openChat();
    if (!chat) throw new WhatsAppError("no-open-chat");

    input.onStep("uploading-sound");
    const stickerAudio = await uploadSound(input.audio, input.seconds, chat);

    input.onStep("sending");
    const message = await sendSticker(chat, input.webp, input.side, stickerAudio);
    if (!input.forward) return;

    input.onStep("waiting");
    await waitForServer(message);
    input.onStep("opening-forward");
    await openForward(message);
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  let busy = false;

  listen("page", async (message) => {
    if (message.kind === "status") {
      const found = missingModules();
      const signedIn =
        !found.includes("loader") && !found.includes("WAWebChatCollection");
      const missing = signedIn ? found : [];
      post("content", {
        kind: "status",
        id: message.id,
        status: {
          ready: loaderReady() && missing.length === 0,
          missing,
        },
      });
      return;
    }

    if (message.kind !== "send") return;

    if (busy || !loaderReady()) {
      post("content", {
        kind: "failed",
        id: message.id,
        code: "not-ready",
      });
      return;
    }

    busy = true;
    const forward = message.destination !== "open-chat";

    try {
      await sendSoundSticker({
        webp: new Blob([base64ToBytes(message.webp)], {
          type: "image/webp",
        }),
        audio: new Blob([base64ToBytes(message.audio)], {
          type: "audio/ogg; codecs=opus",
        }),
        seconds: message.seconds,
        side: message.side,
        toOwnChat: message.destination === "own-chat-forward",
        forward,
        onStep: (step) =>
          post("content", { kind: "progress", id: message.id, step }),
      });
      post("content", {
        kind: "sent",
        id: message.id,
        forwarding: forward,
      });
    } catch (error) {
      const code =
        error instanceof WhatsAppError ? error.code : "send-failed";
      const detail = String((error && error.message) || error);
      console.warn("[StickerBeat] fallo al enviar:", code, detail, error);
      post("content", {
        kind: "failed",
        id: message.id,
        code,
        detail,
      });
    } finally {
      busy = false;
    }
  });
})();
