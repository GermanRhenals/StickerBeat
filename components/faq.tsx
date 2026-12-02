import { IconChevron, IconInfo } from "./icons";

const FAQS = [
  {
    q: "¿WhatsApp ya permite stickers con sonido?",
    a: "Sí. WhatsApp empezó a activarlos de forma gradual a finales de 2026. Se crean dentro de la app: eliges un video o una foto y añades el audio original, un efecto, un archivo o tu voz. En stickers creados desde video, el audio original dura como máximo 5 segundos y llega silenciado hasta que el destinatario toca el altavoz.",
  },
  {
    q: "¿Por qué el archivo .webp no trae el audio?",
    a: "Porque el audio no viaja dentro del WebP: un sticker con sonido son dos piezas (la imagen animada y un clip Ogg/Opus) que WhatsApp une en el mensaje. StickerBeat genera ese par (WebP con EXIF sound-sha256 + Ogg/Opus) para la extensión de WhatsApp Web. El WebP clásico que descargas sigue siendo mudo y sirve para apps de stickers; los paquetes de terceros todavía no admiten audio.",
  },
  {
    q: "¿Puedo enviar el sticker con sonido desde WhatsApp Web?",
    a: "Sí, con la extensión companion incluida en la carpeta extension/ del proyecto. La cargas una vez en chrome://extensions con el modo desarrollador, creas el sticker en StickerBeat y pulsas «Abrir WhatsApp Web con este sticker». La extensión sube el WebP y el audio por separado y los envía con el mecanismo interno de WhatsApp, así que llega como sticker y no como video. Es una herramienta no oficial: puede romperse cuando WhatsApp actualice y su uso corre por tu cuenta.",
  },
  {
    q: "¿Cómo lo envío como sticker en WhatsApp?",
    a: "En WhatsApp Web: instala la extensión, abre el chat de destino y pulsa «Enviar sticker» en el panel de StickerBeat. En el móvil: descarga la fuente .mp4, abre WhatsApp → Stickers → Crear, elige el video y conserva el audio original. Para el sticker clásico: descarga el .webp y ábrelo con una app como Sticker Maker o Sticker.ly, añádelo a un paquete y envíalo desde WhatsApp.",
  },
  {
    q: "¿Funciona con YouTube, TikTok e Instagram?",
    a: "Sí, con videos públicos. Algunas plataformas bloquean descargas automáticas o piden iniciar sesión; si eso pasa, puedes subir el video desde tu dispositivo. También puedes añadir cookies en .data/cookies.txt para contenido que requiera sesión.",
  },
  {
    q: "¿Qué límites tiene el sticker?",
    a: "El WebP debe ser 512×512 px, pesar menos de 500 KB y durar como máximo 10 segundos. El sticker con sonido creado desde video usa hasta 5 s de audio original. StickerBeat recorta el WebP y el clip a 10 s, genera la fuente de sonido a 5 s y baja la calidad automáticamente si el WebP pesa demasiado. El clip se genera en 720×720 y el GIF en 480×480.",
  },
  {
    q: "¿Mis videos se guardan en algún servidor?",
    a: "Se guardan temporalmente en el equipo donde corre la app, dentro de la carpeta .data, y se borran automáticamente a las 3 horas. No se envían a servicios de terceros más allá de la descarga del video original.",
  },
  {
    q: "¿Es legal descargar estos videos?",
    a: "Depende del contenido y de tu país. Usa solo videos propios, con licencia libre o para los que tengas permiso, y respeta las condiciones de cada plataforma. Esta herramienta es para uso personal y creativo.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="section faq-section">
      <div className="section-heading">
        <span className="eyebrow">Dudas frecuentes</span>
        <h2>Lo que conviene saber</h2>
        <p>Sin letra pequeña. Especialmente lo de los stickers con sonido.</p>
      </div>

      <div className="faq-list">
        {FAQS.map((item) => (
          <details key={item.q} className="faq-item">
            <summary>
              <span>{item.q}</span>
              <IconChevron size={18} className="faq-chevron" />
            </summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>

      <div className="faq-note">
        <IconInfo size={16} />
        <span>
          StickerBeat no está afiliado a WhatsApp, YouTube, TikTok ni Meta.
          WhatsApp es una marca de Meta Platforms, Inc.
        </span>
      </div>
    </section>
  );
}
