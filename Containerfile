FROM docker.io/library/node:22-slim AS builder
WORKDIR /app
RUN npm install -g pnpm@12.29.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY patches ./patches
COPY packages/protocol/package.json packages/protocol/package.json
COPY packages/t3-bridge/package.json packages/t3-bridge/package.json
COPY packages/connector/package.json packages/connector/package.json
COPY packages/server/package.json packages/server/package.json
COPY packages/web/package.json packages/web/package.json
RUN pnpm install --frozen-lockfile
COPY packages ./packages
RUN pnpm -r build

FROM docker.io/library/node:22-slim AS runner
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng curl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /opt/piper/voices \
 && curl -fsSL https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz | tar -xz -C /opt/piper \
 && curl -fsSL https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx -o /opt/piper/voices/ru_RU-dmitri-medium.onnx \
 && curl -fsSL https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx.json -o /opt/piper/voices/ru_RU-dmitri-medium.onnx.json \
 && curl -fsSL https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/ryan/medium/en_US-ryan-medium.onnx -o /opt/piper/voices/en_US-ryan-medium.onnx \
 && curl -fsSL https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/ryan/medium/en_US-ryan-medium.onnx.json -o /opt/piper/voices/en_US-ryan-medium.onnx.json
ENV PIPER_BIN=/opt/piper/piper/piper
ENV PIPER_VOICES_DIR=/opt/piper/voices
ENV NODE_ENV=production
ENV PORT=4100
ENV T3_OFFICE_STATE_FILE=/data/hosts.json
COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/protocol/package.json ./packages/protocol/package.json
COPY --from=builder /app/packages/protocol/src ./packages/protocol/src
COPY --from=builder /app/packages/protocol/dist ./packages/protocol/dist
COPY --from=builder /app/packages/protocol/node_modules ./packages/protocol/node_modules
COPY --from=builder /app/packages/t3-bridge/package.json ./packages/t3-bridge/package.json
COPY --from=builder /app/packages/t3-bridge/src ./packages/t3-bridge/src
COPY --from=builder /app/packages/t3-bridge/dist ./packages/t3-bridge/dist
COPY --from=builder /app/packages/t3-bridge/node_modules ./packages/t3-bridge/node_modules
COPY --from=builder /app/packages/server/package.json ./packages/server/package.json
COPY --from=builder /app/packages/server/dist ./packages/server/dist
COPY --from=builder /app/packages/server/node_modules ./packages/server/node_modules
COPY --from=builder /app/packages/web/dist ./packages/web/dist
RUN mkdir -p /data
EXPOSE 4100
CMD ["node", "packages/server/dist/index.js"]
