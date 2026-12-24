FROM docker.io/library/node:22-slim AS deps
WORKDIR /app
RUN npm install -g pnpm@12.29.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY patches ./patches
COPY packages/protocol/package.json packages/protocol/package.json
COPY packages/t3-bridge/package.json packages/t3-bridge/package.json
COPY packages/connector/package.json packages/connector/package.json
COPY packages/server/package.json packages/server/package.json
COPY packages/web/package.json packages/web/package.json
RUN --mount=type=cache,id=t3-office-pnpm-store,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile

FROM deps AS protocol-builder
COPY packages/protocol ./packages/protocol
RUN pnpm --filter @t3-office/protocol build

FROM protocol-builder AS web-builder
COPY packages/web ./packages/web
RUN pnpm --filter @t3-office/web build

FROM protocol-builder AS server-builder
COPY packages/connector ./packages/connector
COPY packages/t3-bridge ./packages/t3-bridge
COPY packages/server ./packages/server
RUN pnpm --filter @t3-office/connector build && pnpm --filter @t3-office/t3-bridge build && pnpm --filter @t3-office/server build

FROM docker.io/library/node:22-slim AS stt-models
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng curl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /opt/stt && cd /opt/stt \
 && curl -fsSLO https://huggingface.co/alesha-pro/GigaAM-Dev-GGUF/resolve/102584fc3d286fb9bbfdffdec223141fe8000a2f/GigaAM-Dev-Q8_0.gguf \
 && curl -fsSLO https://huggingface.co/handy-computer/silero-vad-v6.2-gguf/resolve/a9b2d61c20ae4ddf3644edb34969e8185a485448/silero-vad-v6.2-F32.gguf \
 && echo "058bf20a7e3ad2184b25178aa4ec00fcaf6f7622d4563641521d0e98f6b7448b  GigaAM-Dev-Q8_0.gguf" | sha256sum -c \
 && echo "0d871a800c420fdd5d1b17a3aea4296d1c39608f0ff4a9295eb76457eb1c88e6  silero-vad-v6.2-F32.gguf" | sha256sum -c
ENV STT_MODELS_DIR=/opt/stt

FROM stt-models AS runner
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
COPY --from=deps /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/protocol/package.json ./packages/protocol/package.json
COPY --from=deps /app/packages/protocol/node_modules ./packages/protocol/node_modules
COPY --from=deps /app/packages/t3-bridge/package.json ./packages/t3-bridge/package.json
COPY --from=deps /app/packages/t3-bridge/node_modules ./packages/t3-bridge/node_modules
COPY --from=deps /app/packages/server/package.json ./packages/server/package.json
COPY --from=deps /app/packages/server/node_modules ./packages/server/node_modules
RUN mkdir -p /data
COPY --from=protocol-builder /app/packages/protocol/src ./packages/protocol/src
COPY --from=protocol-builder /app/packages/protocol/dist ./packages/protocol/dist
COPY --from=server-builder /app/packages/t3-bridge/src ./packages/t3-bridge/src
COPY --from=server-builder /app/packages/t3-bridge/dist ./packages/t3-bridge/dist
COPY --from=server-builder /app/packages/server/dist ./packages/server/dist
COPY --from=web-builder /app/packages/web/dist ./packages/web/dist
EXPOSE 4100
CMD ["node", "packages/server/dist/supervisor.js"]
