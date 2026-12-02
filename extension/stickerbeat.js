/**
 * Content script de la página de StickerBeat. Avisa de que la extensión está
 * instalada y recibe el sticker preparado para guardarlo y abrir WhatsApp Web.
 */
(() => {
  const STORAGE_KEY = "stickerbeatPending";

  document.documentElement.dataset.stickerbeatExtension = "1";

  function notifyReady() {
    window.postMessage(
      { source: "stickerbeat-extension", type: "ready" },
      location.origin
    );
  }

  // La app monta después del content script; repetimos el aviso unos segundos.
  notifyReady();
  window.setTimeout(notifyReady, 400);
  window.setTimeout(notifyReady, 1200);
  window.setTimeout(notifyReady, 2500);

  function localUrl(value) {
    try {
      const url = new URL(String(value));
      const local =
        url.hostname === "localhost" || url.hostname === "127.0.0.1";
      return (
        local && (url.protocol === "http:" || url.protocol === "https:")
      );
    } catch {
      return false;
    }
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (
      !data ||
      typeof data !== "object" ||
      data.source !== "stickerbeat-page" ||
      data.type !== "prepare"
    ) {
      return;
    }

    const payload = data.payload;
    if (
      !payload ||
      !localUrl(payload.webpUrl) ||
      !localUrl(payload.audioUrl)
    ) {
      return;
    }

    const item = {
      jobId: String(payload.jobId || ""),
      title: String(payload.title || "Sticker de StickerBeat").slice(0, 120),
      webpUrl: String(payload.webpUrl),
      audioUrl: String(payload.audioUrl),
      seconds: Math.min(
        5,
        Math.max(1, Math.round(Number(payload.seconds) || 3))
      ),
      side: Math.min(
        512,
        Math.max(128, Math.round(Number(payload.side) || 512))
      ),
      createdAt: Date.now(),
    };

    try {
      chrome.storage.local.set({ [STORAGE_KEY]: item }, () => {
        if (chrome.runtime.lastError) return;
        window.postMessage(
          { source: "stickerbeat-extension", type: "prepared" },
          location.origin
        );
        chrome.runtime.sendMessage(
          { type: "stickerbeat:open-whatsapp" },
          () => void chrome.runtime.lastError
        );
      });
    } catch {
      // La extensión se recargó: la página puede seguir funcionando sin ella.
    }
  });
})();
