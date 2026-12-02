/**
 * WhatsApp Web escucha teclado, pegado y foco en toda la página para enviarlos
 * al cuadro de chat. Sin este filtro, lo que se escribe o pega en el panel de
 * StickerBeat también acabaría en el mensaje. Corre en el mundo de la página
 * antes que los scripts de WhatsApp.
 */
(() => {
  const HOST_ID = "stickerbeat-panel";
  const TYPES = new Set([
    "keydown",
    "keyup",
    "keypress",
    "beforeinput",
    "input",
    "paste",
    "copy",
    "cut",
    "focusin",
    "focusout",
    "compositionstart",
    "compositionupdate",
    "compositionend",
  ]);

  const fromPanel = (event) =>
    event
      .composedPath()
      .some((node) => node && node.id === HOST_ID);

  const pageWide = (target) =>
    target === window ||
    target === document ||
    target === document.documentElement ||
    target === document.body;

  const wrappers = new WeakMap();
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;

  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (!listener || !TYPES.has(type) || !pageWide(this)) {
      return add.call(this, type, listener, options);
    }

    let wrapper = wrappers.get(listener);
    if (!wrapper) {
      wrapper = function (event) {
        if (fromPanel(event)) return;
        if (typeof listener === "function") return listener.call(this, event);
        return listener.handleEvent(event);
      };
      wrappers.set(listener, wrapper);
    }
    return add.call(this, type, wrapper, options);
  };

  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    return remove.call(
      this,
      type,
      (listener && wrappers.get(listener)) || listener,
      options
    );
  };
})();
