FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates ffmpeg python3 \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY --chown=node:node . .

ARG STICKERBEAT_ALLOWED_ORIGIN=https://germanrhenals.github.io
ENV NODE_ENV=production \
  STICKERBEAT_ALLOWED_ORIGIN=${STICKERBEAT_ALLOWED_ORIGIN} \
  DATA_DIR=/tmp/stickerbeat

RUN npm run setup:tools \
  && npm run build \
  && mkdir -p "$DATA_DIR" \
  && chown -R node:node /app "$DATA_DIR"

USER node

EXPOSE 3000

CMD ["npm", "start"]
