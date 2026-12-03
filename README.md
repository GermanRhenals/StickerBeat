# StickerBeat

Convierte videos de YouTube, TikTok, Instagram y otras plataformas en **stickers para WhatsApp**. Eliges el momento exacto con un timeline, ajustas el encuadre cuadrado y obtienes:

- **Sticker nativo para WhatsApp Web**: WebP animado 512×512 + audio Ogg/Opus de hasta 5 s, listo para la extensión companion.
- **Fuente MP4 para sticker con sonido en el móvil**: 512×512 px y hasta 5 s, con el audio original, para el creador nativo de WhatsApp.
- **Sticker WebP animado** de 512×512 px (el formato clásico de los paquetes de stickers).
- **Clip MP4 cuadrado** de 720×720 con el **audio original**, para enviarlo como video.
- **GIF** de 480×480, sin sonido.

> **Sobre el sonido:** desde finales de 2026 WhatsApp despliega los stickers con sonido nativos. El audio no viaja dentro del WebP: WhatsApp une un WebP animado y un clip Ogg/Opus en el mismo mensaje. En el móvil se crean con WhatsApp → Stickers → Crear. En WhatsApp Web no existe un creador oficial, así que el proyecto incluye una **extensión companion no oficial** que envía ese par WebP + Ogg/Opus como sticker nativo. Si prefieres no usar la extensión, tienes la fuente MP4 de 5 s para el móvil, el WebP clásico y el clip para enviar como video.

En modo local, `yt-dlp` y `ffmpeg` procesan los videos en tu equipo. Si usas la web publicada en GitHub Pages, el navegador envía el enlace o el archivo al backend Node que configures; GitHub Pages solo aloja la interfaz estática.

---

## Requisitos

- **Node.js 20.9 o superior** (probado con Node 24).
- **Windows, macOS o Linux**.
- Espacio en disco para los videos temporales y las herramientas (unos 150 MB para ffmpeg).

`yt-dlp` y `ffmpeg` se pueden instalar automáticamente en la carpeta `.tools/`.

## Puesta en marcha

```bash
# 1. Instala las dependencias de Node
npm install

# 2. Descarga yt-dlp + ffmpeg/ffprobe en .tools/
npm run setup:tools

# 3. Arranca el servidor de desarrollo
npm run dev
```

Abre <http://localhost:3000>.

En macOS/Linux, `setup:tools` descarga `yt-dlp` pero espera que `ffmpeg` y `ffprobe` estén en el `PATH`:

```bash
# macOS
brew install ffmpeg

# Debian/Ubuntu
sudo apt install ffmpeg
```

### Comprobar que todo está listo

```bash
curl http://localhost:3000/api/health
```

Debe devolver `"ok": true` y la versión de `ffmpeg`, `ffprobe` y `yt-dlp`. La interfaz muestra un aviso si falta alguna herramienta.

## Cómo se usa

1. **Elige el video**: pega un enlace público o sube un archivo (MP4, MOV, WebM, MKV, AVI u OGV).
2. **Recorta el momento**: arrastra los bordes del timeline, elige una duración rápida, decide si rellena el cuadrado o ajusta el video completo y previsualiza el resultado.
3. **Envía o descarga**: manda el sticker con sonido desde WhatsApp Web con la extensión, o descarga la fuente para el móvil, el WebP clásico, el clip MP4 o el GIF. En móviles compatibles, el botón de compartir abre el menú del sistema (Web Share API).

### Enviar el sticker a WhatsApp

**WhatsApp Web (sticker con sonido nativo).** Es la vía para enviarlo desde el ordenador sin que llegue como video.

1. Instala la extensión una vez: abre `chrome://extensions`, activa el **modo desarrollador**, pulsa **Cargar descomprimida** y elige la carpeta `extension/`. Más detalles en [`extension/README.md`](extension/README.md).
2. Crea el sticker y pulsa **Abrir WhatsApp Web con este sticker** en la tarjeta de WhatsApp Web.
3. Abre el chat de destino y pulsa **Enviar sticker** en el panel flotante de StickerBeat.
4. El sticker llega con altavoz y suena al tocarlo, igual que uno creado en el móvil.

> La extensión es **no oficial**: usa módulos internos de WhatsApp Web que pueden cambiar. Su uso podría incumplir los términos de WhatsApp y exponer la cuenta a una restricción. Si no quieres asumir ese riesgo, usa el flujo del móvil.

**Sticker con sonido en el móvil.** Si tu versión de WhatsApp ya muestra la opción:

1. Descarga la fuente `sticker-sonido-*.mp4` (512×512, hasta 5 s).
2. Abre WhatsApp → **Stickers** → **Crear** y elige ese video de tu galería.
3. Toca el botón de audio y conserva el **audio original**.
4. Envía el sticker. Llega silenciado y el destinatario lo escucha al tocar el altavoz; el audio se repite hasta 3 veces.

