import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import {
  ClientMessageSchema,
  type ClientMessage,
  type ServerMessage,
} from "@t3-office/protocol";
import { parsePairingLink, resolveT3Credentials } from "@t3-office/t3-bridge";
import { STANDALONE_CONNECTOR_SCRIPT } from "./connectorScript.ts";
import { HostRegistry } from "./hostRegistry.ts";
import { HostStore } from "./hostStore.ts";
import { isPointInOffice } from "./layout.ts";
import { OfficeState } from "./officeState.ts";
import { TunnelHub } from "./tunnelHub.ts";
import { VoiceRouter } from "./voiceRouter.ts";
import { createDiscordConfig, exchangeDiscordCode, readDiscordCode } from "./discord/oauth.ts";

export interface OfficeServerOptions {
  readonly discordClientId?: string;
  readonly discordClientSecret?: string;
  readonly port: number;
  readonly host?: string;
  readonly roomName?: string;
  readonly demoMode?: boolean;
  readonly pinAllByDefault?: boolean;
  readonly tunnelSecret?: string;
  readonly initialT3Url?: string;
  readonly initialT3Token?: string;
  readonly initialT3Name?: string;
  readonly initialT3OwnerName?: string;
  readonly disconnectCleanupGraceMs?: number;
  readonly staticWebDir?: string;
  readonly stateFile?: string;
}

interface TtsClip {
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  readonly expiresAt: number;
}

const MIME_BY_EXT: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
};

export interface RunningOfficeServer {
  readonly port: number;
  readonly hosts: HostRegistry;
  readonly office: OfficeState;
  close(): Promise<void>;
}

