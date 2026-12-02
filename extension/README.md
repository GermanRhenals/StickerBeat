# StickerBeat para WhatsApp Web

Extensión de navegador que envía los stickers con sonido de StickerBeat como
**stickers nativos** desde WhatsApp Web. Sin convertir el MP4 en video: sube el
WebP y el audio Ogg/Opus por separado y los une con el mecanismo interno de
WhatsApp.

> [!WARNING]
> Es una herramienta **no oficial**. No está hecha ni aprobada por WhatsApp o
> Meta. Usa módulos internos que pueden cambiar en cualquier actualización, y
> su uso podría incumplir los términos de WhatsApp y exponer tu cuenta a una
> restricción. Úsala bajo tu responsabilidad y con contenido propio.

## Requisitos

- Chrome, Edge, Brave u otro navegador basado en Chromium 120 o superior.
- StickerBeat corriendo en `http://localhost:3000` (`npm run dev`).
- WhatsApp Web con la sesión iniciada.

## Instalación

1. Abre `chrome://extensions`.
2. Activa el **modo desarrollador** (arriba a la derecha).
3. Pulsa **Cargar descomprimida**.
4. Elige la carpeta `extension/` de este proyecto.
5. Fija la extensión en la barra si quieres abrir el panel con un clic.

No necesitas compilar nada: la extensión es JavaScript plano y se carga tal
cual.

## Uso

1. Crea el sticker en StickerBeat y espera a que termine la exportación.
2. En la tarjeta **Enviar desde WhatsApp Web**, pulsa
   **Abrir WhatsApp Web con este sticker**.
3. Si el navegador abre WhatsApp Web en otra pestaña, espera a que cargue.
4. Abre el chat de destino (o tu propio chat).
5. En el panel flotante de StickerBeat elige:
   - **Chat abierto (recomendado)**: envía el sticker al chat que tengas abierto.
   - **Mi chat y reenviar**: lo envía a tu chat y abre el menú de reenvío.
6. Pulsa **Enviar sticker**. El mensaje llega como sticker con altavoz, no como
   video.

El panel también se abre con el icono de la extensión o con el botón flotante
**SB** dentro de WhatsApp Web.

## Cómo funciona

- StickerBeat genera un WebP animado de 512×512 y un audio Ogg/Opus mono a
  48 kHz de hasta 5 s.
- El servidor incrusta en el WebP el bloque EXIF `0x5741` con
  `sound-sha256`, el hash del audio. Así WhatsApp vincula imagen y sonido.
- La extensión descarga ambos archivos desde `localhost` y los pasa a un script
  en el contexto de la página de WhatsApp.
- Ese script usa los módulos `WAWebMediaPrep`, `WAWebUploadManager`,
  `WAWebMediaOpaqueData` y `WAWebSoundStickerUtils` para subir el audio y
  enviar el sticker con `sendToChat({ options: { stickerAudio } })`.

## Privacidad

Todo ocurre en tu equipo. La extensión no envía datos a ningún servidor propio:
solo lee los archivos temporales de StickerBeat en `localhost` y los entrega a
WhatsApp Web, igual que si los adjuntaras a mano.

## Problemas frecuentes

**La app dice «Extensión no detectada».**
Recarga la pestaña de StickerBeat después de instalar o actualizar la extensión.
Comprueba que la extensión esté habilitada y que la página sea
`http://localhost:3000` (o `127.0.0.1:3000`).

**«No se pudo conectar con StickerBeat».**
El servidor local no está corriendo o cambió de puerto. Ejecuta `npm run dev` y
vuelve a exportar el sticker.

**«WhatsApp cambió: faltan …».**
WhatsApp renombró o movió sus módulos internos. Actualiza la extensión cuando
haya una versión nueva o usa el flujo del móvil con la fuente MP4.

**«WhatsApp rechazó el audio».**
Vuelve a generar el sticker. Si el video no tiene audio, StickerBeat genera un
silencio válido; si el problema continúa, prueba una selección más corta.

**El sticker aparece como video.**
Asegúrate de enviarlo con el panel de StickerBeat y no adjuntando el archivo
`.mp4` en el chat. Un MP4 adjunto siempre se entrega como video.

## Límites

- El audio del sticker es de hasta 5 s.
- El WebP debe pesar menos de 500 KB; StickerBeat baja la calidad si hace falta.
- WhatsApp puede mostrar el sticker silenciado hasta que el destinatario toca el
  altavoz.