La opción **Crear** y el botón de audio están en despliegue gradual en Android e iOS. Los paquetes de stickers de terceros siguen sin admitir audio: el sonido solo se añade desde el creador de WhatsApp.

**Sticker clásico (WebP).** WhatsApp no importa archivos `.webp` directamente desde la galería en todos los teléfonos. El flujo habitual es:

1. Descarga el `.webp`.
2. Ábrelo con una app de stickers como **Sticker Maker** o **Sticker.ly**.
3. Añádelo a un paquete y envíalo desde WhatsApp.

**Archivos del sticker con sonido.** En los resultados puedes descargar el
WebP nativo y el audio Ogg/Opus por separado. Son los dos componentes del
mensaje nativo; adjuntarlos manualmente no los une como un sticker con sonido.
Para el móvil, usa la fuente MP4 con el creador de stickers de WhatsApp.

**Como video.** El **clip MP4** se envía directo desde el chat con el adjunto de video y conserva el audio. Es la alternativa si no quieres usar la extensión ni el creador del móvil, pero WhatsApp lo entrega como video, no como sticker.

## Límites y comportamiento

| Elemento | Límite |
| --- | --- |
| Video de origen | 30 minutos |
| Archivo subido | 150 MB |
| Duración del sticker/clip | 10 segundos |
| Selección mínima | 0,4 segundos |
| Fuente para sticker con sonido | 512×512, hasta 5 s de audio original |
| Sticker nativo (WhatsApp Web) | WebP 512×512 + Ogg/Opus mono 48 kHz, ≤ 5 s |
| WebP con audio | 512×512 px, objetivo ≤ 500 KB (incluye EXIF) |
| Clip MP4 | 720×720, H.264 + AAC |
| GIF | 480×480, 12 fps |
| Retención de archivos | 3 horas (limpieza automática) |

- El sticker con sonido (nativo y fuente MP4) se recorta a 5 s porque es el máximo de audio original que WhatsApp admite en un sticker creado desde video. El WebP clásico y el clip conservan la selección de hasta 10 s.
- Si el video no tiene audio, el sticker nativo se genera con un silencio válido y la app lo avisa.
- Si el WebP supera el objetivo, la app reintenta con menos FPS y calidad, e incluso con un tamaño menor.
- Los videos se normalizan a MP4 H.264/AAC para que el navegador pueda previsualizarlos y hacer *seek*.
- La vista previa del servidor admite peticiones HTTP `Range`.
- La app limita a 2 descargas y 2 renders simultáneos para no saturar el equipo. En un servidor con poca CPU, configura `STICKERBEAT_RENDER_CONCURRENCY=1` y `STICKERBEAT_FFMPEG_THREADS=1` para reducir el consumo.
- La exportación es asíncrona: el navegador inicia el trabajo y consulta su estado con polling. Así una generación lenta no choca con el timeout del proxy del hosting.

## Plataformas compatibles

YouTube, TikTok, Instagram, Facebook, X/Twitter, Vimeo, Dailymotion, Reddit, Twitch y Streamable. Solo se aceptan enlaces de esos dominios; el resto se rechaza con un error claro.

Algunas plataformas bloquean las descargas automáticas o piden iniciar sesión. En ese caso:

- Usa la pestaña **Subir video** y carga el archivo desde tu dispositivo.
- O exporta las cookies de tu navegador en formato Netscape y guárdalas en `.data/cookies.txt`.

```text
.data/cookies.txt   # formato Netscape, generado con una extensión tipo "Get cookies.txt"
```

También puedes indicar otra ruta con `YTDLP_COOKIES_FILE`.

> Usa solo videos propios, con licencia libre o para los que tengas permiso. Respeta las condiciones de cada plataforma.

## Configuración

Copia `.env.example` a `.env.local` si necesitas cambiar rutas:

| Variable | Descripción |
| --- | --- |
| `DATA_DIR` | Carpeta de datos temporales (por defecto `.data`). |
| `FFMPEG_PATH` | Ruta explícita a `ffmpeg`. |
| `FFPROBE_PATH` | Ruta explícita a `ffprobe`. |
| `YTDLP_PATH` | Ruta explícita a `yt-dlp`. |
| `YTDLP_COOKIES_FILE` | Ruta a un archivo de cookies en formato Netscape. |
| `STICKERBEAT_ALLOWED_ORIGIN` | Origen de la web que puede llamar la API (se aplica al compilar el backend). |
| `STICKERBEAT_RENDER_CONCURRENCY` | Renders simultáneos (por defecto 2; usa 1 en servidores con poca CPU). |
| `STICKERBEAT_FFMPEG_THREADS` | Hilos por proceso de ffmpeg (vacío = automático; usa 1 en servidores con poca CPU). |

