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

FROM docker.io/library/node:22-slim AS speech-builder
ARG GIGA_EDGE_SDK=2b6ffad3c4f07be7a1447f267c1e12009698c6eb
ARG GIGA_EDGE_MODELS=d73a095e41605a0c943b3058d37b63e62c77fb5f
ARG TERA_TTS=4c3bf2eb99c148cb657af10bd3bf717befb714c8
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates cmake curl g++ libeigen3-dev libjsoncpp-dev libyaml-cpp-dev ninja-build
RUN mkdir -p /deps/audiofile /deps/giga-edge /deps/onnxruntime \
 && curl -fsSL https://raw.githubusercontent.com/adamstark/AudioFile/1.1.2/AudioFile.h -o /deps/audiofile/AudioFile.h \
 && curl -fsSL https://github.com/microsoft/onnxruntime/releases/download/v1.23.2/onnxruntime-linux-x64-1.23.2.tgz | tar -xz --strip-components=1 -C /deps/onnxruntime \
 && ln -s . /deps/onnxruntime/include/onnxruntime \
 && curl -fsSL https://github.com/salute-developers/giga-edge-sdk/archive/$GIGA_EDGE_SDK.tar.gz | tar -xz --strip-components=1 -C /deps/giga-edge
RUN curl -fsSL "https://huggingface.co/api/models/ai-sage/GigaEdge-Models/tree/$GIGA_EDGE_MODELS/tts/model?recursive=true" \
 | node -p 'JSON.parse(fs.readFileSync(0)).filter(({ type, path }) => type === "file" && !path.startsWith("tts/model/models/")).map(({ path }) => `url = "https://huggingface.co/ai-sage/GigaEdge-Models/resolve/${process.env.GIGA_EDGE_MODELS}/${path}"\noutput = "/opt/office-speech/${path.slice(4)}"`).join("\n")' \
 | curl -fsSL --retry 5 --create-dirs --parallel --parallel-max 8 -K -
RUN curl -fsSL --retry 5 --create-dirs --parallel "https://huggingface.co/TeraSpace/TeraTTSv2/resolve/$TERA_TTS/{LICENSE,LICENSE-OPENRAIL,unicode_indexer.json,models/duration_predictor.onnx,models/sampler_distilled_cfg3_8step.onnx,models/text_encoder.onnx,models/vocoder.onnx,styles/ru_m5/style_dp.npy,styles/ru_m5/style_ttl.npy}" -o "/opt/office-speech/voice/#1"
COPY packages/server/speech /speech
RUN cmake -G Ninja -S /speech -B /build -DCMAKE_BUILD_TYPE=Release -DGIGA_EDGE_DIR=/deps/giga-edge -DONNXRUNTIME_DIR=/deps/onnxruntime -DAudioFile_INCLUDE_DIR=/deps/audiofile \
 && cmake --build /build --target office-speech \
 && cmake --install /build --prefix /opt/office-speech --component Unspecified

FROM docker.io/library/node:22-slim AS stt-models
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng curl ca-certificates libjsoncpp25 libyaml-cpp0.7 && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /opt/stt && cd /opt/stt \
 && curl -fsSLO https://huggingface.co/alesha-pro/GigaAM-Dev-GGUF/resolve/102584fc3d286fb9bbfdffdec223141fe8000a2f/GigaAM-Dev-Q8_0.gguf \
 && curl -fsSLO https://huggingface.co/handy-computer/silero-vad-v6.2-gguf/resolve/a9b2d61c20ae4ddf3644edb34969e8185a485448/silero-vad-v6.2-F32.gguf \
 && curl -fsSLO https://huggingface.co/handy-computer/parakeet-ultra-gguf/resolve/a1539be1b849ea7463b88343e5277b373d0c4ea9/parakeet-ultra-Q8_0.gguf \
 && echo "058bf20a7e3ad2184b25178aa4ec00fcaf6f7622d4563641521d0e98f6b7448b  GigaAM-Dev-Q8_0.gguf" | sha256sum -c \
 && echo "0d871a800c420fdd5d1b17a3aea4296d1c39608f0ff4a9295eb76457eb1c88e6  silero-vad-v6.2-F32.gguf" | sha256sum -c \
 && echo "007a59761e9258779f189df396b50d12b83bb5b79e66df4b955c230d2f2a0a59  parakeet-ultra-Q8_0.gguf" | sha256sum -c
ENV STT_MODELS_DIR=/opt/stt

FROM stt-models AS runner
COPY --from=speech-builder /opt/office-speech /opt/office-speech
RUN test "$(printf '1\tГотово, проверяй.\n' | /opt/office-speech/office-speech /opt/office-speech/model/text/ru /opt/office-speech/voice ru_m5 | wc -c)" -gt 88200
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
