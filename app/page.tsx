import type { Metadata, Viewport } from "next";
import { Studio } from "@/components/studio";
import { Faq } from "@/components/faq";
import { BrandLogo } from "@/components/brand";
import {
  IconArrowRight,
  IconCheck,
  IconFilm,
  IconImage,
  IconInfo,
  IconMusic,
  IconScissors,
  IconSparkles,
  IconUpload,
  IconWhatsApp,
} from "@/components/icons";

export const metadata: Metadata = {
  title: "StickerBeat · Stickers para WhatsApp desde cualquier video",
  description:
    "Convierte videos de YouTube, TikTok o Instagram en stickers para WhatsApp. Elige el momento exacto y envíalo con sonido desde WhatsApp Web o descarga la fuente para el móvil, el WebP y el clip MP4.",
  applicationName: "StickerBeat",
  keywords: [
    "sticker WhatsApp",
    "sticker con sonido",
    "video a sticker",
    "YouTube a sticker",
    "TikTok a sticker",
  ],
  openGraph: {
    title: "StickerBeat · Stickers para WhatsApp desde cualquier video",
    description:
      "Pega un enlace, recorta el momento y envía tu sticker con sonido nativo desde WhatsApp Web, o descarga la fuente para el móvil.",
    type: "website",
    locale: "es_ES",
  },
};

export const viewport: Viewport = {
  themeColor: "#07080c",
  width: "device-width",
  initialScale: 1,
};

function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="art-glow" />
      <div className="art-phone">
        <div className="art-notch" />
        <div className="art-chat-head">
          <span className="art-avatar">💬</span>
          <div>
            <strong>Amigos</strong>
            <span>en línea</span>
          </div>
        </div>
        <div className="art-chat-body">
          <div className="art-bubble">mira este sticker 👀</div>
          <div className="art-sticker-card">
            <span className="art-emoji">😹</span>
            <div className="art-wave">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <span className="art-duration">0:03</span>
          </div>
          <div className="art-bubble art-bubble-me">jajaja 🔥</div>
        </div>
      </div>

      <div className="art-float art-float-1">
        <IconFilm size={15} /> Fuente con audio
      </div>
      <div className="art-float art-float-2">
        <IconSparkles size={15} /> WebP 512×512
      </div>
      <div className="art-float art-float-3">
        <IconMusic size={15} /> audio nativo
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <div className="page-glow" aria-hidden="true" />

      <header className="site-header" id="top">
        <div className="container header-inner">
          <a href="#top" className="brand-link" aria-label="StickerBeat, inicio">
            <BrandLogo />
          </a>
          <nav className="site-nav" aria-label="Navegación principal">
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#faq">Preguntas</a>
            <a href="#estudio" className="button button-primary button-small">
              Crear sticker
            </a>
          </nav>
        </div>
      </header>

      <main className="container">
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-badge">
              <span className="pulse-dot" />
              Stickers para WhatsApp · con y sin sonido
            </span>

            <h1>
              Convierte cualquier video en un{" "}
              <span className="gradient-text">sticker</span> para WhatsApp.
            </h1>

            <p className="hero-sub">
              Pega el enlace de YouTube, TikTok o Instagram, elige el momento
              exacto y envíalo como sticker con sonido desde WhatsApp Web con
              nuestra extensión. También te damos la fuente MP4 de 5 s para el
              móvil, el WebP clásico y un clip con audio.
            </p>

            <div className="hero-actions">
              <a href="#estudio" className="button button-primary button-large">
                Crear mi sticker <IconArrowRight size={19} />
              </a>
              <a href="#como-funciona" className="button button-ghost button-large">
                Ver cómo funciona
              </a>
            </div>

            <div className="hero-note">
              <IconInfo size={15} />
              <span>
                WhatsApp Web no crea stickers con sonido por sí solo. La
                extensión de StickerBeat envía el WebP y el audio como sticker
                nativo; si prefieres el móvil, usa la fuente MP4 de 5 s.
              </span>
            </div>

            <ul className="trust-row">
              <li>
                <IconCheck size={15} /> Sin registro
              </li>
              <li>
                <IconCheck size={15} /> 512×512 listo para WhatsApp
              </li>
              <li>
                <IconCheck size={15} /> Se borra a las 3 h
              </li>
            </ul>
          </div>

          <HeroArt />
        </section>

        <Studio />

        <section id="como-funciona" className="section how-section">
          <div className="section-heading">
            <span className="eyebrow">Así de simple</span>
            <h2>Tres pasos. Cero complicaciones.</h2>
            <p>
              Todo ocurre en tu equipo: la app procesa el video con ffmpeg de
              forma local, sin subirlo a servicios externos.
            </p>
          </div>

          <div className="how-grid">
            <article className="how-card">
              <span className="how-number">01</span>
              <span className="how-icon how-icon-1">
                <IconUpload size={22} />
              </span>
              <h3>Pega el enlace</h3>
              <p>
                Funciona con YouTube, TikTok, Instagram, Facebook, X y Vimeo. Si
                la plataforma bloquea la descarga, sube el archivo tú mismo.
              </p>
            </article>

            <article className="how-card">
              <span className="how-number">02</span>
              <span className="how-icon how-icon-2">
                <IconScissors size={22} />
              </span>
              <h3>Recorta el momento</h3>
              <p>
                Arrastra los bordes del timeline, elige la duración y ajusta el
                encuadre cuadrado. Previsualiza el looping antes de exportar.
              </p>
            </article>

            <article className="how-card">
              <span className="how-number">03</span>
              <span className="how-icon how-icon-3">
                <IconWhatsApp size={22} />
              </span>
              <h3>Envía o descarga</h3>
              <p>
                Con la extensión, manda el sticker con sonido nativo desde
                WhatsApp Web. También obtienes la fuente .mp4 de 5 s para el
                móvil, el sticker .webp, el clip con audio y un GIF.
              </p>
            </article>
          </div>

          <div className="how-banner">
            <div className="how-banner-left">
              <span className="how-banner-icon">
                <IconMusic size={20} />
              </span>
              <div>
                <strong>¿Y el sonido?</strong>
                <p>
                  En WhatsApp Web, la extensión envía el WebP con su audio
                  Ogg/Opus como sticker nativo. En el móvil, descarga la fuente
                  MP4 de 5 s, ábrela en Stickers → Crear y conserva el audio
                  original.
                </p>
              </div>
            </div>
            <span className="how-banner-badge">
              <IconFilm size={15} /> Web + móvil
            </span>
          </div>
        </section>

        <Faq />
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <BrandLogo />
            <p>
              Stickers y clips para compartir. Hecho para quienes se expresan
              con videos, no con palabras.
            </p>
          </div>
          <div className="footer-meta">
            <p className="footer-tech">
              <IconImage size={15} /> Next.js · ffmpeg · yt-dlp
            </p>
            <p className="footer-credit">
              Creado y desarrollado por{" "}
              <a
                href="https://github.com/GermanRhenals"
                target="_blank"
                rel="noreferrer"
              >
                German Rhenals
              </a>
            </p>
            <p className="footer-legal">
              Usa solo contenido propio o con permiso. No estamos afiliados a
              WhatsApp, Meta, YouTube ni TikTok.
            </p>
            <a href="#estudio" className="footer-link">
              Crear un sticker <IconArrowRight size={15} />
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