export async function startOfficeServer(
  options: OfficeServerOptions,
): Promise<RunningOfficeServer> {
  const roomName = options.roomName ?? "T3 Office";
  const discord = createDiscordConfig(options.discordClientId, options.discordClientSecret);
  const hosts = new HostRegistry(
    options.stateFile ? new HostStore(options.stateFile) : null,
    { pinAllByDefault: options.pinAllByDefault ?? Boolean(options.demoMode) },
  );
  const office = new OfficeState(hosts);
  const voiceRouter = new VoiceRouter(hosts);
  const clients = new Map<string, WebSocket>();
  const ttsClips = new Map<string, TtsClip>();
  const chessMoveById = new Map<string, number>();
  const highScoreById = new Map<string, { score: number; holder: string }>();
  const drinkTimers = new Map<string, ReturnType<typeof setTimeout>>();

  if (options.demoMode) {
    hosts.enableDemoHost();
  }
  if (options.initialT3Url && options.initialT3Token) {
    hosts.registerDirectHost({
      name: options.initialT3Name ?? "Local T3 Code",
      baseUrl: options.initialT3Url,
      token: options.initialT3Token,
      ownerName: options.initialT3OwnerName ?? "Host",
    });
  }

  function sendTo(ws: WebSocket, message: ServerMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  function broadcast(message: ServerMessage): void {
    const serialized = JSON.stringify(message);
    for (const ws of clients.values()) {
      if (ws.readyState === ws.OPEN) {
        ws.send(serialized);
      }
    }
  }

  function proxyThreadMessages(
    hostId: string,
    messages: Awaited<ReturnType<NonNullable<ReturnType<typeof hosts.getAdapter>>["readThread"]>>["messages"],
  ) {
    return messages.map((m) => ({
      ...m,
      attachments: m.attachments.map((att) => {
        if (att.url.startsWith("t3-attachment://")) {
          const attId = decodeURIComponent(att.url.slice("t3-attachment://".length));
          const params = new URLSearchParams({
            attachmentId: attId,
            fileName: att.name,
            mimeType: att.mimeType,
          });
          return {
            ...att,
            url: `/api/hosts/${encodeURIComponent(hostId)}/asset?${params.toString()}`,
          };
        }
        if (
          att.url.startsWith("data:") ||
          att.url.startsWith("http://") ||
          att.url.startsWith("https://") ||
          att.url.startsWith("/api/hosts/")
        ) {
          return att;
        }
        return {
          ...att,
          url: `/api/hosts/${encodeURIComponent(hostId)}/asset?path=${encodeURIComponent(att.url)}`,
        };
      }),
    }));
  }

  function syncAll(): void {
    const prevLayout = office.getLayout();
    const layout = office.rebuildLayout();
    hosts.reanchorFurnitureForLayoutShift(prevLayout, layout);
    for (const room of layout.rooms) {
      if (room.status === "completed") {
        hosts.snapshotCompletedRoomFurniture(`${room.hostId}:${room.threadId}`, room.rect);
      }
    }
    broadcast({
      type: "state_sync",
      layout,
      avatars: office.getAvatars(),
      hosts: hosts.getHostSummaries(),
      threads: hosts.getVisibleThreads(),
      availableThreads: hosts.getAllThreads(),
      furniture: hosts.getFurniture(),
    });
  }

  hosts.onChange(() => {
    syncAll();
  });

  const tunnelHub = new TunnelHub({
    requiredSecret: options.tunnelSecret,
    onTunnelConnected: ({ hostId, hostName, ownerName, ownerUserId, transport }) => {
      hosts.registerTunnelHost({
        id: hostId,
        name: hostName,
        ownerName,
        ownerUserId,
        transport,
      });
      void hosts.refreshHost(hostId);
    },
    onTunnelDisconnected: (hostId) => {
      hosts.removeHost(hostId);
    },
  });

  await hosts.refreshAll();
  hosts.startPolling(4000);

  const defaultStaticDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../web/dist",
  );
  const staticDir = options.staticWebDir ?? defaultStaticDir;

  const server = http.createServer((req, res) => {
    void handleHttp(req, res);
  });

  async function handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

    if (url.pathname === "/api/connector.mjs" && req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(STANDALONE_CONNECTOR_SCRIPT);
      return;
    }

    const requestOrigin = (() => {
      if (publicOrigin) return publicOrigin.replace(/\/+$/, "");
      const forwardedProto =
        typeof req.headers["x-forwarded-proto"] === "string"
          ? req.headers["x-forwarded-proto"].split(",")[0]?.trim()
          : null;
      const proto = forwardedProto || "http";
      return `${proto}://${req.headers.host ?? `127.0.0.1:${options.port}`}`.replace(/\/+$/, "");
    })();

    if (url.pathname === "/api/link.sh" && req.method === "GET") {
      const wsOrigin = requestOrigin.replace(/^http/i, "ws");
      const script = [
        "#!/bin/sh",
        "set -eu",
        `ORIGIN="${requestOrigin}"`,
        `WS_ORIGIN="${wsOrigin}"`,
        'OS="$(uname -s | tr "[:upper:]" "[:lower:]")"',
        'ARCH="$(uname -m)"',
        'case "$OS" in linux|darwin) ;; *) echo "Unsupported OS: $OS" >&2; exit 1 ;; esac',
        'case "$ARCH" in x86_64|amd64) ARCH="amd64" ;; arm64|aarch64) ARCH="arm64" ;; *) echo "Unsupported arch: $ARCH" >&2; exit 1 ;; esac',
        'BIN_NAME="t3-office-link-${OS}-${ARCH}"',
        'CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}"',
        'mkdir -p "$CACHE_DIR"',
        'BIN_PATH="$CACHE_DIR/$BIN_NAME"',
        'if [ ! -x "$BIN_PATH" ]; then',
        '  TMP_PATH="${BIN_PATH}.tmp.$$"',
        '  curl -fsSL "$ORIGIN/api/bin/$BIN_NAME" -o "$TMP_PATH"',
        '  chmod +x "$TMP_PATH"',
        '  mv -f "$TMP_PATH" "$BIN_PATH"',
        "fi",
        'exec "$BIN_PATH" --server="$WS_ORIGIN" "$@"',
        "",
      ].join("\n");
      res.writeHead(200, {
        "Content-Type": "text/x-shellscript; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(script);
      return;
    }

    if (url.pathname === "/api/link.ps1" && req.method === "GET") {
      const wsOrigin = requestOrigin.replace(/^http/i, "ws");
      const psEscape = (value: string) => value.replace(/'/g, "''");
      const pairParam = url.searchParams.get("pair") ?? "";
      const ownerParam = url.searchParams.get("owner") ?? "";
      const ownerIdParam = url.searchParams.get("ownerId") ?? "";
      const argParts = [`'--server=${psEscape(wsOrigin)}'`];
      if (pairParam) argParts.push(`'--pair=${psEscape(pairParam)}'`);
      if (ownerParam) argParts.push(`'--owner=${psEscape(ownerParam)}'`);
      if (ownerIdParam) argParts.push(`'--owner-id=${psEscape(ownerIdParam)}'`);
      const script = [
        "$ErrorActionPreference = 'Stop'",
        `$binDir = Join-Path $env:LOCALAPPDATA 't3-office'`,
        `New-Item -ItemType Directory -Force -Path $binDir | Out-Null`,
        `$binPath = Join-Path $binDir 't3-office-link-windows-amd64.exe'`,
        `if (-not (Test-Path $binPath)) {`,
        `  Invoke-WebRequest -Uri '${psEscape(requestOrigin)}/api/bin/t3-office-link-windows-amd64.exe' -OutFile $binPath`,
        `}`,
        `& $binPath ${argParts.join(" ")}`,
        "",
      ].join("\r\n");
      res.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(script);
      return;
    }

    const binMatch = /^\/api\/bin\/(t3-office-link-(?:linux|darwin)-(?:amd64|arm64)|t3-office-link-windows-amd64\.exe)$/.exec(
      url.pathname,
    );
    if (binMatch && (req.method === "GET" || req.method === "HEAD")) {
      const fileName = binMatch[1]!;
      const candidates = [
        process.env.T3_OFFICE_BIN_DIR ? path.join(process.env.T3_OFFICE_BIN_DIR, fileName) : null,
        path.resolve(process.cwd(), "bin", fileName),
        path.resolve(process.cwd(), "packages/link-go/dist", fileName),
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../link-go/dist", fileName),
      ].filter((p): p is string => Boolean(p));

      let foundPath: string | null = null;
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          foundPath = candidate;
          break;
        }
      }
      if (!foundPath) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Binary not available for this target");
        return;
      }
      const stat = fs.statSync(foundPath);
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(stat.size),
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "public, max-age=3600",
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      fs.createReadStream(foundPath).pipe(res);
      return;
    }

    if (url.pathname === "/api/discord/config" || url.pathname === "/api/discord/token") {
      const sendJson = (status: number, body: object) => {
        res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify(body));
      };
      const config = url.pathname === "/api/discord/config";
      const method = config ? "GET" : "POST";
      if (req.method !== method) {
        res.setHeader("Allow", method);
        return sendJson(405, { error: "Method not allowed" });
      }
      if (config) return sendJson(200, { enabled: Boolean(discord), clientId: discord?.clientId ?? null });
      if (!discord) return sendJson(503, { error: "Discord is not configured" });
      const code = await readDiscordCode(req);
      if (!code) return sendJson(400, { error: "Missing or invalid authorization code" });
      try {
        return sendJson(200, await exchangeDiscordCode({ ...discord, code }));
      } catch {
        return sendJson(502, { error: "Discord token exchange failed" });
      }
    }

    if (url.pathname === "/api/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          roomName,
          hosts: hosts.getHostSummaries().length,
          threads: hosts.getAllThreads().length,
          avatars: office.getAvatars().length,
        }),
      );
      return;
    }

    const assetMatch = /^\/api\/hosts\/([^/]+)\/asset$/.exec(url.pathname);
    if (assetMatch && (req.method === "GET" || req.method === "HEAD")) {
      const hostId = decodeURIComponent(assetMatch[1]!);
      const adapter = hosts.getAdapter(hostId);
      if (!adapter) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Host not found");
        return;
      }
      const directPath = url.searchParams.get("path");
      const mediaPath = url.searchParams.get("mediaPath");
      const threadId = url.searchParams.get("threadId");
      const attachmentId = url.searchParams.get("attachmentId");
      const rangeHeader = typeof req.headers.range === "string" ? req.headers.range : undefined;

      try {
        let targetPath = directPath;
        if (!targetPath && mediaPath && threadId) {
          targetPath = await adapter.resolveAssetUrl({
            kind: "media-file",
            threadId,
            path: mediaPath,
          });
        } else if (!targetPath && attachmentId) {
          targetPath = await adapter.resolveAssetUrl({
            kind: "attachment",
            attachmentId,
            fileName: url.searchParams.get("fileName") ?? undefined,
            mimeType: url.searchParams.get("mimeType") ?? undefined,
          });
        }

        if (!targetPath) {
          res.writeHead(400, { "Content-Type": "text/plain" });
          res.end("Missing asset reference");
          return;
        }

        const proxied = await adapter.proxyAsset(targetPath, rangeHeader);
        const outHeaders: Record<string, string> = {
          "Content-Type": proxied.headers["content-type"] ?? "application/octet-stream",
          "Cache-Control": "private, max-age=60",
        };
        if (proxied.headers["accept-ranges"]) {
          outHeaders["Accept-Ranges"] = proxied.headers["accept-ranges"];
        }
        if (proxied.headers["content-range"]) {
          outHeaders["Content-Range"] = proxied.headers["content-range"];
        }
        if (proxied.headers["content-length"]) {
          outHeaders["Content-Length"] = proxied.headers["content-length"];
        }
        res.writeHead(proxied.status, outHeaders);
        res.end(req.method === "HEAD" ? undefined : Buffer.from(proxied.body));
      } catch (err) {
        res.writeHead(502, { "Content-Type": "text/plain" });
        res.end(err instanceof Error ? err.message : "Asset proxy error");
      }
      return;
    }

    const ttsMatch = /^\/api\/tts\/([^/]+)$/.exec(url.pathname);
    if (ttsMatch && req.method === "GET") {
      const clip = ttsClips.get(ttsMatch[1]!);
      if (!clip || clip.expiresAt < Date.now()) {
        ttsClips.delete(ttsMatch[1]!);
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Audio clip expired");
        return;
      }
      res.writeHead(200, { "Content-Type": clip.mimeType });
      res.end(Buffer.from(clip.bytes));
      return;
    }

    if (fs.existsSync(staticDir)) {
      const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
      const candidate = path.resolve(staticDir, rel);
      const filePath =
        candidate.startsWith(staticDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
          ? candidate
          : path.join(staticDir, "index.html");
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath);
        if (ext === ".html") {
          res.setHeader("Content-Security-Policy", "frame-ancestors 'self' https://discord.com https://*.discordsays.com");
        }
        res.writeHead(200, { "Content-Type": MIME_BY_EXT[ext] ?? "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }

  const roomWss = new WebSocketServer({ noServer: true });
  const tunnelWss = new WebSocketServer({ noServer: true });
  const socketsByAvatarId = new Map<string, Set<string>>();
  const disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const disconnectGraceMs = options.disconnectCleanupGraceMs ?? 6000;
  const publicOrigin = process.env.DISCORD_REDIRECT_URI?.trim() || null;

  const evacuateClosingRoom = (
    closingRoom: ReturnType<OfficeState["getLayout"]>["rooms"][number],
    triggerAvatarId?: string,
  ) => {
    const hallway = office.getLayout().hallwayRect;
    const doorOnBottom = closingRoom.doorRect.y > closingRoom.rect.y + closingRoom.rect.h / 2;
    const entranceX = Math.round(closingRoom.doorRect.x + closingRoom.doorRect.w / 2);
    const entranceY = Math.round(doorOnBottom ? hallway.y + 42 : hallway.y + hallway.h - 42);
    const entranceFacing = doorOnBottom ? "down" : "up";
    const pad = 24;
    for (const avatar of office.getAvatars()) {
      const inside =
        avatar.x >= closingRoom.rect.x - pad &&
        avatar.x <= closingRoom.rect.x + closingRoom.rect.w + pad &&
        avatar.y >= closingRoom.rect.y - pad &&
        avatar.y <= closingRoom.rect.y + closingRoom.rect.h + pad;
      if (inside || (triggerAvatarId && avatar.id === triggerAvatarId)) {
        const moved = office.moveAvatar(avatar.id, entranceX, entranceY, entranceFacing);
        if (moved) {
          broadcast({ type: "avatar_updated", avatar: moved });
        }
      }
    }
  };

  const closeRoomsForDisconnectedUser = (leavingAvatarId: string, leavingName: string) => {
    const ownedHosts = hosts.getOwnedHostIds(leavingAvatarId, leavingName);
    if (ownedHosts.length === 0) return;
    const layoutBefore = office.getLayout();
    const closingRooms = layoutBefore.rooms.filter((r) => ownedHosts.includes(r.hostId));
    let archivedAny = false;
    for (const room of closingRooms) {
      if (hosts.archiveAndClearRoomFurniture(`${room.hostId}:${room.threadId}`, room.rect)) {
        archivedAny = true;
      }
    }
    if (archivedAny) {
      broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
    }
    for (const hostId of ownedHosts) {
      hosts.unpinThreadsForHost(hostId);
    }
    for (const room of closingRooms) {
      evacuateClosingRoom(room);
    }
  };

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (url.pathname === "/ws/room") {
      roomWss.handleUpgrade(req, socket, head, (ws) => {
        roomWss.emit("connection", ws);
      });
      return;
    }
    if (url.pathname === "/ws/tunnel") {
      tunnelWss.handleUpgrade(req, socket, head, (ws) => {
        tunnelWss.emit("connection", ws);
      });
      return;
    }
    socket.destroy();
  });

  tunnelWss.on("connection", (ws) => {
    tunnelHub.attachSocket(ws);
  });

  roomWss.on("connection", (ws) => {
    const socketId = `sock-${crypto.randomBytes(4).toString("hex")}`;
    clients.set(socketId, ws);
    let boundAvatarId: string | null = null;

    ws.on("message", (raw, isBinary) => {
      if (isBinary) {
        const bytes = new Uint8Array(
          Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer),
        );
        voiceRouter.feedPcm16(socketId, bytes);
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(raw.toString());
      } catch {
        sendTo(ws, { type: "error", message: "Invalid JSON payload" });
        return;
      }

      const parsed = ClientMessageSchema.safeParse(parsedJson);
      if (!parsed.success) {
        sendTo(ws, { type: "error", message: `Invalid message: ${parsed.error.message}` });
        return;
      }

      void handleClientMessage(
        socketId,
        boundAvatarId ?? socketId,
        ws,
        parsed.data,
        (nextAvatarId) => {
          if (boundAvatarId && boundAvatarId !== nextAvatarId) {
            const oldSet = socketsByAvatarId.get(boundAvatarId);
            oldSet?.delete(socketId);
            if (oldSet && oldSet.size === 0) {
              socketsByAvatarId.delete(boundAvatarId);
              if (office.removeAvatar(boundAvatarId)) {
                broadcast({ type: "avatar_left", avatarId: boundAvatarId });
              }
            }
          }
          boundAvatarId = nextAvatarId;
          let set = socketsByAvatarId.get(nextAvatarId);
          if (!set) {
            set = new Set();
            socketsByAvatarId.set(nextAvatarId, set);
          }
          set.add(socketId);
        },
      );
    });

    ws.on("close", () => {
      voiceRouter.abortSession(socketId);
      clients.delete(socketId);
      if (boundAvatarId) {
        const leavingId = boundAvatarId;
        const set = socketsByAvatarId.get(leavingId);
        set?.delete(socketId);
        if (!set || set.size === 0) {
          socketsByAvatarId.delete(leavingId);
          const leavingName = office.getAvatar(leavingId)?.name ?? "";
          if (office.removeAvatar(leavingId)) {
            broadcast({ type: "avatar_left", avatarId: leavingId });
          }
          if (disconnectGraceMs > 0) {
            const existingTimer = disconnectTimers.get(leavingId);
            if (existingTimer) clearTimeout(existingTimer);
            const timer = setTimeout(() => {
              disconnectTimers.delete(leavingId);
              if (socketsByAvatarId.has(leavingId)) return;
              closeRoomsForDisconnectedUser(leavingId, leavingName);
            }, disconnectGraceMs);
            disconnectTimers.set(leavingId, timer);
          }
        }
      }
    });
  });

  async function handleClientMessage(
    socketId: string,
    avatarId: string,
    ws: WebSocket,
    msg: ClientMessage,
    bindAvatar: (avatarId: string) => void,
  ): Promise<void> {
    if (msg.type === "join") {
      const targetAvatarId = msg.externalUserId ? `u:${msg.externalUserId}` : socketId;
      const pendingLeave = disconnectTimers.get(targetAvatarId);
      if (pendingLeave) {
        clearTimeout(pendingLeave);
        disconnectTimers.delete(targetAvatarId);
      }
      const avatar = office.addAvatar({
        id: targetAvatarId,
        name: msg.name,
        color: msg.color,
        voiceSource: msg.voiceSource,
        externalUserId: msg.externalUserId,
      });
      bindAvatar(targetAvatarId);
      sendTo(ws, {
        type: "welcome",
        selfId: targetAvatarId,
        roomName,
        publicOrigin,
        layout: office.getLayout(),
        avatars: office.getAvatars(),
        hosts: hosts.getHostSummaries(),
        threads: hosts.getVisibleThreads(),
        availableThreads: hosts.getAllThreads(),
        furniture: hosts.getFurniture(),
      });
      broadcast({ type: "avatar_updated", avatar });
      return;
    }

    if (msg.type === "move") {
      const avatar = office.moveAvatar(avatarId, msg.x, msg.y, msg.facing);
      if (avatar) {
        broadcast({ type: "avatar_updated", avatar });
      }
      return;
    }

    if (msg.type === "smoke_state") {
      const avatar = office.setSmoking(avatarId, msg.inhaling);
      if (avatar) {
        broadcast({ type: "avatar_updated", avatar });
        if (!msg.inhaling) {
          broadcast({
            type: "smoke_puff",
            avatarId,
            x: avatar.x,
            y: avatar.y,
            intensity: msg.intensity ?? 0.6,
          });
        }
      }
      return;
    }

    if (msg.type === "typing_state") {
      const avatar = office.setTyping(avatarId, msg.typing);
      if (avatar) {
        broadcast({ type: "avatar_updated", avatar });
      }
      return;
    }

    const isHostOwner = (hostId: string): boolean => {
      const avatar = office.getAvatar(avatarId);
      return hosts.isHostOwner(hostId, avatarId, avatar?.name ?? "");
    };

    const resolveRoomForThread = (hostId: string, threadId: string) => {
      const layout = office.getLayout();
      const direct = layout.rooms.find((r) => r.hostId === hostId && r.threadId === threadId);
      if (direct) return direct;
      const zone = layout.zones.find((z) => z.hostId === hostId && z.targetThreadId === threadId);
      if (!zone?.roomId) return null;
      return layout.rooms.find((r) => r.id === zone.roomId) ?? null;
    };

    const canWriteThread = (hostId: string, threadId: string): boolean => {
      if (!hosts.isHostEnabled(hostId)) return false;
      if (isHostOwner(hostId)) return true;
      const room = resolveRoomForThread(hostId, threadId);
      return room !== null && hosts.isRoomUnlocked(hostId, room.threadId);
    };

    const canModifyFurnitureAt = (x: number, y: number): boolean => {
      for (const room of office.getLayout().rooms) {
        const r = room.rect;
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          if (!hosts.isHostEnabled(room.hostId)) return false;
          return isHostOwner(room.hostId) || hosts.isRoomUnlocked(room.hostId, room.threadId);
        }
      }
      return true;
    };

    if (msg.type === "toggle_host") {
      if (!isHostOwner(msg.hostId)) {
        sendTo(ws, { type: "error", message: "Only the host owner can toggle this T3 host." });
        return;
      }
      await hosts.setHostEnabled(msg.hostId, msg.enabled);
      return;
    }

    if (msg.type === "sit") {
      const avatar = office.sitAvatar(
        avatarId,
        msg.furnitureId,
        msg.x,
        msg.y,
        msg.rotation,
        msg.seatSlot ?? null,
      );
      if (avatar) {
        broadcast({ type: "avatar_updated", avatar });
      }
      return;
    }

    if (msg.type === "set_personal_t3") {
      const avatar = office.setPersonalT3(avatarId, msg.hostId);
      if (avatar) {
        broadcast({ type: "avatar_updated", avatar });
      }
      return;
    }

    if (msg.type === "voice_start") {
      const avatar = office.getAvatar(avatarId);
      const zone = msg.zoneId ? office.getZoneById(msg.zoneId) : null;
      if (zone && (zone.kind === "main_desk" || zone.kind === "cubicle") && zone.hostId && zone.threadId) {
        if (!canWriteThread(zone.hostId, zone.threadId)) {
          sendTo(ws, {
            type: "error",
            message: "This room is locked. Only the owner can talk to agents here.",
          });
          return;
        }
      }
      const zoneHostId = msg.hostId ?? zone?.hostId ?? null;
      await voiceRouter.startSession({
        speakerId: socketId,
        personalHostId: avatar?.personalT3HostId ?? null,
        zoneHostId,
        zoneId: msg.zoneId,
        emitter: {
          onTranscript: (payload) => {
            sendTo(ws, { type: "voice_transcript", ...payload });
          },
          onStateChanged: (active, targetHostId, targetZoneId) => {
            const updated = office.setHoldingPtt(avatarId, active);
            if (updated) {
              broadcast({ type: "avatar_updated", avatar: updated });
            }
            broadcast({
              type: "voice_status",
              speakerId: avatarId,
              active,
              targetHostId,
              targetZoneId,
            });
          },
        },
      });
      return;
    }

    if (msg.type === "voice_stop") {
      voiceRouter.stopSession(socketId);
      return;
    }

    if (msg.type === "request_thread_messages") {
      const adapter = hosts.getAdapter(msg.hostId);
      if (!adapter) {
        sendTo(ws, { type: "error", message: "T3 host not found" });
        return;
      }
      try {
        const { messages, subagents, activity, threadStatus } = await adapter.readThread(
          msg.threadId,
        );
        sendTo(ws, {
          type: "thread_messages",
          hostId: msg.hostId,
          threadId: msg.threadId,
          messages: proxyThreadMessages(msg.hostId, messages),
          subagents,
          activity,
          threadStatus,
        });
      } catch (err) {
        sendTo(ws, {
          type: "error",
          message: err instanceof Error ? err.message : "Failed to read thread",
        });
      }
      return;
    }

    if (msg.type === "send_message") {
      if (!hosts.isHostEnabled(msg.hostId)) {
        sendTo(ws, {
          type: "error",
          message: "This room is offline. Turn T3 back on to send messages.",
        });
        return;
      }
      if (!canWriteThread(msg.hostId, msg.threadId)) {
        sendTo(ws, {
          type: "error",
          message: "This room is locked. Only the owner can send messages here.",
        });
        return;
      }
      const adapter = hosts.getAdapter(msg.hostId);
      if (!adapter) {
        sendTo(ws, { type: "error", message: "T3 host not found" });
        return;
      }
      const avatar = office.getAvatar(avatarId);
      const attributed = avatar ? `[${avatar.name}]: ${msg.text}` : msg.text;
      try {
        await adapter.sendMessage(msg.threadId, attributed, msg.mode, msg.attachments);
        const { messages, subagents, activity, threadStatus } = await adapter.readThread(
          msg.threadId,
        );
        broadcast({
          type: "thread_messages",
          hostId: msg.hostId,
          threadId: msg.threadId,
          messages: proxyThreadMessages(msg.hostId, messages),
          subagents,
          activity,
          threadStatus,
        });
        void hosts.refreshHost(msg.hostId);
      } catch (err) {
        sendTo(ws, {
          type: "error",
          message: err instanceof Error ? err.message : "Failed to send message",
        });
      }
      return;
    }

    if (msg.type === "launch_thread") {
      if (!isHostOwner(msg.hostId)) {
        sendTo(ws, { type: "error", message: "Only the host owner can launch new rooms here." });
        return;
      }
      if (!hosts.isHostEnabled(msg.hostId)) {
        sendTo(ws, { type: "error", message: "Your T3 host is turned off. Turn it back on first." });
        return;
      }
      const adapter = hosts.getAdapter(msg.hostId);
      if (!adapter) {
        sendTo(ws, { type: "error", message: "T3 host not found" });
        return;
      }
      try {
        const threadId = await adapter.launchThread({
          projectId: msg.projectId,
          title: msg.title,
          message: msg.message,
          scratch: msg.scratch,
          worktree: msg.worktree,
        });
        hosts.pinThread(msg.hostId, threadId);
        await hosts.refreshHost(msg.hostId);
        const currentLayout = office.getLayout();
        const createdRoom = currentLayout.rooms.find(
          (r) => r.hostId === msg.hostId && r.threadId === threadId,
        );
        if (createdRoom) {
          const roomZones = currentLayout.zones.filter((z) => z.roomId === createdRoom.id);
          const recycled = hosts.populateRoomFromRandomArchive(createdRoom, roomZones);
          if (recycled.length > 0) {
            broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
          }
          const moved = office.moveAvatar(
            avatarId,
            Math.round(createdRoom.rect.x + createdRoom.rect.w / 2),
            Math.round(createdRoom.rect.y + createdRoom.rect.h / 2),
            "up",
          );
          if (moved) {
            broadcast({ type: "avatar_updated", avatar: moved });
          }
        }
        broadcast({
          type: "thread_created",
          hostId: msg.hostId,
          threadId,
          roomId: `room:${msg.hostId}:${threadId}`,
        });
      } catch (err) {
        sendTo(ws, {
          type: "error",
          message: err instanceof Error ? err.message : "Failed to launch thread",
        });
      }
      return;
    }

    if (msg.type === "request_tts") {
      const adapter = hosts.getAdapter(msg.hostId);
      if (!adapter) {
        sendTo(ws, { type: "error", message: "T3 host not found" });
        return;
      }
      try {
        const audio = await adapter.synthesizeSpeech(msg.text);
        const clipId = crypto.randomBytes(6).toString("hex");
        ttsClips.set(clipId, {
          mimeType: audio.mimeType,
          bytes: audio.bytes,
          expiresAt: Date.now() + 5 * 60_000,
        });
        sendTo(ws, { type: "tts_ready", audioUrl: `/api/tts/${clipId}` });
      } catch (err) {
        sendTo(ws, {
          type: "error",
          message: err instanceof Error ? err.message : "TTS synthesis failed",
        });
      }
      return;
    }

    if (msg.type === "register_pairing_link") {
      try {
        const parsed = parsePairingLink(msg.pairingInput);
        const creds = await resolveT3Credentials({
          baseUrl: parsed.baseUrl,
          rawToken: parsed.rawToken,
          clientLabel: `T3 Office (${msg.ownerName})`,
        });
        const label =
          msg.name && msg.name.trim().length > 0
            ? msg.name.trim()
            : (creds.suggestedName ?? `${msg.ownerName}'s T3`);
        const hostId = hosts.registerDirectHost({
          name: label,
          baseUrl: creds.baseUrl,
          token: creds.accessToken,
          mcpToken: creds.mcpToken,
          ownerName: msg.ownerName,
          ownerUserId: avatarId,
        });
        await hosts.refreshHost(hostId);
        const summary = hosts.getHostSummaries().find((h) => h.id === hostId);
        if (summary && !summary.connected && summary.lastError) {
          sendTo(ws, { type: "error", message: `${summary.name}: ${summary.lastError}` });
        }
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : "Failed to connect T3 pairing link";
        const isPrivateUrl = /(?:localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(
          msg.pairingInput,
        );
        const hint = isPrivateUrl
          ? " — This office server cannot reach private LAN/localhost URLs directly. Open 'Behind NAT (1-Command)' in Connect T3."
          : "";
        sendTo(ws, {
          type: "error",
          message: `${rawMsg}${hint}`,
        });
      }
      return;
    }

    if (msg.type === "register_direct_host") {
      try {
        const creds = await resolveT3Credentials({
          baseUrl: msg.baseUrl,
          rawToken: msg.token,
          clientLabel: `T3 Office (${msg.ownerName})`,
        });
        const hostId = hosts.registerDirectHost({
          name: msg.name,
          baseUrl: creds.baseUrl,
          token: creds.accessToken,
          mcpToken: creds.mcpToken,
          ownerName: msg.ownerName,
          ownerUserId: avatarId,
        });
        await hosts.refreshHost(hostId);
        const summary = hosts.getHostSummaries().find((h) => h.id === hostId);
        if (summary && !summary.connected && summary.lastError) {
          sendTo(ws, { type: "error", message: `${summary.name}: ${summary.lastError}` });
        }
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : "Failed to register T3 host";
        const isPrivateUrl = /(?:localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(
          msg.baseUrl,
        );
        const hint = isPrivateUrl
          ? " — This office server cannot reach private LAN/localhost URLs directly. Open 'Behind NAT (1-Command)' in Connect T3."
          : "";
        sendTo(ws, {
          type: "error",
          message: `${rawMsg}${hint}`,
        });
      }
      return;
    }

    if (msg.type === "remove_host") {
      if (!isHostOwner(msg.hostId)) {
        sendTo(ws, { type: "error", message: "Only the host owner can remove this T3 host." });
        return;
      }
      hosts.removeHost(msg.hostId);
      tunnelHub.disconnectHost(msg.hostId, 4000, "Host removed");
      return;
    }

    if (msg.type === "refresh_hosts") {
      await hosts.refreshAll();
      return;
    }

    if (msg.type === "pin_thread") {
      if (!isHostOwner(msg.hostId)) {
        sendTo(ws, { type: "error", message: "Only the host owner can pin rooms." });
        return;
      }
      hosts.pinThread(msg.hostId, msg.threadId);
      return;
    }

    if (msg.type === "unpin_thread") {
      if (!isHostOwner(msg.hostId)) {
        sendTo(ws, { type: "error", message: "Only the host owner can close this room." });
        return;
      }
      const closingRoom = office
        .getLayout()
        .rooms.find((r) => r.hostId === msg.hostId && r.threadId === msg.threadId);
      if (closingRoom) {
        const archived = hosts.archiveAndClearRoomFurniture(
          `${msg.hostId}:${msg.threadId}`,
          closingRoom.rect,
        );
        if (archived) {
          broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
        }
      }
      hosts.unpinThread(msg.hostId, msg.threadId);
      if (closingRoom) {
        evacuateClosingRoom(closingRoom);
      }
      return;
    }

    if (msg.type === "set_room_lock") {
      if (!isHostOwner(msg.hostId)) {
        sendTo(ws, { type: "error", message: "Only the room owner can lock or unlock this room." });
        return;
      }
      hosts.setRoomUnlocked(msg.hostId, msg.threadId, msg.unlocked);
      return;
    }

    if (msg.type === "settle_thread") {
      if (!isHostOwner(msg.hostId)) {
        sendTo(ws, { type: "error", message: "Only the room owner can settle this thread." });
        return;
      }
      const adapter = hosts.getAdapter(msg.hostId);
      if (!adapter) {
        sendTo(ws, { type: "error", message: "T3 host not found" });
        return;
      }
      try {
        await adapter.settleThread(msg.threadId);
      } catch (err) {
        sendTo(ws, {
          type: "error",
          message: err instanceof Error ? err.message : "Failed to settle thread",
        });
        return;
      }
      const closingRoom = office
        .getLayout()
        .rooms.find((r) => r.hostId === msg.hostId && r.threadId === msg.threadId);
      if (closingRoom) {
        const archived = hosts.archiveAndClearRoomFurniture(
          `${msg.hostId}:${msg.threadId}`,
          closingRoom.rect,
        );
        if (archived) {
          broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
        }
        hosts.unpinThread(msg.hostId, msg.threadId);
        evacuateClosingRoom(closingRoom, avatarId);
      }
      await hosts.refreshHost(msg.hostId);
      return;
    }

    if (msg.type === "place_furniture") {
      if (!isPointInOffice(office.getLayout(), msg.x, msg.y, 12)) {
        return;
      }
      if (!canModifyFurnitureAt(msg.x, msg.y)) {
        const roomAt = office
          .getLayout()
          .rooms.find(
            (r) =>
              msg.x >= r.rect.x &&
              msg.x <= r.rect.x + r.rect.w &&
              msg.y >= r.rect.y &&
              msg.y <= r.rect.y + r.rect.h,
          );
        const offline = Boolean(roomAt && !roomAt.hostEnabled);
        sendTo(ws, {
          type: "error",
          message: offline
            ? "This room is offline. Turn T3 back on to build here."
            : "This room is locked. Only the owner can build here.",
        });
        return;
      }
      hosts.placeFurniture(msg.kind, msg.x, msg.y, msg.rotation);
      broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
      return;
    }

    if (msg.type === "remove_furniture") {
      const existing = hosts.getFurnitureById(msg.id);
      if (!existing) return;
      if (!canModifyFurnitureAt(existing.x, existing.y)) {
        sendTo(ws, {
          type: "error",
          message: "This room is locked or offline. Cannot remove furniture here.",
        });
        return;
      }
      if (hosts.removeFurniture(msg.id)) {
        broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
      }
      return;
    }

    if (msg.type === "interact_furniture") {
      const item = hosts.getFurnitureById(msg.furnitureId);
      if (!item) return;
      if (!canModifyFurnitureAt(item.x, item.y)) {
        sendTo(ws, {
          type: "error",
          message: "This room is locked or offline.",
        });
        return;
      }
      const actor = office.getAvatar(avatarId);
      const actorName = actor?.name ?? "Guest";
      const now = Date.now();

      if (
        item.kind === "floor_lamp" ||
        item.kind === "table_lamp" ||
        item.kind === "neon_sign" ||
        item.kind === "jukebox" ||
        item.kind === "fireplace"
      ) {
        const toggled = hosts.toggleFurnitureLit(item.id);
        if (!toggled) return;
        const lit = toggled.lit ?? true;
        broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
        broadcast({
          type: "furniture_interaction",
          furnitureId: item.id,
          kind: item.kind,
          actorId: avatarId,
          actorName,
          outcome: lit ? "toggle_on" : "toggle_off",
          label:
            item.kind === "jukebox"
              ? lit
                ? "Vinyl spinning"
                : "Vinyl paused"
              : item.kind === "fireplace"
                ? lit
                  ? "Fireplace lit"
                  : "Embers out"
                : lit
                  ? "Light ON"
                  : "Light OFF",
          lit,
          timestamp: now,
        });
        return;
      }

      if (item.kind === "slot_machine") {
        const symbols = ["🍒", "🍋", "🔔", "💎", "7️⃣", "⚡"];
        const roll = Math.random();
        let reels: string[];
        let outcome: "jackpot" | "win" | "lose";
        let label: string;
        if (roll < 0.14) {
          const sym = symbols[Math.floor(Math.random() * symbols.length)]!;
          reels = [sym, sym, sym];
          outcome = "jackpot";
          label = `JACKPOT ${sym}${sym}${sym}`;
        } else if (roll < 0.44) {
          const sym = symbols[Math.floor(Math.random() * symbols.length)]!;
          const other = symbols[(symbols.indexOf(sym) + 1 + Math.floor(Math.random() * 4)) % symbols.length]!;
          reels = [sym, sym, other];
          outcome = "win";
          label = `Nice win ${sym}${sym}${other}`;
        } else {
          const a = symbols[Math.floor(Math.random() * symbols.length)]!;
          const b = symbols[(symbols.indexOf(a) + 1 + Math.floor(Math.random() * 2)) % symbols.length]!;
          const c = symbols[(symbols.indexOf(b) + 1 + Math.floor(Math.random() * 2)) % symbols.length]!;
          reels = [a, b, c];
          outcome = "lose";
          label = `${a} ${b} ${c}`;
        }
        broadcast({
          type: "furniture_interaction",
          furnitureId: item.id,
          kind: item.kind,
          actorId: avatarId,
          actorName,
          reels,
          outcome,
          label,
          timestamp: now,
        });
        return;
      }

      if (item.kind === "vending_machine" || item.kind === "espresso_bar") {
        const drinks =
          item.kind === "vending_machine"
            ? [
                { name: "Yuzu Soda", color: "#facc15" },
                { name: "Iced Matcha", color: "#34d399" },
                { name: "Berry Fizz", color: "#f472b6" },
                { name: "Sparkling Mate", color: "#38bdf8" },
              ]
            : [
                { name: "Double Espresso", color: "#78350f" },
                { name: "Oat Cortado", color: "#b45309" },
                { name: "Flat White", color: "#d6b892" },
              ];
        const pick = drinks[Math.floor(Math.random() * drinks.length)]!;
        const updatedAvatar = office.giveDrink(avatarId, {
          kind: item.kind === "vending_machine" ? "soda" : "coffee",
          name: pick.name,
          color: pick.color,
          sipsLeft: 3,
        });
        if (updatedAvatar) {
          broadcast({ type: "avatar_updated", avatar: updatedAvatar });
        }
        broadcast({
          type: "furniture_interaction",
          furnitureId: item.id,
          kind: item.kind,
          actorId: avatarId,
          actorName,
          outcome: "effect",
          label: `${pick.name} · Press F to sip`,
          timestamp: now,
        });
        return;
      }

      if (item.kind === "chess_table") {
        const script = [
          "1. e4",
          "1... e5",
          "2. Nf3",
          "2... Nc6",
          "3. Bb5",
          "3... a6",
          "4. Ba4",
          "4... Nf6",
          "5. O-O",
          "5... Be7",
          "6. Re1",
          "6... b5",
          "7. Bb3",
          "7... O-O",
          "8. c3",
          "8... d5!",
        ];
        const idx = chessMoveById.get(item.id) ?? 0;
        chessMoveById.set(item.id, (idx + 1) % script.length);
        const side = idx % 2 === 0 ? "White" : "Black";
        broadcast({
          type: "furniture_interaction",
          furnitureId: item.id,
          kind: item.kind,
          actorId: avatarId,
          actorName,
          outcome: "effect",
          label: `${side} (${actorName}): ${script[idx]!}`,
          timestamp: now,
        });
        return;
      }

      const labelByKind: Partial<Record<typeof item.kind, string[]>> = {
        coffee_table: ["Rustled blueprints", "Shuffled sticky notes", "Clinked espresso cup"],
        meeting_table: ["Reviewed sprint notes", "Shuffled deck", "Clinked mugs"],
        bookshelf: ["Flipped design manual", "Pulled architecture book", "Checked reference"],
        plant: ["Rustled leaves", "Watered ficus"],
        arcade: ["Arcade ready!", "Insert coin!", "Beat the record!"],
        whiteboard: ["Sketched architecture", "Updated roadmap", "Drew state graph"],
        ping_pong: ["Rally started!", "Topspin serve!", "Match point!"],
        aquarium: ["Fed reef fish", "Bubbles & coral glow", "Fish swarm!"],
        synth_station: ["Fmaj9 Arp", "Analog Pad", "Lofi Chord", "Poly Drift"],
      };
      const pool = labelByKind[item.kind] ?? ["Interacted"];
      const label = pool[Math.floor(Math.random() * pool.length)]!;
      broadcast({
        type: "furniture_interaction",
        furnitureId: item.id,
        kind: item.kind,
        actorId: avatarId,
        actorName,
        outcome: "effect",
        label,
        timestamp: now,
      });
      return;
    }

    if (msg.type === "sip_drink") {
      const res = office.startDrinkSip(avatarId);
      if (!res) return;
      broadcast({ type: "avatar_updated", avatar: res.avatar });
      const prevTimer = drinkTimers.get(avatarId);
      if (prevTimer) clearTimeout(prevTimer);
      drinkTimers.set(
        avatarId,
        setTimeout(() => {
          drinkTimers.delete(avatarId);
          const done = office.finishDrinkSip(avatarId);
          if (done) {
            broadcast({ type: "avatar_updated", avatar: done });
          }
        }, 1100),
      );
      return;
    }

    if (msg.type === "report_game_result") {
      const item = hosts.getFurnitureById(msg.furnitureId);
      if (!item) return;
      const actor = office.getAvatar(avatarId);
      const actorName = actor?.name ?? "Guest";
      const prev = highScoreById.get(item.id);
      let label = msg.summary;
      if (msg.score > 0 && (!prev || msg.score > prev.score)) {
        highScoreById.set(item.id, { score: msg.score, holder: actorName });
        label = `NEW RECORD · ${msg.summary}`;
      }
      broadcast({
        type: "furniture_interaction",
        furnitureId: item.id,
        kind: item.kind,
        actorId: avatarId,
        actorName,
        outcome: msg.won ? "jackpot" : msg.score > 0 ? "win" : "lose",
        label,
        timestamp: Date.now(),
      });
    }
  }

  const boundPort = await new Promise<number>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, options.host ?? "0.0.0.0", () => {
      const addr = server.address();
      if (typeof addr === "object" && addr) {
        resolve(addr.port);
      } else {
        resolve(options.port);
      }
    });
  });

  return {
    port: boundPort,
    hosts,
    office,
    close: () =>
      new Promise<void>((resolve) => {
        hosts.stopPolling();
        for (const timer of disconnectTimers.values()) {
          clearTimeout(timer);
        }
        disconnectTimers.clear();
        for (const ws of clients.values()) {
          ws.close();
        }
        roomWss.close();
        tunnelWss.close();
        server.close(() => resolve());
      }),
  };
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  const port = Number(process.env.PORT ?? "4100");
  const demoMode = process.env.T3_OFFICE_DEMO === "1";
  const initialT3Url = process.env.T3_URL;
  const initialT3Token = process.env.T3_TOKEN;
  const stateFile =
    process.env.T3_OFFICE_STATE_FILE ??
    path.join(os.homedir(), ".config", "t3-office", "hosts.json");

  void startOfficeServer({
    port,
    demoMode,
    tunnelSecret: process.env.T3_OFFICE_TUNNEL_SECRET,
    initialT3Url,
    initialT3Token,
    initialT3Name: process.env.T3_NAME,
    roomName: process.env.T3_OFFICE_ROOM ?? "T3 Office",
    stateFile,
  }).then((running) => {
    process.stdout.write(
      `[t3-office] server listening on http://0.0.0.0:${running.port}${demoMode ? " (demo host enabled)" : ""}\n`,
    );
  });
}
