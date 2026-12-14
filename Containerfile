FROM docker.io/library/golang:1.24-alpine AS link-builder
WORKDIR /link
COPY packages/link-go/go.mod packages/link-go/go.sum ./
RUN go mod download
COPY packages/link-go/main.go ./
RUN mkdir -p /out && \
    CGO_ENABLED=0 GOOS=linux   GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/t3-office-link-linux-amd64 . && \
    CGO_ENABLED=0 GOOS=linux   GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o /out/t3-office-link-linux-arm64 . && \
    CGO_ENABLED=0 GOOS=darwin  GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o /out/t3-office-link-darwin-arm64 . && \
    CGO_ENABLED=0 GOOS=darwin  GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/t3-office-link-darwin-amd64 . && \
    CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/t3-office-link-windows-amd64.exe .

FROM docker.io/library/node:22-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm@12.29.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/protocol/package.json packages/protocol/package.json
COPY packages/t3-bridge/package.json packages/t3-bridge/package.json
COPY packages/connector/package.json packages/connector/package.json
COPY packages/server/package.json packages/server/package.json
COPY packages/web/package.json packages/web/package.json
RUN pnpm install --frozen-lockfile
COPY packages ./packages
RUN pnpm -r build

FROM docker.io/library/node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4100
ENV T3_OFFICE_STATE_FILE=/data/hosts.json
ENV T3_OFFICE_BIN_DIR=/app/bin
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
COPY --from=link-builder /out ./bin
RUN mkdir -p /data
EXPOSE 4100
CMD ["node", "packages/server/dist/index.js"]