Si no se indica nada, la app busca las herramientas en `.tools/` y después en el `PATH`.

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/ping` | Señal mínima sin procesos externos, usada por el health check de Render. |
| `GET` | `/api/health` | Estado de las herramientas y límites. |
| `POST` | `/api/resolve` | `{ "url": "..." }` → devuelve `{ jobId }` con HTTP 202 e inicia la descarga en segundo plano. |
| `GET` | `/api/resolve/[jobId]` | Estado `processing`, `completed` (incluye `asset`) o `failed` (incluye `error`). |
| `POST` | `/api/upload` | `multipart/form-data` con el campo `file`. |
| `GET`/`HEAD` | `/api/media/[id]` | Video normalizado, con soporte de `Range`. |
| `GET`/`HEAD` | `/api/thumb/[id]` | Miniatura JPEG. |
| `POST` | `/api/export` | `{ assetId, start, end, focusX, focusY, mode, fps }` → devuelve `{ jobId }` con HTTP 202 e inicia la generación en segundo plano. |
| `GET` | `/api/export/[jobId]` | Estado `processing`, `completed` (incluye `result`) o `failed` (incluye `error`). |
| `GET`/`HEAD` | `/api/output/[jobId]/[file]` | Descarga `sound-sticker.mp4`, `sound-sticker.webp`, `sound-sticker.ogg`, `sticker.webp`, `clip.mp4` o `clip.gif`. Añade `?download=1` para forzar la descarga. |

Los errores devuelven `{ error, code, hint? }` con un mensaje en español y, cuando aplica, una pista para resolverlo.

## Estructura del proyecto

```text
app/
  api/              Rutas HTTP (health, resolve, upload, media, thumb, export, output)
  page.tsx          Landing + estudio
  globals.css       Sistema de diseño
components/         Interfaz del estudio (formulario, editor, timeline, resultados)
lib/
  client/           Cliente HTTP del navegador
  server/           yt-dlp, ffmpeg, assets, jobs, cola, limpieza, errores
  shared/           Tipos, constantes y utilidades comunes
scripts/
  setup-tools.mjs        Descarga yt-dlp y ffmpeg
  ensure-next-wasm.mjs   Fallback WASM para equipos con SWC bloqueado
  smoke-test.mjs         Prueba end-to-end contra un servidor local
extension/
  manifest.json          Extensión MV3 para WhatsApp Web
  page.js                Puente con los módulos internos de WhatsApp
  content.js             Panel flotante dentro de WhatsApp Web
  stickerbeat.js         Puente con la página de StickerBeat
  background.js          Descarga local y apertura de WhatsApp Web
  README.md              Instalación y uso de la extensión
.data/              Videos, miniaturas, assets y trabajos temporales (ignorado por git)
.tools/             Binarios de ffmpeg/ffprobe/yt-dlp (ignorado por git)
```

## Pruebas

```bash
# Chequeo de tipos
npm run typecheck

# Compilación de producción
npm run build

# Prueba end-to-end con el servidor ya arrancado
npm run smoke
```

`npm run smoke` usa `.data/test-source.mp4` o la ruta que pases con `--video`. Si no existe, genera uno de prueba con `ffmpeg`:

```bash
mkdir -p .data
.tools/ffmpeg -y -f lavfi -i "testsrc2=size=720x1280:rate=30" \
  -f lavfi -i "sine=frequency=440:sample_rate=44100" -t 4 \
  -c:v libx264 -preset veryfast -pix_fmt yuv420p -c:a aac -b:a 128k \
  .data/test-source.mp4
```

## Producción

```bash
npm run build
npm start
```

## Despliegue en GitHub Pages

El workflow `.github/workflows/pages.yml` habilita GitHub Pages y publica la
interfaz estática de `pages-site/` en
`https://germanrhenals.github.io/StickerBeat/`. Para configurarlo:

1. En **Settings → Pages → Build and deployment**, elige **Source: GitHub
   Actions**. No uses *Deploy from a branch*: en ese modo Pages publica el
   README con Jekyll y sobrescribe la interfaz.
2. En Render, crea un **Blueprint** desde este repositorio. Render usará
   `render.yaml` y `Dockerfile` para desplegar el backend con Node, FFmpeg y
   yt-dlp. El Blueprint configura CORS para el dominio de Pages.
3. Cuando el servicio termine de desplegarse, abre
   `https://<tu-servicio>.onrender.com/api/health`; debe responder
   `"ok": true`.
4. En los ajustes del repositorio de GitHub, abre **Settings → Secrets and
   variables → Actions → Variables** y crea `STICKERBEAT_API_URL` con el
   origen del servicio de Render, por ejemplo
   `https://stickerbeat-api.onrender.com`, sin rutas ni barra final.
