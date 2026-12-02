const WHATSAPP = "https://web.whatsapp.com/";

async function focusWhatsApp() {
  const [existing] = await chrome.tabs.query({ url: `${WHATSAPP}*` });
  if (existing && existing.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) {
      try {
        await chrome.windows.update(existing.windowId, { focused: true });
      } catch {
        // la ventana pudo cerrarse
      }
    }
    return existing.id;
  }
  const tab = await chrome.tabs.create({ url: WHATSAPP });
  return tab.id;
}

async function fetchBase64(url) {
  let response;
  try {
    response = await fetch(url, { cache: "no-store" });
  } catch {
    throw new Error(
      "No se pudo conectar con StickerBeat. Comprueba que `npm run dev` siga abierto en http://localhost:3000."
    );
  }
  if (!response.ok) {
    throw new Error(
      `StickerBeat devolvió HTTP ${response.status}. Vuelve a generar el sticker.`
    );
  }

  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(
      null,
      bytes.subarray(i, i + chunk)
    );
  }
  return btoa(binary);
}

chrome.action.onClicked.addListener(async (tab) => {
  try {
    const id = await focusWhatsApp();
    if (id !== undefined) {
      setTimeout(() => {
        chrome.tabs
          .sendMessage(id, { type: "stickerbeat:toggle-panel" })
          .catch(() => undefined);
      }, 900);
    }
  } catch {
    // sin permiso o pestaña cerrada
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return;

  if (message.type === "stickerbeat:open-whatsapp") {
    focusWhatsApp()
      .then((tabId) => sendResponse({ ok: true, tabId }))
      .catch((error) =>
        sendResponse({
          ok: false,
          error: String((error && error.message) || error),
        })
      );
    return true;
  }

  if (message.type === "stickerbeat:fetch") {
    Promise.all([
      fetchBase64(message.webpUrl),
      fetchBase64(message.audioUrl),
    ])
      .then(([webp, audio]) => sendResponse({ ok: true, webp, audio }))
      .catch((error) =>
        sendResponse({
          ok: false,
          error: String((error && error.message) || error),
        })
      );
    return true;
  }
});