5. En **Actions**, vuelve a ejecutar **Deploy StickerBeat to GitHub Pages**.
   El workflow pasa `STICKERBEAT_API_URL` al build como
   `NEXT_PUBLIC_API_URL`.

El Blueprint usa el plan gratuito de Render para pruebas: puede dormirse por
inactividad y tardar en responder; FFmpeg también puede quedarse corto de
recursos. El disco temporal no es persistente, lo cual es suficiente para
probar la generación, pero los archivos se pierden al reiniciar el servicio.
Algunas plataformas bloquean descargas automáticas desde servidores gratuitos;
si ocurre, usa la opción **Subir video**.
El health check de Render usa `/api/ping`, que no ejecuta herramientas externas;
`/api/health` sigue siendo la comprobación completa para la interfaz. La
exportación es asíncrona y puede tardar varios minutos en el plan gratuito.
Para un uso confiable, cambia el servicio a un plan con recursos adecuados.

GitHub Pages no ejecuta las rutas `/api`, `yt-dlp` ni FFmpeg. Sin
`STICKERBEAT_API_URL`, la página se publica pero deshabilita la creación de
stickers y muestra que falta conectar el backend. Los enlaces y archivos que se
procesan desde Pages se envían al backend configurado; no se procesan solo en
el navegador. La extensión de WhatsApp Web incluida sigue limitada a la app
local y requiere configuración adicional para el sitio publicado.

Notas importantes:

- Necesita un servidor Node con **disco escribible** y procesos de larga duración; no es apto para funciones serverless con límites estrictos de tiempo.
- Ajusta `DATA_DIR` a un volumen persistente si quieres conservar la caché temporal. Aun así, los archivos se borran a las 3 horas.
- Si despliegas detrás de un proxy, permite subidas de hasta 150 MB y tiempos de espera amplios para `/api/resolve` y `/api/export`.
- Mantén `yt-dlp` actualizado (`npm run setup:tools -- --force`) cuando alguna plataforma cambie.

## Solución de problemas

**`Failed to load SWC binary for win32/x64` en Windows**

Smart App Control (o un antivirus) puede bloquear el binario nativo de SWC que usa Next.js. El proyecto incluye un fallback WASM oficial: `predev` y `prebuild` copian `@next/swc-wasm-nodejs` dentro de `node_modules/next/wasm` y los scripts arrancan con `--webpack`. No elimines ese fallback sin comprobar que el binario nativo vuelve a funcionar.

**`No se encontró "ffmpeg"`**

Ejecuta `npm run setup:tools` o define `FFMPEG_PATH`/`FFPROBE_PATH`. Después recarga la página.

**La plataforma pide verificación anti-bots o inicio de sesión**

Añade `.data/cookies.txt` o sube el video directamente. La app muestra un aviso y cambia a la pestaña de subida cuando detecta este caso.

**No veo “Crear” o el botón de audio en WhatsApp**

Los stickers con sonido están en despliegue gradual. Actualiza WhatsApp desde la tienda oficial y revisa la bandeja de stickers dentro de un chat. Si tu cuenta todavía no tiene la función, usa la extensión de WhatsApp Web o descarga el clip MP4 y envíalo como video: conserva el audio y se reproduce al abrirlo. No instales versiones modificadas de WhatsApp.

**La app dice “Extensión no detectada”**

Recarga la pestaña de StickerBeat después de instalar o actualizar la extensión. Comprueba que esté habilitada en `chrome://extensions` y que la página sea `http://localhost:3000` o `http://127.0.0.1:3000`. La extensión solo se activa en esos orígenes.

**La extensión falla con “WhatsApp cambió: faltan …”**

WhatsApp renombró o movió sus módulos internos. La extensión necesita una actualización; mientras tanto, usa el flujo del móvil con la fuente MP4. No es un error de tu sticker.

**“No se pudo conectar con StickerBeat” en la extensión**

El servidor local no está corriendo o cambió de puerto. Ejecuta `npm run dev` y vuelve a generar el sticker. Los archivos se borran a las 3 horas.

**El sticker pesa más de 500 KB**

Acorta la selección, baja los FPS o elige una zona con menos movimiento. La app ya reintenta automáticamente con menor calidad, pero WhatsApp puede rechazar archivos que superen su límite.

## Autor

Creado y desarrollado por **German Rhenals** ([@GermanRhenals](https://github.com/GermanRhenals)).

## Aviso legal

StickerBeat no está afiliado a WhatsApp, Meta, YouTube, TikTok ni a las demás plataformas mencionadas. WhatsApp es una marca de Meta Platforms, Inc. La extensión para WhatsApp Web es una herramienta no oficial que usa módulos internos del sitio; puede dejar de funcionar tras una actualización y su uso corre por cuenta de quien la instala. Usa la herramienta con contenido propio o con permiso.
