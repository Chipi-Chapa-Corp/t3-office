import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { WebSocketServer } from "ws";
import { AGENT_DIZZY_DURATION_MS, createStandSummary, buildOfficeNavGrid, CHAIR_STUN_DURATION_MS, ClientMessageSchema, DEFAULT_VINYL_TRACK_ID, findNearestWalkablePoint, FrontendBuildInfoSchema, isNavPointWalkable, isPointWalkable, isTownSeat, JANITOR_ID, JANITOR_KNOCKOUT_MS, paintOfCan, VINYL_TRACKS, getSkateparkBounds, } from "@t3-office/protocol";
import { DeviceControlActionSchema, DeviceHubError, DevicePlatformSchema, exchangeMcpOAuthCode, isPrivateOrLocalHostname, parsePairingLink, resolveT3Credentials, startMcpOAuthAuthorization, } from "@t3-office/t3-bridge";
import { STANDALONE_CONNECTOR_SCRIPT } from "./connectorScript.js";
import { HostRegistry } from "./hostRegistry.js";
import { MediaHistory } from "./mediaHistory.js";
import { CatController } from "./catController.js";
import { JanitorController } from "./janitorController.js";
import { HostStore } from "./hostStore.js";
import { isPointInOffice, isPointInWalkableMap } from "./layout.js";
import { findSharedOfficeRoom, handleOfficeMcpHttp, } from "./mcpServer.js";
import { hideOfficeBriefing, OfficeBriefings } from "./officeBriefing.js";
import { OfficeState } from "./officeState.js";
import { Arcade } from "./arcade.js";
import { Boards } from "./boards.js";
import { CellarSwitchboard } from "./cellar.js";
import { OpenPages } from "./openPages.js";
import { CabRank } from "./cabRank.js";
import { StreetWatch } from "./streetWatch.js";
import { Benches } from "./benches.js";
import { Chronicles } from "./chronicles.js";
import { ElsewhereDesk } from "./elsewhereDesk.js";
import { ThingDesk } from "./thingDesk.js";
import { FaultLog, handlePageFault } from "./faultLog.js";
import { handleAbandonedLaunch, LaunchLog } from "./launchLog.js";
import { LookBook } from "./lookBook.js";
import { OfficeActivityTracker } from "./officeTracker.js";
import { LIVE_SESSION_TTL_MS, saveLiveSession, takeLiveSession } from "./liveSession.js";
import { handleReadAloud } from "./readAloud.js";
import { sumUp } from "./digest.js";
import { Mail } from "./mail.js";
import { Meetings } from "./meetings.js";
import { RobotCalls } from "./robotCalls.js";
import { TunnelHub } from "./tunnelHub.js";
import { Gestures } from "./gestures.js";
import { VoiceLevels } from "./voiceLevels.js";
import { VoiceRouter } from "./voiceRouter.js";
import { createDiscordConfig, exchangeDiscordCode, readDiscordCode } from "./discord/oauth.js";
import { DiscordGuildAccessGuard, buildClearSessionCookieHeader, buildSessionCookieHeader, createOAuthState, deriveAppSecret, extractSessionTokenFromRequest, isSecureRequest, signDiscordSession, verifyDiscordSessionToken, verifyOAuthState, } from "./discord/auth.js";
import { AgentSpeechQueue } from "./discord/agentSpeechQueue.js";
import { warmUpLocalRecognition } from "./discord/localStt.js";
import { stopLocalSpeech, warmUpLocalSpeech } from "./discord/localTts.js";
import { VOICE_LINE_SOCKET_ENV } from "./discord/voiceLineSocket.js";
import { CALL_RECORDINGS_DIRECTORY, CallRecorder } from "./discord/callRecorder.js";
import { VakhterSession } from "./discord/vakhterSession.js";
import { announceStarted, isStandby, waitForPreviousVersion } from "./handover.js";
import { LaunchPermissions } from "./launchPermissions.js";
import { DiscordVakhterBot } from "./discord/voiceBot.js";
import { DEFAULT_ALLOWED_CHAT_IDS, TelegramVakhterBot, parseAllowedChatIds, } from "./telegram/bot.js";
const JANITOR_NAME = "Уборщик";
const JANITOR_DROP_MS = 350;
const FACING_ANGLE = {
    up: Math.PI,
    down: 0,
    left: -Math.PI / 2,
    right: Math.PI / 2,
};
const ACTIVITY_PUBLISH_INTERVAL_MS = 100;
const MAX_REQUEST_HOLD_MS = 30_000;
const MAX_MEMORY_OFFICE_ATTACHMENTS = 200;
const MAX_RECORDED_ATTACHMENTS_PER_THREAD = 50;
const ATTACHMENT_MATCH_WINDOW_MS = 180_000;
const COMPRESSIBLE_STATIC_EXTS = new Set([".html", ".js", ".css", ".svg", ".json", ".glb", ".bin"]);
const MAX_CACHED_STATIC_BYTES = 4 * 1024 * 1024;
const MAX_CACHED_STATIC_ENTRIES = 200;
const staticAssetCache = new Map();
function getCachedStaticAsset(filePath, stat) {
    if (stat.size > MAX_CACHED_STATIC_BYTES)
        return null;
    const cached = staticAssetCache.get(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
        return cached;
    }
    const raw = fs.readFileSync(filePath);
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    const entry = {
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        etag,
        raw,
    };
    if (staticAssetCache.size >= MAX_CACHED_STATIC_ENTRIES) {
        const oldest = staticAssetCache.keys().next().value;
        if (oldest !== undefined)
            staticAssetCache.delete(oldest);
    }
    staticAssetCache.set(filePath, entry);
    return entry;
}
function selectEncodedPayload(entry, ext, acceptEncodingHeader) {
    if (!COMPRESSIBLE_STATIC_EXTS.has(ext) || entry.raw.byteLength < 512) {
        return { encoding: null, body: entry.raw };
    }
    const header = Array.isArray(acceptEncodingHeader)
        ? acceptEncodingHeader.join(",")
        : (acceptEncodingHeader ?? "");
    if (/\bbr\b/i.test(header)) {
        if (!entry.br) {
            entry.br = zlib.brotliCompressSync(entry.raw, {
                params: {
                    [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
                    [zlib.constants.BROTLI_PARAM_SIZE_HINT]: entry.raw.byteLength,
                },
            });
        }
        return entry.br.byteLength < entry.raw.byteLength
            ? { encoding: "br", body: entry.br }
            : { encoding: null, body: entry.raw };
    }
    if (/\bgzip\b/i.test(header)) {
        if (!entry.gz) {
            entry.gz = zlib.gzipSync(entry.raw, { level: 6 });
        }
        return entry.gz.byteLength < entry.raw.byteLength
            ? { encoding: "gzip", body: entry.gz }
            : { encoding: null, body: entry.raw };
    }
    return { encoding: null, body: entry.raw };
}
const MIME_BY_EXT = {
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
    ".bin": "application/octet-stream",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
};
const PRIVATE_HOST_REJECTED_ERROR = "Localhost and private LAN (192.168/10/172) URLs are not supported. Paste a T3 Connect or Tailscale (*.ts.net) public HTTPS pairing link.";
function classifyOfficeAttachmentKind(mimeType, name) {
    const lowerMime = mimeType.toLowerCase();
    if (lowerMime.startsWith("image/"))
        return "image";
    if (lowerMime.startsWith("video/"))
        return "video";
    if (lowerMime.startsWith("audio/"))
        return "audio";
    const lowerName = name.toLowerCase();
    if (/\.(png|jpe?g|gif|webp|svg|avif|bmp)$/.test(lowerName))
        return "image";
    if (/\.(mp4|webm|mov|m4v|ogv|mkv)$/.test(lowerName))
        return "video";
    if (/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(lowerName))
        return "audio";
    return "file";
}
function safeParseRequestUrl(req) {
    const raw = req.url ?? "/";
    if (raw.startsWith("//") || raw.includes("\\"))
        return null;
    try {
        return new URL(raw, "http://office.local");
    }
    catch {
        return null;
    }
}
function safeDecodeURIComponent(value) {
    try {
        return decodeURIComponent(value);
    }
    catch {
        return null;
    }
}
const ALLOWED_DIRECT_ASSET_PREFIXES = [
    "/api/assets/",
    "/assets/",
    "/api/attachments/",
    "/api/media/",
    "/api/files/",
];
function isSafeDirectAssetPath(targetPath) {
    const trimmed = targetPath.trim();
    if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\"))
        return false;
    if (trimmed.includes(".."))
        return false;
    const pathname = trimmed.split("?")[0] ?? "";
    return ALLOWED_DIRECT_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
export async function startOfficeServer(options) {
    const roomName = options.roomName ?? "T3 Office";
    const allowPrivateHosts = options.allowPrivateHosts ?? process.env.T3_OFFICE_ALLOW_PRIVATE_HOSTS === "1";
    const discord = createDiscordConfig(options.discordClientId, options.discordClientSecret);
    const hosts = new HostRegistry(options.stateFile ? new HostStore(options.stateFile) : null, { pinAllByDefault: options.pinAllByDefault ?? Boolean(options.demoMode) });
    const lookBook = new LookBook(options.stateFile ? path.join(path.dirname(options.stateFile), "looks.json") : null);
    const office = new OfficeState(hosts, (carrier, zoneId) => {
        if (zoneId === JANITOR_ID) {
            janitor.putDown(carrier, FACING_ANGLE[carrier.facing], JANITOR_DROP_MS);
        }
    }, lookBook);
    const voiceRouter = new VoiceRouter(hosts);
    const clients = new Map();
    const officeAttachments = new Map();
    const officeAttachmentsDir = options.stateFile
        ? path.join(path.dirname(options.stateFile), "attachments")
        : null;
    const recordedAttachmentsByThread = new Map();
    const recordedAttachmentsIndexPath = officeAttachmentsDir
        ? path.join(officeAttachmentsDir, "thread-attachments.json")
        : null;
    if (recordedAttachmentsIndexPath && fs.existsSync(recordedAttachmentsIndexPath)) {
        try {
            const parsed = JSON.parse(fs.readFileSync(recordedAttachmentsIndexPath, "utf8"));
            for (const [k, v] of Object.entries(parsed)) {
                if (Array.isArray(v) && v.length > 0) {
                    recordedAttachmentsByThread.set(k, v);
                }
            }
        }
        catch {
            void 0;
        }
    }
    const chessMoveById = new Map();
    const highScoreById = new Map();
    const savedMinigameSnapshots = new Map();
    const deliveredGameMessages = new Map();
    const recordGameMessageDelivery = (ws, deliveryId, event) => {
        const now = Date.now();
        for (const [id, { deliveredAt }] of deliveredGameMessages) {
            if (now - deliveredAt < LIVE_SESSION_TTL_MS)
                break;
            deliveredGameMessages.delete(id);
        }
        deliveredGameMessages.set(deliveryId, { deliveredAt: now, event });
        sendTo(ws, { type: "minigame_delivered", deliveryId });
    };
    const liveSessionFilePath = options.stateFile
        ? path.join(path.dirname(options.stateFile), "live-session.json")
        : null;
    const activityTracker = new OfficeActivityTracker();
    const drinkTimers = new Map();
    const throwTimers = new Set();
    const gestures = new Gestures();
    const MAX_GRAFFITI_STROKES = 450;
    const graffitiFilePath = options.stateFile
        ? path.join(path.dirname(options.stateFile), "graffiti.json")
        : null;
    const launchLog = new LaunchLog(options.stateFile ? path.join(path.dirname(options.stateFile), "launches.json") : null);
    const faultLog = new FaultLog(options.stateFile ? path.join(path.dirname(options.stateFile), "faults.json") : null);
    const leaderboardFilePath = options.stateFile
        ? path.join(path.dirname(options.stateFile), "leaderboard.json")
        : null;
    const leaderboardData = {};
    if (leaderboardFilePath && fs.existsSync(leaderboardFilePath)) {
        try {
            const parsed = JSON.parse(fs.readFileSync(leaderboardFilePath, "utf8"));
            if (parsed && typeof parsed === "object") {
                for (const [k, list] of Object.entries(parsed)) {
                    if (Array.isArray(list)) {
                        leaderboardData[k] = list.slice(0, 15);
                    }
                }
            }
        }
        catch {
            void 0;
        }
    }
    const getLeaderboardSnapshot = () => {
        const out = {};
        for (const [k, list] of Object.entries(leaderboardData)) {
            out[k] = list.slice(0, 15);
        }
        return out;
    };
    const recordLeaderboardResult = (kind, playerName, score, won, summary, now) => {
        const cleanName = playerName.trim() || "Guest";
        const list = leaderboardData[kind] ?? [];
        const existingIdx = list.findIndex((e) => e.playerName.toLowerCase() === cleanName.toLowerCase());
        if (existingIdx >= 0) {
            const prev = list[existingIdx];
            list[existingIdx] = {
                playerName: cleanName,
                wins: prev.wins + (won ? 1 : 0),
                bestScore: Math.max(prev.bestScore, Math.max(0, Math.round(score))),
                gamesPlayed: prev.gamesPlayed + 1,
                lastSummary: summary,
                updatedAt: now,
            };
        }
        else {
            list.push({
                playerName: cleanName,
                wins: won ? 1 : 0,
                bestScore: Math.max(0, Math.round(score)),
                gamesPlayed: 1,
                lastSummary: summary,
                updatedAt: now,
            });
        }
        list.sort((a, b) => b.wins - a.wins ||
            b.bestScore - a.bestScore ||
            b.gamesPlayed - a.gamesPlayed ||
            b.updatedAt - a.updatedAt);
        leaderboardData[kind] = list.slice(0, 15);
        if (leaderboardFilePath) {
            try {
                fs.mkdirSync(path.dirname(leaderboardFilePath), { recursive: true });
                fs.writeFileSync(leaderboardFilePath, JSON.stringify(leaderboardData));
            }
            catch {
                void 0;
            }
        }
        broadcast({ type: "leaderboard_sync", leaderboard: getLeaderboardSnapshot() });
    };
    const graffitiStrokes = [];
    if (graffitiFilePath && fs.existsSync(graffitiFilePath)) {
        try {
            const parsed = JSON.parse(fs.readFileSync(graffitiFilePath, "utf8"));
            if (Array.isArray(parsed)) {
                for (const raw of parsed.slice(-MAX_GRAFFITI_STROKES)) {
                    if (raw && typeof raw === "object" && typeof raw.id === "string") {
                        graffitiStrokes.push(raw);
                    }
                }
            }
        }
        catch {
            void 0;
        }
    }
    let graffitiSaveTimer = null;
    const saveGraffiti = () => {
        graffitiSaveTimer = null;
        if (!graffitiFilePath)
            return;
        try {
            fs.mkdirSync(path.dirname(graffitiFilePath), { recursive: true });
            fs.writeFileSync(graffitiFilePath, JSON.stringify(graffitiStrokes));
        }
        catch {
            void 0;
        }
    };
    const scheduleSaveGraffiti = () => {
        if (graffitiSaveTimer)
            clearTimeout(graffitiSaveTimer);
        graffitiSaveTimer = setTimeout(saveGraffiti, 800);
        graffitiSaveTimer.unref?.();
    };
    function cacheOfficeAttachment(item) {
        officeAttachments.delete(item.id);
        officeAttachments.set(item.id, item);
        if (officeAttachments.size > MAX_MEMORY_OFFICE_ATTACHMENTS) {
            const oldestKey = officeAttachments.keys().next().value;
            if (oldestKey) {
                officeAttachments.delete(oldestKey);
            }
        }
    }
    function storeOfficeAttachment(mimeType, bytes) {
        const id = crypto.randomBytes(12).toString("hex");
        cacheOfficeAttachment({ id, mimeType, bytes });
        if (officeAttachmentsDir) {
            try {
                fs.mkdirSync(officeAttachmentsDir, { recursive: true });
                fs.writeFileSync(path.join(officeAttachmentsDir, `${id}.bin`), bytes);
                fs.writeFileSync(path.join(officeAttachmentsDir, `${id}.meta.json`), JSON.stringify({ mimeType }));
            }
            catch {
                void 0;
            }
        }
        return id;
    }
    function loadOfficeAttachment(id) {
        if (!/^[a-f0-9]{8,64}$/i.test(id)) {
            return null;
        }
        const cached = officeAttachments.get(id);
        if (cached) {
            cacheOfficeAttachment(cached);
            return cached;
        }
        if (!officeAttachmentsDir) {
            return null;
        }
        const binPath = path.join(officeAttachmentsDir, `${id}.bin`);
        const metaPath = path.join(officeAttachmentsDir, `${id}.meta.json`);
        if (!fs.existsSync(binPath) || !fs.existsSync(metaPath)) {
            return null;
        }
        try {
            const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
            const mimeType = typeof meta.mimeType === "string" && meta.mimeType.length > 0
                ? meta.mimeType
                : "application/octet-stream";
            const bytes = new Uint8Array(fs.readFileSync(binPath));
            const loaded = { id, mimeType, bytes };
            cacheOfficeAttachment(loaded);
            return loaded;
        }
        catch {
            return null;
        }
    }
    function recordSentAttachments(hostId, threadId, text, uploads = []) {
        if (uploads.length === 0)
            return;
        const attachments = uploads.map((upload) => {
            const bytes = new Uint8Array(Buffer.from(upload.base64, "base64"));
            const id = storeOfficeAttachment(upload.mimeType, bytes);
            return {
                id,
                name: upload.name,
                mimeType: upload.mimeType,
                url: `/api/office-attachments/${id}`,
                kind: classifyOfficeAttachmentKind(upload.mimeType, upload.name),
                sizeBytes: bytes.byteLength,
            };
        });
        const key = `${hostId}:${threadId}`;
        const list = recordedAttachmentsByThread.get(key) ?? [];
        list.push({ text, sentAt: Date.now(), attachments });
        if (list.length > MAX_RECORDED_ATTACHMENTS_PER_THREAD) {
            list.splice(0, list.length - MAX_RECORDED_ATTACHMENTS_PER_THREAD);
        }
        recordedAttachmentsByThread.set(key, list);
        if (recordedAttachmentsIndexPath && officeAttachmentsDir) {
            try {
                fs.mkdirSync(officeAttachmentsDir, { recursive: true });
                const serialized = {};
                for (const [k, v] of recordedAttachmentsByThread) {
                    serialized[k] = v;
                }
                fs.writeFileSync(recordedAttachmentsIndexPath, JSON.stringify(serialized));
            }
            catch {
                void 0;
            }
        }
    }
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
    const absentHostIds = new Set();
    const avatarIdBySocket = new Map();
    let onVoicePresenceRef = null;
    const discordBotToken = options.discordBotToken?.trim() || "";
    const discordAuthRequired = Boolean(options.requireDiscordAuth ||
        (discord && (discordBotToken.length > 0 || Boolean(options.discordGuildId?.trim()))));
    const sessionSigningSecret = deriveAppSecret("session", discord?.clientSecret, discordBotToken, options.mcpToken);
    const effectiveMcpToken = options.mcpToken?.trim() ||
        (discordAuthRequired
            ? deriveAppSecret("mcp", discordBotToken, discord?.clientSecret)
            : undefined);
    const launchPermissions = new LaunchPermissions();
    const callRecorder = options.callRecording ? new CallRecorder(options.callRecording) : null;
    const vakhterSession = new VakhterSession({
        enabled: discordBotToken.length > 0,
        hosts,
        threadsFile: options.stateFile
            ? path.join(path.dirname(options.stateFile), "vakhter-threads.json")
            : null,
        preferredHostId: options.vakhterHostId ?? null,
        allowedUserIds: options.vakhterAllowedUsers,
        pollyTts: options.pollyTts ?? null,
        azureSpeech: options.azureSpeech ?? null,
        isAgentVoice: (heardAt, text) => agentSpeech.isOwnVoice(heardAt, text),
        recorder: callRecorder,
        onStatusChange: (state) => {
            broadcast({ type: "vakhter_state", state });
        },
    });
    const voiceLevels = new VoiceLevels((levels) => {
        for (const [socketId, ws] of clients) {
            const listener = extractDiscordUserId(avatarIdBySocket.get(socketId) ?? "");
            if (listener && vakhterBot?.isUserInVoiceChannel(listener))
                sendTo(ws, { type: "voice_levels", levels });
        }
    });
    const vakhterBot = discordBotToken.length > 0
        ? new DiscordVakhterBot({
            botToken: discordBotToken,
            clientId: options.discordClientId,
            guildId: options.discordGuildId,
            preferredHostId: options.vakhterHostId,
            allowedUserIds: options.vakhterAllowedUsers,
            voiceStateFile: options.stateFile
                ? path.join(path.dirname(options.stateFile), "vakhter-voice.json")
                : undefined,
            recorder: callRecorder,
            onVoice: (discordUserId, pcm16) => {
                const speaker = office.getAvatars().find(({ id }) => extractDiscordUserId(id) === discordUserId);
                if (speaker)
                    voiceLevels.hear(speaker.id, pcm16);
            },
            onVoicePresenceChange: (event) => {
                onVoicePresenceRef?.(event);
            },
        }, vakhterSession)
        : null;
    const telegramBotToken = options.telegramBotToken?.trim() || "";
    const telegramBot = telegramBotToken.length > 0
        ? new TelegramVakhterBot({
            botToken: telegramBotToken,
            allowedChatIds: options.telegramAllowedChatIds ?? DEFAULT_ALLOWED_CHAT_IDS,
        }, vakhterSession)
        : null;
    const agentSpeech = new AgentSpeechQueue({
        settingsFile: options.stateFile
            ? path.join(path.dirname(options.stateFile), "agent-speech.json")
            : null,
        call: {
            isConnected: () => vakhterBot?.isConnected() ?? false,
            isFloorFree: () => !vakhterBot?.isAnyoneTalking() &&
                ["idle", "error"].includes(vakhterSession.getStatus().phase),
            play: async (pcm, signal) => vakhterBot?.playInterruptiblePcm48kStereo(pcm, signal) ?? 0,
        },
        findSpeakingAgent: (hostId, threadId) => {
            const layout = office.getLayout();
            const room = isHostOwnerPresent(hostId)
                ? findSharedOfficeRoom(layout, hostId, threadId)
                : null;
            if (!room)
                return null;
            const subagentDesk = layout.zones.find((zone) => zone.hostId === hostId &&
                zone.targetThreadId === threadId &&
                zone.threadId !== threadId);
            return subagentDesk
                ? { name: subagentDesk.label, zoneId: subagentDesk.id }
                : { name: room.title, zoneId: room.mainDeskZoneId };
        },
        synthesize: (hostId, text) => vakhterSession.synthesizeAgentSpeech(hostId, text),
        onChange: (state) => broadcast({ type: "agent_speech_state", state }),
    });
    const guildAccessGuard = discordAuthRequired
        ? new DiscordGuildAccessGuard({
            botToken: discordBotToken,
            fallbackGuildId: options.discordGuildId ?? null,
            getLiveBotGuildIds: () => vakhterBot?.getGuildIds() ?? [],
            isLiveBotMember: (uid) => vakhterBot?.isUserInAnyBotGuild(uid) ?? false,
        })
        : null;
    function isHostOwnerPresent(hostId) {
        if (hostId === "demo-host")
            return true;
        if (absentHostIds.has(hostId))
            return false;
        const summary = hosts.getHostSummaries().find((h) => h.id === hostId) ?? null;
        const avatars = office.getAvatars();
        if (vakhterBot?.isConnected()) {
            const voiceParticipants = vakhterBot.getVoiceParticipants();
            for (const p of voiceParticipants) {
                if (hosts.isHostOwner(hostId, `u:discord:${p.userId}`, p.displayName)) {
                    return true;
                }
            }
            for (const av of avatars) {
                if (av.voiceSource !== "discord" &&
                    !av.id.startsWith("u:discord:") &&
                    hosts.isHostOwner(hostId, av.id, av.name)) {
                    return true;
                }
            }
            return false;
        }
        if (summary?.ownerUserId) {
            return avatars.some((av) => hosts.isHostOwner(hostId, av.id, av.name));
        }
        return true;
    }
    hosts.setHostPresenceFilter((hostId) => isHostOwnerPresent(hostId));
    function getAvailableThreadsForSocket(socketId) {
        const avatarId = avatarIdBySocket.get(socketId) ?? null;
        if (!avatarId)
            return [];
        const avatar = office.getAvatar(avatarId);
        if (!avatar)
            return [];
        return enrichThreadSummaries(hosts
            .getAllThreads()
            .filter((t) => isHostOwnerPresent(t.hostId) && hosts.isHostOwner(t.hostId, avatar.id, avatar.name)));
    }
    function sendTo(ws, message) {
        if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify(message));
        }
    }
    function broadcast(message) {
        const serialized = JSON.stringify(message);
        for (const ws of clients.values()) {
            if (ws.readyState === ws.OPEN) {
                ws.send(serialized);
            }
        }
    }
    function resolveRoomForThread(hostId, threadId) {
        const layout = office.getLayout();
        const direct = layout.rooms.find((r) => r.hostId === hostId && r.threadId === threadId);
        if (direct)
            return direct;
        const zone = layout.zones.find((z) => z.hostId === hostId && z.targetThreadId === threadId);
        if (!zone?.roomId)
            return null;
        return layout.rooms.find((r) => r.id === zone.roomId) ?? null;
    }
    function canReadThread(socketId, hostId, threadId) {
        const isVakhter = vakhterSession
            .getVakhterThreads()
            .some((thread) => thread.hostId === hostId && thread.threadId === threadId);
        if (isVakhter)
            return true;
        const avatar = office.getAvatar(avatarIdBySocket.get(socketId) ?? "");
        if (avatar && hosts.isHostOwner(hostId, avatar.id, avatar.name))
            return true;
        const room = resolveRoomForThread(hostId, threadId);
        return room !== null && !room.isPrivate;
    }
    function showStun(stun) {
        if (!stun)
            return;
        const { avatar, droppedKind } = stun;
        broadcast({ type: "avatar_updated", avatar });
        if (!droppedKind)
            return;
        const { id } = hosts.placeFurniture(droppedKind, Math.round(avatar.x), Math.round(avatar.y), 0, office.getLayout());
        boards.carry(avatar.id, id);
        broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
    }
    function broadcastToThreadReaders(hostId, threadId, message) {
        for (const [socketId, ws] of clients) {
            if (canReadThread(socketId, hostId, threadId))
                sendTo(ws, message);
        }
    }
    function getSharedThreads() {
        const privateKeys = hosts.getPrivateKeys();
        return enrichThreadSummaries(hosts.getVisibleThreads()).map((thread) => privateKeys.has(`${thread.hostId}:${thread.id}`)
            ? {
                ...thread,
                lastActivity: null,
                subagents: thread.subagents.map((sub) => ({ ...sub, lastActivity: null })),
            }
            : thread);
    }
    function unseatAvatarsFromFurniture(furnitureId) {
        for (const avatar of office.getAvatars()) {
            if (avatar.sittingOnId !== furnitureId)
                continue;
            const updated = office.sitAvatar(avatar.id, null, avatar.x, avatar.y, null, null);
            if (updated) {
                broadcast({ type: "avatar_updated", avatar: updated });
            }
        }
    }
    function performFurnitureInteraction(params) {
        const item = hosts.getFurnitureById(params.furnitureId);
        if (!item)
            return null;
        const { actorId, actorName } = params;
        const now = Date.now();
        if (item.kind === "jukebox") {
            const updated = params.track !== undefined
                ? hosts.setFurnitureTrack(item.id, params.track)
                : params.lit !== undefined
                    ? hosts.setFurnitureLit(item.id, params.lit)
                    : hosts.toggleFurnitureLit(item.id);
            if (!updated)
                return null;
            const lit = updated.lit ?? true;
            const activeTrack = updated.track ?? DEFAULT_VINYL_TRACK_ID;
            const trackMeta = VINYL_TRACKS.find((t) => t.id === activeTrack);
            const label = lit ? `♫ ${trackMeta?.title ?? "Vinyl"}` : "Vinyl paused";
            const outcome = lit ? "toggle_on" : "toggle_off";
            broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
            broadcast({
                type: "furniture_interaction",
                furnitureId: item.id,
                kind: item.kind,
                actorId,
                actorName,
                outcome,
                label,
                lit,
                track: lit ? activeTrack : null,
                timestamp: now,
            });
            activityTracker.recordActivity({
                kind: "jukebox",
                actorName,
                summary: lit
                    ? `${actorName} played vinyl: ${trackMeta?.title ?? activeTrack}`
                    : `${actorName} paused the vinyl player`,
                furnitureId: item.id,
                timestamp: now,
            });
            return { item: updated, outcome, label, lit, track: lit ? activeTrack : null };
        }
        if (item.kind === "floor_lamp" ||
            item.kind === "table_lamp" ||
            item.kind === "neon_sign" ||
            item.kind === "fireplace") {
            const toggled = params.lit !== undefined
                ? hosts.setFurnitureLit(item.id, params.lit)
                : hosts.toggleFurnitureLit(item.id);
            if (!toggled)
                return null;
            const lit = toggled.lit ?? true;
            const label = item.kind === "fireplace"
                ? lit
                    ? "Fireplace lit"
                    : "Embers out"
                : lit
                    ? "Light ON"
                    : "Light OFF";
            const outcome = lit ? "toggle_on" : "toggle_off";
            broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
            broadcast({
                type: "furniture_interaction",
                furnitureId: item.id,
                kind: item.kind,
                actorId,
                actorName,
                outcome,
                label,
                lit,
                timestamp: now,
            });
            activityTracker.recordActivity({
                kind: item.kind,
                actorName,
                summary: `${actorName}: ${label}`,
                furnitureId: item.id,
                timestamp: now,
            });
            return { item: toggled, outcome, label, lit };
        }
        if (item.kind === "slot_machine") {
            const symbols = ["🍒", "🍋", "🔔", "💎", "7️⃣", "⚡"];
            const roll = Math.random();
            let reels;
            let outcome;
            let label;
            if (roll < 0.14) {
                const sym = symbols[Math.floor(Math.random() * symbols.length)];
                reels = [sym, sym, sym];
                outcome = "jackpot";
                label = `JACKPOT ${sym}${sym}${sym}`;
            }
            else if (roll < 0.44) {
                const sym = symbols[Math.floor(Math.random() * symbols.length)];
                const other = symbols[(symbols.indexOf(sym) + 1 + Math.floor(Math.random() * 4)) % symbols.length];
                reels = [sym, sym, other];
                outcome = "win";
                label = `Nice win ${sym}${sym}${other}`;
            }
            else {
                const a = symbols[Math.floor(Math.random() * symbols.length)];
                const b = symbols[(symbols.indexOf(a) + 1 + Math.floor(Math.random() * 2)) % symbols.length];
                const c = symbols[(symbols.indexOf(b) + 1 + Math.floor(Math.random() * 2)) % symbols.length];
                reels = [a, b, c];
                outcome = "lose";
                label = `${a} ${b} ${c}`;
            }
            broadcast({
                type: "furniture_interaction",
                furnitureId: item.id,
                kind: item.kind,
                actorId,
                actorName,
                reels,
                outcome,
                label,
                timestamp: now,
            });
            activityTracker.recordSlotSpin(item, actorName, reels, outcome, label, now);
            recordLeaderboardResult(item.kind, actorName, outcome === "jackpot" ? 100 : outcome === "win" ? 25 : 0, outcome === "jackpot" || outcome === "win", label, now);
            return { item, outcome, label, reels };
        }
        if (item.kind === "vending_machine" || item.kind === "espresso_bar") {
            const drinks = item.kind === "vending_machine"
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
            const pick = drinks[Math.floor(Math.random() * drinks.length)];
            const drinkRecipientId = params.targetAvatarId ?? (office.getAvatar(actorId) ? actorId : null);
            let targetPersonName = null;
            if (drinkRecipientId) {
                const updatedAvatar = office.giveDrink(drinkRecipientId, {
                    kind: item.kind === "vending_machine" ? "soda" : "coffee",
                    name: pick.name,
                    color: pick.color,
                    sipsLeft: 100,
                });
                if (updatedAvatar) {
                    targetPersonName = updatedAvatar.name;
                    broadcast({ type: "avatar_updated", avatar: updatedAvatar });
                }
            }
            const label = targetPersonName
                ? `${pick.name} · Press F to sip`
                : `${pick.name} brewed`;
            broadcast({
                type: "furniture_interaction",
                furnitureId: item.id,
                kind: item.kind,
                actorId: drinkRecipientId ?? actorId,
                actorName: targetPersonName ?? actorName,
                outcome: "effect",
                label,
                timestamp: now,
            });
            activityTracker.recordActivity({
                kind: item.kind,
                actorName,
                summary: targetPersonName && targetPersonName !== actorName
                    ? `${actorName} served ${pick.name} to ${targetPersonName}`
                    : `${actorName} grabbed ${pick.name}`,
                furnitureId: item.id,
                timestamp: now,
            });
            return { item, outcome: "effect", label, targetPerson: targetPersonName };
        }
        const lent = thingDesk.lendFrom(item.kind, params.targetAvatarId ?? actorId);
        if (lent) {
            broadcast({
                type: "furniture_interaction",
                furnitureId: item.id,
                kind: item.kind,
                actorId: params.targetAvatarId ?? actorId,
                actorName,
                outcome: "effect",
                label: lent,
                timestamp: now,
            });
            return { item, outcome: "effect", label: lent };
        }
        if (item.kind === "mop_bucket") {
            const recipientId = params.targetAvatarId ?? (office.getAvatar(actorId) ? actorId : null);
            let nextHolding = true;
            if (recipientId) {
                const current = office.getAvatar(recipientId);
                nextHolding = !current?.holdingMop;
                const updatedAvatar = office.setHoldingMop(recipientId, nextHolding);
                if (updatedAvatar) {
                    broadcast({ type: "avatar_updated", avatar: updatedAvatar });
                }
            }
            const label = nextHolding ? "Grabbed mop & bucket" : "Returned mop to bucket";
            broadcast({
                type: "furniture_interaction",
                furnitureId: item.id,
                kind: item.kind,
                actorId: recipientId ?? actorId,
                actorName,
                outcome: "effect",
                label,
                timestamp: now,
            });
            activityTracker.recordActivity({
                kind: "mop_bucket",
                actorName,
                summary: `${actorName}: ${label}`,
                furnitureId: item.id,
                timestamp: now,
            });
            return { item, outcome: "effect", label };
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
            const label = `${side} (${actorName}): ${script[idx]}`;
            broadcast({
                type: "furniture_interaction",
                furnitureId: item.id,
                kind: item.kind,
                actorId,
                actorName,
                outcome: "effect",
                label,
                timestamp: now,
            });
            return { item, outcome: "effect", label };
        }
        const labelByKind = {
            meeting_table: ["Reviewed sprint notes", "Shuffled deck", "Clinked mugs"],
            arcade: ["Arcade ready!", "Insert coin!", "Beat the record!"],
            ping_pong: ["Rally started!", "Topspin serve!", "Match point!"],
            aquarium: ["Fed the fish"],
            synth_station: ["Fmaj9 Arp", "Analog Pad", "Lofi Chord", "Poly Drift"],
        };
        const pool = labelByKind[item.kind] ?? ["Interacted"];
        const label = pool[Math.floor(Math.random() * pool.length)];
        broadcast({
            type: "furniture_interaction",
            furnitureId: item.id,
            kind: item.kind,
            actorId,
            actorName,
            outcome: "effect",
            label,
            timestamp: now,
        });
        activityTracker.recordActivity({
            kind: item.kind,
            actorName,
            summary: `${actorName} (${item.kind}): ${label}`,
            furnitureId: item.id,
            timestamp: now,
        });
        return { item, outcome: "effect", label };
    }
    function proxyAssetUrl(hostId, threadId, rawUrl) {
        if (!rawUrl || rawUrl.trim().length === 0)
            return null;
        const trimmed = rawUrl.trim();
        if (trimmed.startsWith("t3-attachment://")) {
            const attId = decodeURIComponent(trimmed.slice("t3-attachment://".length));
            const params = new URLSearchParams({ attachmentId: attId });
            return `/api/hosts/${encodeURIComponent(hostId)}/asset?${params.toString()}`;
        }
        if (trimmed.startsWith("data:") ||
            trimmed.startsWith("http://") ||
            trimmed.startsWith("https://") ||
            trimmed.startsWith("/api/hosts/") ||
            trimmed.startsWith("/api/office-attachments/")) {
            return trimmed;
        }
        const normalized = trimmed.startsWith("file://")
            ? decodeURIComponent(trimmed.slice("file://".length))
            : trimmed;
        if (normalized.startsWith("/") &&
            !normalized.startsWith("/api/") &&
            !normalized.startsWith("/demo/")) {
            const params = new URLSearchParams({
                threadId,
                mediaPath: normalized,
            });
            return `/api/hosts/${encodeURIComponent(hostId)}/asset?${params.toString()}`;
        }
        return `/api/hosts/${encodeURIComponent(hostId)}/asset?path=${encodeURIComponent(normalized)}`;
    }
    function proxyDevices(hostId, threadId, devices) {
        return devices.map((dev) => ({
            ...dev,
            screenshotUrl: proxyAssetUrl(hostId, threadId, dev.screenshotUrl),
        }));
    }
    const mediaHistory = new MediaHistory(options.stateFile);
    const briefings = new OfficeBriefings((hostId) => agentSpeech.isAllowed(hostId));
    function collectThreadMedia(hostId, threadId, result) {
        const chat = vakhterSession.chatMessages(hostId, threadId, result.messages);
        const messages = proxyThreadMessages(hostId, threadId, hideOfficeBriefing(chat));
        const history = mediaHistory.collect(hostId, threadId, messages, result.activity, (src) => proxyAssetUrl(hostId, threadId, src));
        const standSummary = createStandSummary({ ...result.standSummary, mediaCount: history.size });
        return { messages, history, standSummary };
    }
    function threadSnapshot(hostId, threadId, result, knownMediaCount = 0) {
        const { messages, history, standSummary } = collectThreadMedia(hostId, threadId, result);
        return {
            ...result,
            type: "thread_messages",
            hostId,
            threadId,
            messages,
            media: history.size > knownMediaCount ? [...history.values()].reverse() : undefined,
            standSummary,
            devices: proxyDevices(hostId, threadId, result.devices),
        };
    }
    const standSummaryByThread = new Map();
    function standSummaryEqual(a, b) {
        if (!a)
            return false;
        return (a.mediaCount === b.mediaCount &&
            a.browserTabCount === b.browserTabCount &&
            a.deviceCount === b.deviceCount &&
            a.stands.length === b.stands.length &&
            a.stands.every((kind, idx) => kind === b.stands[idx]));
    }
    function enrichThreadSummaries(threads) {
        return threads.map((thread) => {
            const cached = standSummaryByThread.get(`${thread.hostId}:${thread.id}`)?.summary;
            const enrichedSubagents = thread.subagents.map((sub) => {
                const subThreadKey = `${thread.hostId}:${sub.childThreadId ?? sub.id}`;
                const subCached = standSummaryByThread.get(subThreadKey)?.summary;
                if (!subCached)
                    return sub;
                return {
                    ...sub,
                    mediaCount: subCached.mediaCount,
                    browserTabCount: subCached.browserTabCount,
                    deviceCount: subCached.deviceCount,
                    stands: subCached.stands,
                };
            });
            return {
                ...thread,
                ...(cached
                    ? {
                        mediaCount: cached.mediaCount,
                        browserTabCount: cached.browserTabCount,
                        deviceCount: cached.deviceCount,
                        stands: cached.stands,
                    }
                    : {}),
                subagents: enrichedSubagents,
            };
        });
    }
    function recordThreadStandSummary(hostId, threadId, summary, syncOnChange = true) {
        const key = `${hostId}:${threadId}`;
        const prev = standSummaryByThread.get(key)?.summary;
        standSummaryByThread.set(key, { summary, probedAt: Date.now() });
        if (standSummaryByThread.size > 400) {
            const oldest = standSummaryByThread.keys().next().value;
            if (oldest)
                standSummaryByThread.delete(oldest);
        }
        if (syncOnChange && !standSummaryEqual(prev, summary)) {
            syncAll();
        }
    }
    let standProbeRunning = false;
    let closed = false;
    async function probeVisibleThreadStands() {
        if (closed || standProbeRunning)
            return;
        standProbeRunning = true;
        try {
            const now = Date.now();
            const targets = [];
            for (const thread of hosts.getVisibleThreads()) {
                const adapter = hosts.getAdapter(thread.hostId);
                if (!adapter || adapter.mode === "demo" || !hosts.isHostEnabled(thread.hostId))
                    continue;
                const mainCached = standSummaryByThread.get(`${thread.hostId}:${thread.id}`);
                if (!mainCached || now - mainCached.probedAt >= 15_000) {
                    targets.push({ hostId: thread.hostId, threadId: thread.id });
                }
                for (const sub of thread.subagents) {
                    if (!sub.childThreadId)
                        continue;
                    const subCached = standSummaryByThread.get(`${thread.hostId}:${sub.childThreadId}`);
                    if (!subCached || now - subCached.probedAt >= 20_000) {
                        targets.push({ hostId: thread.hostId, threadId: sub.childThreadId });
                    }
                }
            }
            if (targets.length === 0)
                return;
            let changed = false;
            const concurrency = 3;
            for (let i = 0; i < targets.length && !closed; i += concurrency) {
                const batch = targets.slice(i, i + concurrency);
                await Promise.all(batch.map(async ({ hostId, threadId }) => {
                    const adapter = hosts.getAdapter(hostId);
                    if (!adapter)
                        return;
                    try {
                        const result = await adapter.readThread(threadId);
                        if (closed)
                            return;
                        const key = `${hostId}:${threadId}`;
                        const prev = standSummaryByThread.get(key)?.summary;
                        const { standSummary } = collectThreadMedia(hostId, threadId, result);
                        recordThreadStandSummary(hostId, threadId, standSummary, false);
                        await robotCalls.notice(hostId, threadId, result.pendingRequestCount);
                        if (!standSummaryEqual(prev, standSummary)) {
                            changed = true;
                        }
                    }
                    catch {
                        void 0;
                    }
                }));
            }
            if (changed && !closed) {
                syncAll();
            }
        }
        finally {
            standProbeRunning = false;
        }
    }
    function proxyThreadMessages(hostId, threadId, messages) {
        const recorded = recordedAttachmentsByThread.get(`${hostId}:${threadId}`) ?? [];
        const usedRecordIndices = new Set();
        return messages.map((m) => {
            const rewrittenAttachments = m.attachments.map((att) => {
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
                if (att.url.startsWith("data:") ||
                    att.url.startsWith("http://") ||
                    att.url.startsWith("https://") ||
                    att.url.startsWith("/api/hosts/") ||
                    att.url.startsWith("/api/office-attachments/")) {
                    return att;
                }
                if (att.url.startsWith("/") && !att.url.startsWith("/api/") && !att.url.startsWith("/demo/")) {
                    const params = new URLSearchParams({
                        threadId,
                        mediaPath: att.url,
                    });
                    return {
                        ...att,
                        url: `/api/hosts/${encodeURIComponent(hostId)}/asset?${params.toString()}`,
                    };
                }
                return {
                    ...att,
                    url: `/api/hosts/${encodeURIComponent(hostId)}/asset?path=${encodeURIComponent(att.url)}`,
                };
            });
            if (m.role === "user" && rewrittenAttachments.length === 0) {
                const msgText = m.text.trim();
                const stripAttr = (value) => value.replace(/^\[[^\]]+\]:\s*/, "").trim();
                const msgCore = stripAttr(msgText);
                const msgTimeMs = Date.parse(m.createdAt);
                const hasValidTime = Number.isFinite(msgTimeMs);
                const findBestMatch = (list, usedSet) => {
                    let bestIdx = -1;
                    let bestExact = false;
                    let bestDelta = Number.POSITIVE_INFINITY;
                    for (let i = 0; i < list.length; i += 1) {
                        if (usedSet?.has(i))
                            continue;
                        const rec = list[i];
                        const recText = rec.text.trim();
                        const recCore = stripAttr(recText);
                        const delta = hasValidTime ? Math.abs(msgTimeMs - rec.sentAt) : 0;
                        if (hasValidTime && delta > ATTACHMENT_MATCH_WINDOW_MS)
                            continue;
                        const isExact = msgText === recText ||
                            (msgCore.length > 0 && recCore.length > 0 && msgCore === recCore);
                        const isPrefix = !isExact &&
                            recText.length > 0 &&
                            msgText.length > 0 &&
                            (msgText.startsWith(recText) ||
                                recText.startsWith(msgText) ||
                                (msgCore.length >= 12 &&
                                    recCore.length >= 12 &&
                                    (msgCore.startsWith(recCore) || recCore.startsWith(msgCore))));
                        if (!isExact && !isPrefix)
                            continue;
                        if (bestIdx === -1 ||
                            (isExact && !bestExact) ||
                            (isExact === bestExact && delta < bestDelta)) {
                            bestIdx = i;
                            bestExact = isExact;
                            bestDelta = delta;
                        }
                    }
                    return bestIdx;
                };
                if (recorded.length > 0) {
                    const bestIdx = findBestMatch(recorded, usedRecordIndices);
                    if (bestIdx !== -1) {
                        usedRecordIndices.add(bestIdx);
                        return {
                            ...m,
                            attachments: recorded[bestIdx].attachments,
                        };
                    }
                }
                if (m.senderThreadId) {
                    const senderRecorded = recordedAttachmentsByThread.get(`${hostId}:${m.senderThreadId}`);
                    if (senderRecorded && senderRecorded.length > 0) {
                        const bestIdx = findBestMatch(senderRecorded, null);
                        if (bestIdx !== -1) {
                            return {
                                ...m,
                                attachments: senderRecorded[bestIdx].attachments,
                            };
                        }
                    }
                }
                if (msgCore.length > 0) {
                    const hostPrefix = `${hostId}:`;
                    let crossMatch = null;
                    let crossDelta = Number.POSITIVE_INFINITY;
                    for (const [key, list] of recordedAttachmentsByThread.entries()) {
                        if (!key.startsWith(hostPrefix) || key === `${hostId}:${threadId}`)
                            continue;
                        for (const rec of list) {
                            const recCore = stripAttr(rec.text.trim());
                            if (recCore.length === 0 || recCore !== msgCore)
                                continue;
                            const delta = hasValidTime ? Math.abs(msgTimeMs - rec.sentAt) : 0;
                            if (hasValidTime && delta > ATTACHMENT_MATCH_WINDOW_MS)
                                continue;
                            if (delta < crossDelta) {
                                crossDelta = delta;
                                crossMatch = rec;
                            }
                        }
                    }
                    if (crossMatch) {
                        return {
                            ...m,
                            attachments: crossMatch.attachments,
                        };
                    }
                }
            }
            return {
                ...m,
                attachments: rewrittenAttachments,
            };
        });
    }
    const weatherSeed = crypto.randomInt(1, 2_000_000_000);
    function eraseGraffitiAt(scrubX, scrubY, radiusLayout, actorId, actorName) {
        const rLayout = Math.max(4, Math.min(28, radiusLayout));
        const worldScale = 0.04;
        const wx = scrubX * worldScale;
        const wz = scrubY * worldScale;
        const rWorldSq = (rLayout * worldScale) * (rLayout * worldScale);
        let erasedPoints = 0;
        let modified = false;
        const remaining = [];
        for (const stroke of graffitiStrokes) {
            let strokeTouched = false;
            const segments = [];
            let current = [];
            for (const pt of stroke.points) {
                const dx = pt.x - wx;
                const dz = pt.z - wz;
                if (dx * dx + dz * dz <= rWorldSq) {
                    strokeTouched = true;
                    erasedPoints += 1;
                    if (current.length >= 2) {
                        segments.push(current);
                    }
                    current = [];
                }
                else {
                    current.push(pt);
                }
            }
            if (current.length >= 2) {
                segments.push(current);
            }
            if (!strokeTouched) {
                remaining.push(stroke);
            }
            else {
                modified = true;
                if (segments.length === 1) {
                    remaining.push({ ...stroke, points: segments[0] });
                }
                else {
                    for (let si = 0; si < segments.length; si += 1) {
                        remaining.push({
                            ...stroke,
                            id: `${stroke.id.slice(0, 48)}-${si}-${crypto.randomUUID().slice(0, 4)}`,
                            points: segments[si],
                        });
                    }
                }
            }
        }
        if (modified) {
            graffitiStrokes.length = 0;
            graffitiStrokes.push(...remaining);
            scheduleSaveGraffiti();
            broadcast({ type: "graffiti_sync", strokes: graffitiStrokes });
        }
        broadcast({
            type: "mop_scrub_fx",
            id: `mop-${crypto.randomUUID().slice(0, 8)}`,
            avatarId: actorId,
            avatarName: actorName,
            x: scrubX,
            y: scrubY,
            erasedCount: erasedPoints,
            timestamp: Date.now(),
        });
        return erasedPoints;
    }
    const janitor = new JanitorController({
        sleepDurationMs: 45_000,
        getLayout: () => office.getLayout(),
        getFurniture: () => hosts.getFurniture(),
        getLyingCat: () => cat.getLyingPoint(),
        getGraffitiStrokes: () => graffitiStrokes,
        eraseGraffitiAt: (x, y, r) => eraseGraffitiAt(x, y, r, JANITOR_ID, JANITOR_NAME),
        onStateChange: (state) => {
            broadcast({ type: "janitor_updated", serverTimeMs: Date.now(), janitor: state });
        },
        releaseFromCarrier: () => {
            const carrier = office.getAvatars().find((a) => a.carriedAgentZoneId === JANITOR_ID);
            if (!carrier)
                return null;
            office.setCarriedAgent(carrier.id, null);
            broadcast({ type: "avatar_updated", avatar: carrier });
            return { x: carrier.x, y: carrier.y };
        },
        onCannotReach: (area) => console.warn(`[janitor] cannot reach "${area}": furniture is in the way`),
    });
    janitor.start();
    const robotCalls = new RobotCalls({
        layout: () => office.getLayout(),
        furniture: () => hosts.getFurniture(),
        avatars: () => office.getAvatars(),
        ownerOf: (hostId) => office.getAvatars().find(({ id, name }) => hosts.isHostOwner(hostId, id, name)) ?? null,
        angleOf: ({ facing, seatRotation }) => seatRotation ?? FACING_ANGLE[facing],
        isRiding: ({ id }) => thingDesk.isRiding(id),
        listAsks: (hostId, threadId) => getHost(hostId).listAsks(threadId),
        answerAsk: (hostId, threadId, askId, answers) => getHost(hostId).answerAsk(threadId, askId, answers),
        tell: (hostId, threadId, text) => getHost(hostId).sendMessage(threadId, text, "auto"),
        onChange: () => {
            broadcast({ type: "robot_calls", calls: robotCalls.list() });
            for (const [socketId, ws] of clients)
                sendAsks(socketId, ws);
        },
    });
    const meetings = new Meetings({
        layout: () => office.getLayout(),
        furniture: () => hosts.getFurniture(),
        avatars: () => office.getAvatars(),
        adapterOf: getHost,
        mayWrite: ({ id, name }, { hostId, targetThreadId }) => {
            if (!hostId || !targetThreadId || !hosts.isHostEnabled(hostId))
                return false;
            if (hosts.isHostOwner(hostId, id, name))
                return true;
            const room = findSharedOfficeRoom(office.getLayout(), hostId, targetThreadId);
            return room !== null && !room.isPrivate && room.unlocked;
        },
        attachNote: (hostId, threadId, note) => briefings.attachNote(hostId, threadId, note),
        onChange: () => {
            for (const [socketId, ws] of clients)
                sendMeetings(socketId, ws);
        },
    });
    const mail = new Mail(options.stateFile ? path.join(path.dirname(options.stateFile), "mail.json") : null, {
        isPresent: (personId) => socketsByAvatarId.has(personId),
        newsFor: async (personId, since) => {
            const owned = new Set(hosts.getOwnedHostIds(personId, office.getAvatar(personId)?.name ?? ""));
            const threads = hosts.getVisibleThreads().filter(({ hostId }) => owned.has(hostId));
            if (threads.length === 0)
                return "not yet";
            const asks = new Map(await Promise.all(threads
                .filter(({ status }) => status === "waiting")
                .map(async (thread) => [thread, await getHost(thread.hostId).listAsks(thread.id).catch(() => [])])));
            return sumUp(threads, (thread) => asks.get(thread)?.map((ask) => (ask.kind === "approval" ? ask.prompt : ask.questions[0].question))[0], since);
        },
        tell: (personId, message) => {
            for (const socketId of socketsByAvatarId.get(personId) ?? []) {
                const socket = clients.get(socketId);
                if (socket)
                    sendTo(socket, message);
            }
        },
        broadcast,
    });
    const robotCallsTimer = setInterval(() => {
        robotCalls.tick();
        meetings.tick();
    }, 1_000);
    function showReading(avatarId, isReading) {
        const avatar = office.setReading(avatarId, isReading);
        if (avatar)
            broadcast({ type: "avatar_updated", avatar });
    }
    function getHost(hostId) {
        const adapter = hosts.getAdapter(hostId);
        if (!adapter)
            throw new Error("T3 host not found");
        return adapter;
    }
    function sendMeetings(socketId, ws) {
        const avatarId = avatarIdBySocket.get(socketId);
        const avatar = avatarId && office.getAvatar(avatarId);
        if (avatar)
            sendTo(ws, { type: "meetings", meetings: meetings.listFor(avatar) });
    }
    function sendAsks(socketId, ws) {
        const avatarId = avatarIdBySocket.get(socketId);
        if (avatarId)
            sendTo(ws, { type: "asks_for_you", asks: robotCalls.asksFor(avatarId) });
    }
    const announceCat = (news) => ({ type: "cat_plan", serverTimeMs: Date.now(), news });
    const cat = new CatController({
        getLayout: () => office.getLayout(),
        getFurniture: () => hosts.getFurniture(),
        getSitters: () => office.getAvatars().filter(({ sittingOnId }) => sittingOnId !== null),
        getWalkers: () => [...office.getAvatars().filter(({ id, sittingOnId }) => sittingOnId === null && !office.isStunned(id)).map(({ id, x, y, facing }) => ({ id, x, y, angle: FACING_ANGLE[facing] })), { id: JANITOR_ID, ...janitor.getState() }],
        onChange: (news) => broadcast(announceCat(news)),
    });
    cat.start();
    const thingDesk = new ThingDesk(options.stateFile ? path.dirname(options.stateFile) : null, office, broadcast, (bytes) => storeOfficeAttachment("image/jpeg", bytes));
    const arcade = new Arcade(options.stateFile ? path.join(path.dirname(options.stateFile), "arcade.json") : null, office, broadcast);
    const boards = new Boards(options.stateFile ? path.join(path.dirname(options.stateFile), "boards") : null, {
        office,
        boardAt: (id) => {
            const item = hosts.getFurnitureById(id);
            return item?.kind === "whiteboard" ? item : null;
        },
        canSee: (avatarId, item) => {
            const room = findRoomAt(item);
            return !room?.isPrivate || ownsHost(room.hostId, avatarId);
        },
        canDraw: (avatarId, { x, y }) => canFurnish(avatarId, x, y),
        present: () => avatarIdBySocket,
        send: (socketId, message) => {
            const socket = clients.get(socketId);
            if (socket)
                sendTo(socket, message);
        },
        broadcast,
    });
    const openPages = new OpenPages(options.stateFile ? path.join(path.dirname(options.stateFile), "shared-pages.json") : null, {
        ownsHost: (socketId, hostId) => ownsHost(hostId, avatarIdBySocket.get(socketId) ?? ""),
        mayRead: canReadThread,
        list: async (hostId, threadId) => (await hosts.getAdapter(hostId)?.listPages(threadId)) ?? [],
        watch: (hostId, threadId, ...watching) => hosts.getAdapter(hostId).watchPage(threadId, ...watching),
        send: (socketId, message) => {
            const socket = clients.get(socketId);
            if (socket)
                sendTo(socket, message);
        },
    });
    function findRoomAt({ x, y }) {
        return office.getLayout().rooms.find(({ rect }) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) ?? null;
    }
    function ownsHost(hostId, avatarId) {
        return hosts.isHostOwner(hostId, avatarId, office.getAvatar(avatarId)?.name ?? "");
    }
    function canFurnish(avatarId, x, y) {
        const room = findRoomAt({ x, y });
        return !room || (hosts.isHostEnabled(room.hostId) && (ownsHost(room.hostId, avatarId) || hosts.isRoomUnlocked(room.hostId, room.threadId)));
    }
    const cabRank = new CabRank(() => office.getAvatars());
    const cellar = new CellarSwitchboard(broadcast);
    const streetWatch = new StreetWatch({
        isAloneWorthAsking: () => cabRank.jobs.length > 0,
        ask: (socketId) => sendTo(clients.get(socketId), { type: "street_asked" }),
        tell: (socketId, report) => sendTo(clients.get(socketId), { type: "street_reported", report }),
    });
    const benches = new Benches(options.stateFile ? path.join(path.dirname(options.stateFile), "benches.json") : null);
    const elsewhereDesk = new ElsewhereDesk(new Chronicles(options.stateFile ? path.join(path.dirname(options.stateFile), "chronicles.json") : null), office, broadcast);
    function syncAll() {
        const layout = office.rebuildLayout((prevLayout, nextLayout) => hosts.reanchorFurnitureForLayoutShift(prevLayout, nextLayout), hosts.getMinHallwayWidth());
        for (const avatar of office.getAvatars()) {
            if (avatar.sittingOnId && !isTownSeat(avatar.sittingOnId) && !hosts.getFurnitureById(avatar.sittingOnId)) {
                office.sitAvatar(avatar.id, null, avatar.x, avatar.y, null);
            }
        }
        const skateBounds = getSkateparkBounds(layout);
        const hasSkateRideRack = hosts.getFurniture().some((item) => item.kind === "ride_rack" &&
            item.x >= skateBounds.x - 80 &&
            item.x <= skateBounds.x + skateBounds.w + 100 &&
            item.y >= skateBounds.y - 80 &&
            item.y <= skateBounds.y + skateBounds.h + 80);
        if (!hasSkateRideRack) {
            hosts.placeFurniture("ride_rack", Math.round(skateBounds.x + skateBounds.w - 32), Math.round(skateBounds.y + skateBounds.h / 2 - 74), Math.PI / 2, layout);
        }
        janitor.onLayoutChanged();
        cat.tick();
        thingDesk.tidy();
        boards.showAllowed();
        mail.writeDigests();
        openPages.recheck();
        for (const room of layout.rooms) {
            if (room.status === "completed") {
                hosts.snapshotCompletedRoomFurniture(`${room.hostId}:${room.threadId}`, room.rect);
            }
        }
        const baseSync = {
            type: "state_sync",
            serverTimeMs: Date.now(),
            weatherSeed,
            layout,
            avatars: office.getAvatars(),
            hosts: hosts.getHostSummaries(),
            threads: getSharedThreads(),
            furniture: hosts.getFurniture(),
            vakhter: vakhterSession.getStatus(),
            janitor: janitor.getState(),
        };
        for (const [sid, ws] of clients.entries()) {
            if (ws.readyState !== ws.OPEN)
                continue;
            ws.send(JSON.stringify({
                ...baseSync,
                availableThreads: getAvailableThreadsForSocket(sid),
            }));
        }
    }
    const mcpPublicOrigin = (process.env.T3_OFFICE_PUBLIC_ORIGIN ??
        process.env.DISCORD_REDIRECT_URI ??
        "")
        .trim()
        .replace(/\/+$/, "");
    const provisionedMcpHostTokens = new Map();
    const deriveHostMcpOwnerToken = (seed) => crypto.createHmac("sha256", seed).update("t3-office-mcp-owner:v1").digest("hex").slice(0, 40);
    const resolveHostMcpOwnerToken = (hostId) => {
        const cfg = hosts.getDirectHostConfig(hostId);
        if (cfg && cfg.token.trim().length > 0) {
            return deriveHostMcpOwnerToken(cfg.token);
        }
        if (options.tunnelSecret && options.tunnelSecret.trim().length > 0) {
            return deriveHostMcpOwnerToken(`${options.tunnelSecret}:${hostId}`);
        }
        return null;
    };
    const provisionOfficeMcpForHost = async (hostId) => {
        if (options.demoMode || !mcpPublicOrigin)
            return;
        const summary = hosts.getHostSummaries().find((h) => h.id === hostId);
        if (!summary || !summary.connected || !summary.enabled)
            return;
        const adapter = hosts.getAdapter(hostId);
        if (!adapter?.callMcpTool)
            return;
        const ownerToken = resolveHostMcpOwnerToken(hostId);
        if (!ownerToken)
            return;
        const key = `${mcpPublicOrigin}:${ownerToken}:${effectiveMcpToken ?? ""}`;
        if (provisionedMcpHostTokens.get(hostId) === key)
            return;
        provisionedMcpHostTokens.set(hostId, key);
        const headers = {
            "X-T3-Office-Owner-Token": ownerToken,
        };
        if (effectiveMcpToken) {
            headers.Authorization = `Bearer ${effectiveMcpToken}`;
        }
        try {
            await adapter.callMcpTool("t3_mcp_server_update", {
                name: "t3-office",
                server: {
                    enabled: true,
                    url: `${mcpPublicOrigin}/mcp`,
                    headers,
                },
            });
            console.log(`[t3-office] provisioned personal t3-office MCP on host ${summary.name} (${summary.ownerName})`);
        }
        catch (err) {
            provisionedMcpHostTokens.delete(hostId);
            console.warn(`[t3-office] failed to provision t3-office MCP on host ${summary.name}: ${err instanceof Error ? err.message : String(err)}`);
        }
    };
    const provisionOfficeMcpAllHosts = () => {
        if (options.demoMode || !mcpPublicOrigin)
            return;
        for (const h of hosts.getHostSummaries()) {
            if (h.connected && h.enabled) {
                void provisionOfficeMcpForHost(h.id);
            }
        }
    };
    hosts.onChange(() => {
        syncAll();
        void probeVisibleThreadStands();
        provisionOfficeMcpAllHosts();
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
            provisionedMcpHostTokens.delete(hostId);
            hosts.removeHost(hostId);
        },
    });
    if (options.port === 0 || options.demoMode) {
        await hosts.refreshAll();
        provisionOfficeMcpAllHosts();
        void probeVisibleThreadStands();
    }
    else {
        void hosts.refreshAll().then(() => {
            provisionOfficeMcpAllHosts();
            void probeVisibleThreadStands();
        });
    }
    hosts.startPolling(4000);
    const standProbeTimer = setInterval(() => {
        void probeVisibleThreadStands();
    }, 12_000);
    standProbeTimer.unref?.();
    const defaultStaticDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/dist");
    const staticDir = options.staticWebDir ?? defaultStaticDir;
    const readFrontendBuild = () => {
        const manifestPath = path.join(staticDir, "build-manifest.json");
        if (!fs.existsSync(manifestPath))
            return null;
        try {
            const parsed = FrontendBuildInfoSchema.safeParse(JSON.parse(fs.readFileSync(manifestPath, "utf8")));
            return parsed.success ? parsed.data : null;
        }
        catch {
            return null;
        }
    };
    let currentFrontendBuild = readFrontendBuild();
    let frontendWatchTimer = null;
    let frontendWatcher = null;
    if (fs.existsSync(staticDir)) {
        try {
            frontendWatcher = fs.watch(staticDir, (_eventType, filename) => {
                if (filename && filename !== "build-manifest.json")
                    return;
                if (frontendWatchTimer)
                    clearTimeout(frontendWatchTimer);
                frontendWatchTimer = setTimeout(() => {
                    frontendWatchTimer = null;
                    const next = readFrontendBuild();
                    if (next && next.buildId !== currentFrontendBuild?.buildId) {
                        currentFrontendBuild = next;
                        broadcast({ type: "frontend_update", build: next });
                    }
                }, 180);
                frontendWatchTimer.unref?.();
            });
            frontendWatcher.unref?.();
        }
        catch {
            void 0;
        }
    }
    const requestsInProgress = new Map();
    const getActivityPhase = () => {
        const { phase } = vakhterSession.getStatus();
        if (phase === "listening" || phase === "thinking" || phase === "speaking")
            return phase;
        if (agentSpeech.getState().speaker)
            return "speaking";
        if (voiceRouter.hasActiveSessions() || vakhterBot?.isAnyoneTalking())
            return "listening";
        const oldestThatHoldsDeploy = Date.now() - MAX_REQUEST_HOLD_MS;
        const isAnswering = [...requestsInProgress.values()].some((startedAt) => startedAt > oldestThatHoldsDeploy);
        return isAnswering ? "thinking" : phase;
    };
    const server = http.createServer((req, res) => {
        requestsInProgress.set(res, Date.now());
        res.once("close", () => requestsInProgress.delete(res));
        void handleHttp(req, res).catch((err) => {
            process.stderr.write(`[t3-office] HTTP handler error: ${err instanceof Error ? err.message : String(err)}\n`);
            if (!res.headersSent) {
                res.writeHead(500, { "Content-Type": "text/plain" });
            }
            if (!res.writableEnded) {
                res.end("Internal Server Error");
            }
        });
    });
    async function resolveVerifiedSessionForRequest(req, url) {
        if (!discordAuthRequired || !sessionSigningSecret || !guildAccessGuard) {
            return null;
        }
        const token = extractSessionTokenFromRequest(req, url);
        const session = verifyDiscordSessionToken(token, sessionSigningSecret);
        if (!session)
            return null;
        const stillAllowed = await guildAccessGuard.isUserAllowed(session.userId);
        return stillAllowed ? session : null;
    }
    async function requireHttpDiscordSession(req, res, url) {
        if (!discordAuthRequired) {
            return { ok: true, session: null };
        }
        const session = await resolveVerifiedSessionForRequest(req, url);
        if (!session) {
            res.writeHead(401, {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
            });
            res.end(JSON.stringify({ error: "Discord authentication required" }));
            return { ok: false };
        }
        return { ok: true, session };
    }
    async function handleHttp(req, res) {
        const url = safeParseRequestUrl(req);
        if (!url) {
            res.writeHead(400, { "Content-Type": "text/plain" });
            res.end("Bad Request");
            return;
        }
        const sendJson = (status, body, extraHeaders) => {
            res.writeHead(status, {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
                ...extraHeaders,
            });
            res.end(JSON.stringify(body));
        };
        const resolveBrowserRedirectUri = () => {
            const configured = (options.publicOrigin ?? process.env.DISCORD_REDIRECT_URI ?? "").trim();
            if (configured.length > 0)
                return configured.replace(/\/+$/, "");
            const host = typeof req.headers.host === "string" ? req.headers.host.trim() : "";
            if (!host)
                return null;
            const proto = isSecureRequest(req, publicOrigin) ? "https" : "http";
            return `${proto}://${host}`;
        };
        if (url.pathname === "/" &&
            req.method === "GET" &&
            discordAuthRequired &&
            discord &&
            guildAccessGuard &&
            url.searchParams.has("code") &&
            url.searchParams.has("state")) {
            const state = url.searchParams.get("state");
            const code = url.searchParams.get("code")?.trim() ?? "";
            const redirectUri = resolveBrowserRedirectUri();
            if (!redirectUri || !code || !verifyOAuthState(state, sessionSigningSecret)) {
                res.writeHead(302, { Location: "/?auth_error=invalid_state", "Cache-Control": "no-store" });
                res.end();
                return;
            }
            try {
                const { access_token } = await exchangeDiscordCode({ ...discord, code, redirectUri });
                const verified = await guildAccessGuard.verifyUserFromAccessToken(access_token);
                if (!verified.ok) {
                    res.writeHead(302, {
                        Location: `/?auth_error=${encodeURIComponent(verified.code)}`,
                        "Cache-Control": "no-store",
                    });
                    res.end();
                    return;
                }
                const sessionToken = signDiscordSession({
                    userId: verified.userId,
                    displayName: verified.displayName,
                    voiceSource: "browser",
                }, sessionSigningSecret);
                res.writeHead(302, {
                    Location: "/",
                    "Set-Cookie": buildSessionCookieHeader(sessionToken, isSecureRequest(req, publicOrigin)),
                    "Cache-Control": "no-store",
                });
                res.end();
            }
            catch {
                res.writeHead(302, { Location: "/?auth_error=discord_error", "Cache-Control": "no-store" });
                res.end();
            }
            return;
        }
        if (url.pathname === "/api/auth/discord/login" && req.method === "GET") {
            if (!discord || !discordAuthRequired) {
                return sendJson(503, { error: "Discord authentication is not configured" });
            }
            const redirectUri = resolveBrowserRedirectUri();
            if (!redirectUri) {
                return sendJson(500, { error: "Missing redirect URI" });
            }
            const state = createOAuthState(sessionSigningSecret);
            const authUrl = new URL("https://discord.com/oauth2/authorize");
            authUrl.searchParams.set("client_id", discord.clientId);
            authUrl.searchParams.set("redirect_uri", redirectUri);
            authUrl.searchParams.set("response_type", "code");
            authUrl.searchParams.set("scope", "identify guilds");
            authUrl.searchParams.set("state", state);
            res.writeHead(302, { Location: authUrl.toString(), "Cache-Control": "no-store" });
            res.end();
            return;
        }
        if (url.pathname === "/api/auth/me" && req.method === "GET") {
            if (!discordAuthRequired) {
                return sendJson(200, { authenticated: true, authRequired: false, user: null });
            }
            const session = await resolveVerifiedSessionForRequest(req, url);
            return sendJson(200, {
                authenticated: Boolean(session),
                authRequired: true,
                user: session
                    ? {
                        userId: session.userId,
                        displayName: session.displayName,
                        voiceSource: session.voiceSource,
                    }
                    : null,
                loginUrl: "/api/auth/discord/login",
            });
        }
        if (url.pathname === "/api/auth/logout" && req.method === "POST") {
            return sendJson(200, { ok: true }, { "Set-Cookie": buildClearSessionCookieHeader(isSecureRequest(req, publicOrigin)) });
        }
        if (url.pathname === "/api/connector.mjs" && req.method === "GET") {
            const auth = await requireHttpDiscordSession(req, res, url);
            if (!auth.ok)
                return;
            res.writeHead(200, {
                "Content-Type": "text/javascript; charset=utf-8",
                "Cache-Control": "no-store",
            });
            res.end(STANDALONE_CONNECTOR_SCRIPT);
            return;
        }
        if (url.pathname === "/api/discord/config" || url.pathname === "/api/discord/token") {
            const config = url.pathname === "/api/discord/config";
            const method = config ? "GET" : "POST";
            if (req.method !== method) {
                res.setHeader("Allow", method);
                return sendJson(405, { error: "Method not allowed" });
            }
            if (config) {
                return sendJson(200, discordAuthRequired
                    ? { enabled: Boolean(discord), clientId: discord?.clientId ?? null, authRequired: true }
                    : { enabled: Boolean(discord), clientId: discord?.clientId ?? null });
            }
            if (!discord)
                return sendJson(503, { error: "Discord is not configured" });
            const code = await readDiscordCode(req);
            if (!code)
                return sendJson(400, { error: "Missing or invalid authorization code" });
            try {
                const exchanged = await exchangeDiscordCode({ ...discord, code });
                if (!guildAccessGuard) {
                    return sendJson(200, exchanged);
                }
                const verified = await guildAccessGuard.verifyUserFromAccessToken(exchanged.access_token);
                if (!verified.ok) {
                    return sendJson(verified.status, { error: verified.message, code: verified.code });
                }
                const sessionToken = signDiscordSession({
                    userId: verified.userId,
                    displayName: verified.displayName,
                    voiceSource: "discord",
                }, sessionSigningSecret);
                return sendJson(200, {
                    access_token: exchanged.access_token,
                    sessionToken,
                    user: {
                        userId: verified.userId,
                        displayName: verified.displayName,
                        voiceSource: "discord",
                    },
                }, {
                    "Set-Cookie": buildSessionCookieHeader(sessionToken, isSecureRequest(req, publicOrigin)),
                });
            }
            catch {
                return sendJson(502, { error: "Discord token exchange failed" });
            }
        }
        if (url.pathname === "/api/t3-oauth/callback" && req.method === "GET") {
            const renderOAuthPage = (ok, title, detail) => {
                const safeTitle = title.replace(/[<>&"]/g, "");
                const safeDetail = detail.replace(/[<>&"]/g, "");
                res.writeHead(ok ? 200 : 400, {
                    "Content-Type": "text/html; charset=utf-8",
                    "Cache-Control": "no-store",
                });
                res.end(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0b0d12; color:#f3f4f6; font-family:system-ui,-apple-system,sans-serif; }
  .card { max-width:420px; padding:28px 32px; border-radius:18px; background:rgba(20,23,32,0.92); border:1px solid rgba(255,255,255,0.1); text-align:center; }
  h1 { margin:0 0 10px; font-size:20px; font-weight:600; }
  p { margin:0; font-size:16px; color:#9ca3af; line-height:1.45; }
</style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>${safeDetail}</p>
  </div>
  <script>
    try { if (window.opener) { window.opener.postMessage({ type: "t3_oauth_result", ok: ${ok ? "true" : "false"} }, "*"); } } catch {}
    ${ok ? "setTimeout(function () { window.close(); }, 650);" : ""}
  </script>
</body>
</html>`);
            };
            const errParam = url.searchParams.get("error");
            if (errParam) {
                renderOAuthPage(false, "Authorization cancelled", errParam);
                return;
            }
            const state = url.searchParams.get("state") ?? "";
            const code = url.searchParams.get("code") ?? "";
            const entry = pendingMcpOAuth.get(state);
            pendingMcpOAuth.delete(state);
            if (!entry || !code || Date.now() - entry.createdAt > 10 * 60_000) {
                renderOAuthPage(false, "Link expired", "Start connecting again from T3 Office.");
                return;
            }
            try {
                const creds = await exchangeMcpOAuthCode({ flow: entry.flow, code });
                const label = entry.customName && entry.customName.trim().length > 0
                    ? entry.customName.trim()
                    : (creds.suggestedName ?? `${entry.ownerName}'s T3`);
                const hostId = hosts.registerDirectHost({
                    name: label,
                    baseUrl: creds.baseUrl,
                    token: creds.accessToken,
                    mcpToken: creds.mcpToken,
                    ownerName: entry.ownerName,
                    ownerUserId: entry.ownerUserId,
                });
                await hosts.refreshHost(hostId);
                renderOAuthPage(true, "T3 Code connected", `${label} is now live in T3 Office. You can close this tab.`);
            }
            catch (err) {
                renderOAuthPage(false, "Connection failed", err instanceof Error ? err.message : "Failed to complete T3 OAuth");
            }
            return;
        }
        if (url.pathname === "/mcp") {
            await handleOfficeMcpHttp(req, res, {
                roomName,
                getLayout: () => office.getLayout(),
                getAvatars: () => office.getAvatars(),
                getFurniture: () => hosts.getFurniture(),
                getHosts: () => hosts.getHostSummaries(),
                getThreads: () => getSharedThreads(),
                getAllThreads: () => enrichThreadSummaries(hosts.getAllThreads()),
                getAdapter: (hostId) => hosts.getAdapter(hostId),
                refreshHost: (hostId) => hosts.refreshHost(hostId),
                briefings,
                robotCalls,
                meetings,
                launchPermissions,
                getVoiceParticipants: () => (vakhterBot?.getVoiceParticipants() ?? []).map(({ userId, displayName }) => ({
                    id: `u:discord:${userId}`,
                    name: displayName,
                })),
                openPrivateRoom: (hostId, threadId) => hosts.pinPrivateThread(hostId, threadId),
                closeRoom: (hostId, threadId) => closeRoom(hostId, threadId),
                getVakhterStatus: () => vakhterSession.getStatus(),
                getVakhterHostId: () => vakhterSession.getStatus().hostId,
                getVakhterThreads: () => vakhterSession.getVakhterThreads(),
                getHighScores: () => highScoreById,
                isHostOwner: (hostId, userId, name) => hosts.isHostOwner(hostId, userId, name),
                isHostPresent: (hostId) => isHostOwnerPresent(hostId),
                getActiveVakhterSpeaker: (hostId) => {
                    const sp = vakhterSession.getActiveSpeaker(hostId);
                    if (!sp)
                        return null;
                    return {
                        userId: sp.userId.startsWith("u:discord:") ? sp.userId : `u:discord:${sp.userId}`,
                        displayName: sp.displayName,
                    };
                },
                resolveOwnerByToken: (token) => {
                    for (const summary of hosts.getHostSummaries()) {
                        const cfg = hosts.getDirectHostConfig(summary.id);
                        if (cfg && (cfg.token === token || deriveHostMcpOwnerToken(cfg.token) === token)) {
                            return { userId: cfg.ownerUserId ?? "", displayName: summary.ownerName, hostId: summary.id };
                        }
                        if (options.tunnelSecret &&
                            deriveHostMcpOwnerToken(`${options.tunnelSecret}:${summary.id}`) === token) {
                            return { userId: "", displayName: summary.ownerName, hostId: summary.id };
                        }
                    }
                    return null;
                },
                placeFurniture: ({ kind, x, y, rotation, actorName }) => {
                    const placed = hosts.placeFurniture(kind, x, y, rotation, office.getLayout());
                    broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
                    activityTracker.recordActivity({
                        kind: "furniture_place",
                        actorName,
                        summary: `${actorName} placed ${kind}`,
                        furnitureId: placed.id,
                    });
                    return placed;
                },
                moveFurniture: ({ id, x, y, rotation, actorName }) => {
                    const moved = hosts.moveFurniture(id, x, y, rotation, office.getLayout());
                    if (!moved)
                        return null;
                    unseatAvatarsFromFurniture(id);
                    broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
                    activityTracker.recordActivity({
                        kind: "furniture_move",
                        actorName,
                        summary: `${actorName} moved ${moved.kind}`,
                        furnitureId: moved.id,
                    });
                    return moved;
                },
                removeFurniture: ({ id, actorName }) => {
                    const existing = hosts.getFurnitureById(id);
                    if (!existing)
                        return null;
                    if (!hosts.removeFurniture(id))
                        return null;
                    boards.forget(id);
                    unseatAvatarsFromFurniture(id);
                    activityTracker.removeFurniture(id);
                    broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
                    activityTracker.recordActivity({
                        kind: "furniture_remove",
                        actorName,
                        summary: `${actorName} removed ${existing.kind}`,
                        furnitureId: existing.id,
                    });
                    return existing;
                },
                interactFurniture: ({ furnitureId, lit, track, targetAvatarId, actorName }) => performFurnitureInteraction({
                    furnitureId,
                    actorId: "mcp",
                    actorName,
                    lit,
                    track,
                    targetAvatarId,
                }),
                tracker: activityTracker,
                getRecentLaunches: () => launchLog.recent(),
                getRecentFaults: () => faultLog.recent(),
                agentSpeech,
                boards,
                bearerToken: effectiveMcpToken,
                requireAuth: discordAuthRequired,
            });
            return;
        }
        if (url.pathname === "/api/abandoned-launch" && req.method === "POST") {
            await handleAbandonedLaunch(req, res, launchLog);
            return;
        }
        if (url.pathname === "/api/page-fault" && req.method === "POST") {
            await handlePageFault(req, res, faultLog);
            return;
        }
        if (url.pathname === "/api/health") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(discordAuthRequired
                ? { ok: true }
                : {
                    ok: true,
                    roomName,
                    hosts: hosts.getHostSummaries().length,
                    threads: hosts.getAllThreads().length,
                    avatars: office.getAvatars().length,
                }));
            return;
        }
        const deviceStreamMatch = /^\/api\/hosts\/([^/]+)\/device-stream$/.exec(url.pathname);
        if (deviceStreamMatch && req.method === "GET") {
            const auth = await requireHttpDiscordSession(req, res, url);
            if (!auth.ok)
                return;
            const hostId = safeDecodeURIComponent(deviceStreamMatch[1]);
            if (!hostId) {
                res.writeHead(400, { "Content-Type": "text/plain" });
                res.end("Bad Request");
                return;
            }
            const adapter = hosts.getAdapter(hostId);
            if (!adapter) {
                res.writeHead(404, { "Content-Type": "text/plain" });
                res.end("Host not found");
                return;
            }
            const deviceId = url.searchParams.get("deviceId")?.trim() ?? "";
            const platformParsed = DevicePlatformSchema.safeParse(url.searchParams.get("platform"));
            const hostDeviceId = url.searchParams.get("hostDeviceId")?.trim() || undefined;
            if (!deviceId || !platformParsed.success) {
                res.writeHead(400, { "Content-Type": "text/plain" });
                res.end("Missing deviceId or platform");
                return;
            }
            const abortController = new AbortController();
            const onClose = () => abortController.abort();
            req.on("close", onClose);
            try {
                const upstream = await adapter.openDeviceMjpegStream({
                    deviceId,
                    platform: platformParsed.data,
                    hostId: hostDeviceId,
                    signal: abortController.signal,
                });
                const contentType = upstream.headers.get("content-type") ?? "multipart/x-mixed-replace; boundary=frame";
                res.writeHead(200, {
                    "Content-Type": contentType,
                    "Cache-Control": "no-store, no-cache, must-revalidate",
                    Connection: "keep-alive",
                    "X-Accel-Buffering": "no",
                });
                if (!upstream.body) {
                    res.end();
                    return;
                }
                const reader = upstream.body.getReader();
                while (!abortController.signal.aborted) {
                    const { done, value } = await reader.read();
                    if (done)
                        break;
                    if (value && value.byteLength > 0 && !res.writableEnded) {
                        res.write(Buffer.from(value));
                    }
                }
                if (!res.writableEnded) {
                    res.end();
                }
            }
            catch (err) {
                if (!res.headersSent) {
                    const status = err instanceof DeviceHubError ? err.status : 502;
                    res.writeHead(status, { "Content-Type": "text/plain" });
                    res.end(err instanceof Error ? err.message : "Device stream error");
                }
                else if (!res.writableEnded) {
                    res.end();
                }
            }
            finally {
                req.off("close", onClose);
            }
            return;
        }
        const deviceScreenshotMatch = /^\/api\/hosts\/([^/]+)\/device-screenshot$/.exec(url.pathname);
        if (deviceScreenshotMatch && req.method === "GET") {
            const auth = await requireHttpDiscordSession(req, res, url);
            if (!auth.ok)
                return;
            const hostId = safeDecodeURIComponent(deviceScreenshotMatch[1]);
            if (!hostId) {
                res.writeHead(400, { "Content-Type": "text/plain" });
                res.end("Bad Request");
                return;
            }
            const adapter = hosts.getAdapter(hostId);
            if (!adapter) {
                res.writeHead(404, { "Content-Type": "text/plain" });
                res.end("Host not found");
                return;
            }
            const deviceId = url.searchParams.get("deviceId")?.trim() ?? "";
            const platformParsed = DevicePlatformSchema.safeParse(url.searchParams.get("platform"));
            const hostDeviceId = url.searchParams.get("hostDeviceId")?.trim() || undefined;
            if (!deviceId || !platformParsed.success) {
                res.writeHead(400, { "Content-Type": "text/plain" });
                res.end("Missing deviceId or platform");
                return;
            }
            try {
                const snap = await adapter.captureDeviceScreenshot({
                    deviceId,
                    platform: platformParsed.data,
                    hostId: hostDeviceId,
                });
                res.writeHead(200, {
                    "Content-Type": snap.contentType,
                    "Cache-Control": "no-store",
                    "Content-Length": String(snap.bytes.byteLength),
                });
                res.end(Buffer.from(snap.bytes));
            }
            catch (err) {
                const status = err instanceof DeviceHubError ? err.status : 502;
                res.writeHead(status, { "Content-Type": "text/plain" });
                res.end(err instanceof Error ? err.message : "Device screenshot error");
            }
            return;
        }
        const deviceActionMatch = /^\/api\/hosts\/([^/]+)\/device-action$/.exec(url.pathname);
        if (deviceActionMatch && req.method === "POST") {
            const auth = await requireHttpDiscordSession(req, res, url);
            if (!auth.ok)
                return;
            const hostId = safeDecodeURIComponent(deviceActionMatch[1]);
            if (!hostId) {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: false, detail: "Bad Request" }));
                return;
            }
            if (auth.session) {
                const verifiedAvatarId = `u:discord:${auth.session.userId}`;
                const ownsHost = hosts.isHostOwner(hostId, verifiedAvatarId, auth.session.displayName);
                if (!ownsHost) {
                    res.writeHead(403, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({ ok: false, detail: "Only the host owner can control this device" }));
                    return;
                }
            }
            const adapter = hosts.getAdapter(hostId);
            if (!adapter) {
                res.writeHead(404, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: false, detail: "Host not found" }));
                return;
            }
            let rawBody = "";
            try {
                rawBody = await new Promise((resolve, reject) => {
                    const chunks = [];
                    let total = 0;
                    req.on("data", (chunk) => {
                        total += chunk.length;
                        if (total > 64 * 1024) {
                            reject(new Error("Payload too large"));
                            return;
                        }
                        chunks.push(chunk);
                    });
                    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
                    req.on("error", reject);
                });
                const parsedBody = JSON.parse(rawBody);
                const deviceId = typeof parsedBody.deviceId === "string" ? parsedBody.deviceId.trim() : "";
                const platformParsed = DevicePlatformSchema.safeParse(parsedBody.platform);
                const actionParsed = DeviceControlActionSchema.safeParse(parsedBody.action);
                const hostDeviceId = typeof parsedBody.hostDeviceId === "string" && parsedBody.hostDeviceId.trim().length > 0
                    ? parsedBody.hostDeviceId.trim()
                    : undefined;
                if (!deviceId || !platformParsed.success || !actionParsed.success) {
                    res.writeHead(400, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({ ok: false, detail: "Invalid device action request" }));
                    return;
                }
                const result = await adapter.sendDeviceAction({
                    deviceId,
                    platform: platformParsed.data,
                    hostId: hostDeviceId,
                    action: actionParsed.data,
                });
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify(result));
            }
            catch (err) {
                const status = err instanceof DeviceHubError ? err.status : 502;
                res.writeHead(status, { "Content-Type": "application/json" });
                res.end(JSON.stringify({
                    ok: false,
                    detail: err instanceof Error ? err.message : "Device action error",
                }));
            }
            return;
        }
        const assetMatch = /^\/api\/hosts\/([^/]+)\/asset$/.exec(url.pathname);
        if (assetMatch && (req.method === "GET" || req.method === "HEAD")) {
            const auth = await requireHttpDiscordSession(req, res, url);
            if (!auth.ok)
                return;
            const hostId = safeDecodeURIComponent(assetMatch[1]);
            if (!hostId) {
                res.writeHead(400, { "Content-Type": "text/plain" });
                res.end("Bad Request");
                return;
            }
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
            if (directPath && !isSafeDirectAssetPath(directPath)) {
                res.writeHead(400, { "Content-Type": "text/plain" });
                res.end("Invalid asset path");
                return;
            }
            try {
                let targetPath = directPath;
                if (!targetPath && mediaPath && threadId) {
                    targetPath = await adapter.resolveAssetUrl({
                        kind: "media-file",
                        threadId,
                        path: mediaPath,
                    });
                }
                else if (!targetPath && attachmentId) {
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
                const outHeaders = {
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
            }
            catch (err) {
                res.writeHead(502, { "Content-Type": "text/plain" });
                res.end(err instanceof Error ? err.message : "Asset proxy error");
            }
            return;
        }
        const officeAttMatch = /^\/api\/office-attachments\/([^/]+)$/.exec(url.pathname);
        if (officeAttMatch && (req.method === "GET" || req.method === "HEAD")) {
            const auth = await requireHttpDiscordSession(req, res, url);
            if (!auth.ok)
                return;
            const attId = safeDecodeURIComponent(officeAttMatch[1]);
            const stored = attId ? loadOfficeAttachment(attId) : null;
            if (!stored) {
                res.writeHead(404, { "Content-Type": "text/plain" });
                res.end("Attachment not found");
                return;
            }
            res.writeHead(200, {
                "Content-Type": stored.mimeType,
                "Cache-Control": "private, max-age=86400",
                "Content-Length": String(stored.bytes.byteLength),
            });
            res.end(req.method === "HEAD" ? undefined : Buffer.from(stored.bytes));
            return;
        }
        if (url.pathname === "/api/vakhter/status" && req.method === "GET") {
            const auth = await requireHttpDiscordSession(req, res, url);
            if (!auth.ok)
                return;
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(vakhterSession.getStatus()));
            return;
        }
        if (url.pathname === "/api/read-aloud" && req.method === "POST") {
            const auth = await requireHttpDiscordSession(req, res, url);
            if (!auth.ok)
                return;
            await handleReadAloud(req, res);
            return;
        }
        if (fs.existsSync(staticDir)) {
            const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
            const candidate = path.resolve(staticDir, rel);
            let filePath = path.join(staticDir, "index.html");
            let stat = null;
            if (candidate.startsWith(staticDir)) {
                try {
                    const st = fs.statSync(candidate);
                    if (st.isFile()) {
                        filePath = candidate;
                        stat = st;
                    }
                }
                catch { }
            }
            if (!stat && !rel.startsWith("assets/")) {
                try {
                    const st = fs.statSync(filePath);
                    if (st.isFile())
                        stat = st;
                }
                catch { }
            }
            if (stat) {
                const ext = path.extname(filePath);
                const relPath = path.relative(staticDir, filePath).replace(/\\/g, "/");
                const isImmutableAsset = (relPath.startsWith("assets/") &&
                    (ext === ".js" || ext === ".css" || ext === ".bin" || ext === ".woff2" || ext === ".webp" || ext === ".png")) ||
                    (/^(models|textures|sounds)\//.test(relPath) && url.searchParams.has("v"));
                const cacheControl = isImmutableAsset
                    ? "public, max-age=31536000, immutable"
                    : ext === ".html" || relPath === "build-manifest.json"
                        ? "no-store"
                        : "public, max-age=300";
                const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
                if (req.headers["if-none-match"] === etag) {
                    res.writeHead(304, {
                        ETag: etag,
                        "Cache-Control": cacheControl,
                        Vary: "Accept-Encoding",
                    });
                    res.end();
                    return;
                }
                const headers = {
                    "Content-Type": MIME_BY_EXT[ext] ?? "application/octet-stream",
                    "Cache-Control": cacheControl,
                    ETag: etag,
                    Vary: "Accept-Encoding",
                };
                if (ext === ".html") {
                    headers["Content-Security-Policy"] =
                        "frame-ancestors 'self' https://discord.com https://*.discordsays.com";
                    headers["Server-Timing"] = `sent;dur=${Date.now()}`;
                }
                const cached = getCachedStaticAsset(filePath, stat);
                if (cached) {
                    const { encoding, body } = selectEncodedPayload(cached, ext, req.headers["accept-encoding"]);
                    if (encoding) {
                        headers["Content-Encoding"] = encoding;
                    }
                    headers["Content-Length"] = String(body.byteLength);
                    res.writeHead(200, headers);
                    res.end(req.method === "HEAD" ? undefined : body);
                    return;
                }
                headers["Content-Length"] = String(stat.size);
                res.writeHead(200, headers);
                if (req.method === "HEAD") {
                    res.end();
                }
                else {
                    fs.createReadStream(filePath).pipe(res);
                }
                return;
            }
        }
        res.writeHead(404, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
        res.end("Not found");
    }
    const roomWss = new WebSocketServer({ noServer: true });
    const tunnelWss = new WebSocketServer({ noServer: true });
    const socketsByAvatarId = new Map();
    const disconnectTimers = new Map();
    const disconnectGraceMs = options.disconnectCleanupGraceMs ?? 45_000;
    let actualBoundPort = options.port;
    const publicOrigin = (options.publicOrigin ?? process.env.DISCORD_REDIRECT_URI)?.trim() || null;
    const pendingMcpOAuth = new Map();
    const socketOriginById = new Map();
    const discordDictationCleanupBySocket = new Map();
    const stopDiscordDictation = (socketId) => {
        const stop = discordDictationCleanupBySocket.get(socketId);
        if (!stop)
            return;
        discordDictationCleanupBySocket.delete(socketId);
        stop();
    };
    const extractDiscordUserId = (avatarId) => {
        if (avatarId.startsWith("u:discord:")) {
            const id = avatarId.slice("u:discord:".length).trim();
            return id.length > 0 ? id : null;
        }
        if (avatarId.startsWith("discord:")) {
            const id = avatarId.slice("discord:".length).trim();
            return id.length > 0 ? id : null;
        }
        return null;
    };
    const evacuateClosingRoom = (closingRoom, triggerAvatarId) => {
        const hallway = office.getLayout().hallwayRect;
        const doorOnBottom = closingRoom.doorRect.y > closingRoom.rect.y + closingRoom.rect.h / 2;
        const entranceX = Math.round(closingRoom.doorRect.x + closingRoom.doorRect.w / 2);
        const entranceY = Math.round(doorOnBottom ? hallway.y + 42 : hallway.y + hallway.h - 42);
        const entranceFacing = doorOnBottom ? "down" : "up";
        const pad = 24;
        for (const avatar of office.getAvatars()) {
            const inside = avatar.x >= closingRoom.rect.x - pad &&
                avatar.x <= closingRoom.rect.x + closingRoom.rect.w + pad &&
                avatar.y >= closingRoom.rect.y - pad &&
                avatar.y <= closingRoom.rect.y + closingRoom.rect.h + pad;
            if (!avatar.elsewhere && (inside || (triggerAvatarId && avatar.id === triggerAvatarId))) {
                const moved = office.moveAvatar(avatar.id, entranceX, entranceY, entranceFacing);
                if (moved) {
                    broadcast({ type: "avatar_updated", avatar: moved });
                }
            }
        }
    };
    const closeRoom = (hostId, threadId, triggerAvatarId) => {
        const closingRoom = office
            .getLayout()
            .rooms.find((r) => r.hostId === hostId && r.threadId === threadId);
        if (closingRoom && hosts.archiveAndClearRoomFurniture(`${hostId}:${threadId}`, closingRoom.rect)) {
            broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
        }
        hosts.unpinThread(hostId, threadId);
        if (closingRoom) {
            evacuateClosingRoom(closingRoom, triggerAvatarId);
        }
    };
    const closeRoomsForDisconnectedUser = (leavingAvatarId, leavingName) => {
        const ownedHosts = hosts.getOwnedHostIds(leavingAvatarId, leavingName);
        if (ownedHosts.length === 0)
            return;
        const layoutBefore = office.getLayout();
        const closingRooms = layoutBefore.rooms.filter((r) => ownedHosts.includes(r.hostId));
        for (const hostId of ownedHosts) {
            absentHostIds.add(hostId);
        }
        for (const room of closingRooms) {
            evacuateClosingRoom(room);
        }
        hosts.notifyPresenceChanged();
        syncAll();
    };
    const liveSession = liveSessionFilePath ? takeLiveSession(liveSessionFilePath) : null;
    if (liveSession) {
        const placeAvatars = () => {
            for (const { externalUserId, avatar } of liveSession.avatars) {
                office.restoreAvatar(externalUserId, avatar);
            }
        };
        for (const hostId of liveSession.absentHostIds) {
            absentHostIds.add(hostId);
        }
        placeAvatars();
        hosts.restoreHosts(liveSession.hosts);
        placeAvatars();
        for (const { avatar } of liveSession.avatars) {
            disconnectTimers.set(avatar.id, setTimeout(() => {
                disconnectTimers.delete(avatar.id);
                office.removeAvatar(avatar.id);
                broadcast({ type: "avatar_left", avatarId: avatar.id });
                closeRoomsForDisconnectedUser(avatar.id, avatar.name);
            }, disconnectGraceMs));
        }
        for (const { furnitureId, ...snapshot } of liveSession.minigameSnapshots) {
            const item = hosts.getFurnitureById(furnitureId);
            if (!item)
                continue;
            savedMinigameSnapshots.set(furnitureId, snapshot);
            activityTracker.recordMinigameEvent(item, snapshot.actorId, snapshot.actorName, snapshot.payload, snapshot.updatedAt);
        }
        for (const { deliveryId, ...delivery } of liveSession.deliveredGameMessages) {
            deliveredGameMessages.set(deliveryId, delivery);
        }
    }
    onVoicePresenceRef = (event) => {
        if (event.type === "left" && event.userId) {
            closeRoomsForDisconnectedUser(`u:discord:${event.userId}`, event.displayName ?? "");
            return;
        }
        if (event.type === "joined" && event.userId) {
            const owned = hosts.getOwnedHostIds(`u:discord:${event.userId}`, event.displayName ?? "");
            for (const hostId of owned) {
                absentHostIds.delete(hostId);
            }
            hosts.notifyPresenceChanged();
            syncAll();
            return;
        }
        if (event.type === "sync") {
            if (event.participants.length > 0) {
                for (const p of event.participants) {
                    for (const hostId of hosts.getOwnedHostIds(`u:discord:${p.userId}`, p.displayName)) {
                        absentHostIds.delete(hostId);
                    }
                }
                for (const summary of hosts.getHostSummaries()) {
                    if (!isHostOwnerPresent(summary.id)) {
                        const layoutBefore = office.getLayout();
                        const closingRooms = layoutBefore.rooms.filter((r) => r.hostId === summary.id);
                        for (const room of closingRooms) {
                            hosts.archiveAndClearRoomFurniture(`${room.hostId}:${room.threadId}`, room.rect);
                            evacuateClosingRoom(room);
                        }
                        hosts.unpinThreadsForHost(summary.id);
                    }
                }
            }
            hosts.notifyPresenceChanged();
            syncAll();
        }
    };
    const verifiedSessionByWs = new WeakMap();
    server.on("upgrade", (req, socket, head) => {
        const url = safeParseRequestUrl(req);
        if (!url) {
            socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
            socket.destroy();
            return;
        }
        if (url.pathname === "/ws/room") {
            if (discordAuthRequired) {
                void resolveVerifiedSessionForRequest(req, url)
                    .then((session) => {
                    if (!session) {
                        socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
                        socket.destroy();
                        return;
                    }
                    roomWss.handleUpgrade(req, socket, head, (ws) => {
                        verifiedSessionByWs.set(ws, session);
                        roomWss.emit("connection", ws, req);
                    });
                })
                    .catch(() => {
                    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
                    socket.destroy();
                });
                return;
            }
            roomWss.handleUpgrade(req, socket, head, (ws) => {
                roomWss.emit("connection", ws, req);
            });
            return;
        }
        if (url.pathname === "/ws/tunnel") {
            if (discordAuthRequired && !options.tunnelSecret) {
                socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
                socket.destroy();
                return;
            }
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
    const socketAlive = new Map();
    const heartbeatTimer = setInterval(() => {
        for (const [sid, sock] of clients) {
            if (socketAlive.get(sid) === false || sock.readyState !== sock.OPEN) {
                socketAlive.delete(sid);
                sock.terminate();
                continue;
            }
            socketAlive.set(sid, false);
            try {
                sock.ping();
            }
            catch {
                socketAlive.delete(sid);
                sock.terminate();
            }
        }
    }, 15_000);
    heartbeatTimer.unref?.();
    roomWss.on("connection", (ws, req) => {
        const socketId = `sock-${crypto.randomBytes(4).toString("hex")}`;
        clients.set(socketId, ws);
        socketAlive.set(socketId, true);
        const fwdProto = typeof req?.headers["x-forwarded-proto"] === "string"
            ? req.headers["x-forwarded-proto"].split(",")[0].trim()
            : null;
        const hostHeader = typeof req?.headers.host === "string" ? req.headers.host : null;
        if (hostHeader) {
            const proto = fwdProto ?? (hostHeader.includes("ts.net") ? "https" : "http");
            socketOriginById.set(socketId, `${proto}://${hostHeader}`);
        }
        let boundAvatarId = null;
        ws.on("pong", () => {
            socketAlive.set(socketId, true);
        });
        const receive = (text) => {
            let parsedJson;
            try {
                parsedJson = JSON.parse(text);
            }
            catch {
                sendTo(ws, { type: "error", message: "Invalid JSON payload" });
                return;
            }
            const parsed = ClientMessageSchema.safeParse(parsedJson);
            if (!parsed.success) {
                sendTo(ws, { type: "error", message: `Invalid message: ${parsed.error.message}` });
                return;
            }
            void handleClientMessage(socketId, boundAvatarId ?? socketId, ws, parsed.data, (nextAvatarId) => {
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
                avatarIdBySocket.set(socketId, nextAvatarId);
                let set = socketsByAvatarId.get(nextAvatarId);
                if (!set) {
                    set = new Set();
                    socketsByAvatarId.set(nextAvatarId, set);
                }
                set.add(socketId);
            });
        };
        ws.on("message", (raw, isBinary) => {
            if (closed)
                return;
            socketAlive.set(socketId, true);
            if (isBinary) {
                const bytes = new Uint8Array(Buffer.isBuffer(raw) ? raw : Buffer.from(raw));
                voiceRouter.feedPcm16(socketId, bytes);
                return;
            }
            receive(raw.toString());
        });
        ws.on("close", () => {
            stopDiscordDictation(socketId);
            voiceRouter.abortSession(socketId);
            clients.delete(socketId);
            avatarIdBySocket.delete(socketId);
            socketAlive.delete(socketId);
            socketOriginById.delete(socketId);
            boards.leave(socketId);
            openPages.leave(socketId);
            streetWatch.leave(socketId);
            if (boundAvatarId) {
                const leavingId = boundAvatarId;
                const set = socketsByAvatarId.get(leavingId);
                set?.delete(socketId);
                if (!set || set.size === 0) {
                    socketsByAvatarId.delete(leavingId);
                    const leavingAvatar = office.getAvatar(leavingId);
                    const leavingName = leavingAvatar?.name ?? "";
                    if (leavingAvatar?.carriedFurnitureKind) {
                        const { id } = hosts.placeFurniture(leavingAvatar.carriedFurnitureKind, leavingAvatar.x, leavingAvatar.y, 0, office.getLayout());
                        boards.carry(leavingId, id);
                        broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
                    }
                    thingDesk.leave(leavingId);
                    if (!closed)
                        mail.leave(leavingId);
                    if (office.removeAvatar(leavingId)) {
                        broadcast({ type: "avatar_left", avatarId: leavingId });
                        if (leavingName) {
                            activityTracker.recordActivity({
                                kind: "leave",
                                actorName: leavingName,
                                summary: `${leavingName} left the office`,
                            });
                        }
                    }
                    if (disconnectGraceMs > 0) {
                        const existingTimer = disconnectTimers.get(leavingId);
                        if (existingTimer)
                            clearTimeout(existingTimer);
                        const timer = setTimeout(() => {
                            disconnectTimers.delete(leavingId);
                            if (socketsByAvatarId.has(leavingId))
                                return;
                            closeRoomsForDisconnectedUser(leavingId, leavingName);
                        }, disconnectGraceMs);
                        disconnectTimers.set(leavingId, timer);
                    }
                }
            }
        });
        const join = safeParseRequestUrl(req)?.searchParams.get("join");
        if (join)
            receive(join);
    });
    async function handleClientMessage(socketId, avatarId, ws, msg, bindAvatar) {
        if (msg.type === "join") {
            const verifiedSession = verifiedSessionByWs.get(ws) ?? null;
            const effectiveExternalUserId = verifiedSession
                ? `discord:${verifiedSession.userId}`
                : msg.externalUserId;
            const effectiveName = verifiedSession ? verifiedSession.displayName : msg.name;
            const effectiveVoiceSource = verifiedSession ? verifiedSession.voiceSource : msg.voiceSource;
            const targetAvatarId = effectiveExternalUserId ? `u:${effectiveExternalUserId}` : socketId;
            const pendingLeave = disconnectTimers.get(targetAvatarId);
            if (pendingLeave) {
                clearTimeout(pendingLeave);
                disconnectTimers.delete(targetAvatarId);
            }
            const existingSockets = socketsByAvatarId.get(targetAvatarId);
            if (existingSockets) {
                for (const existingSid of Array.from(existingSockets)) {
                    if (existingSid === socketId)
                        continue;
                    const existingWs = clients.get(existingSid);
                    if (!existingWs || existingWs.readyState !== existingWs.OPEN) {
                        existingSockets.delete(existingSid);
                        clients.delete(existingSid);
                        socketAlive.delete(existingSid);
                        streetWatch.leave(existingSid);
                    }
                }
            }
            const isReturning = office.getAvatar(targetAvatarId) !== null;
            const avatar = office.addAvatar({
                id: targetAvatarId,
                name: effectiveName,
                color: msg.color,
                voiceSource: effectiveVoiceSource,
                externalUserId: effectiveExternalUserId,
            });
            bindAvatar(targetAvatarId);
            const canRestorePresence = !vakhterBot?.isConnected() ||
                avatar.voiceSource !== "discord" ||
                (() => {
                    const discordUid = extractDiscordUserId(targetAvatarId);
                    return discordUid ? vakhterBot.isUserInVoiceChannel(discordUid) : false;
                })();
            if (canRestorePresence) {
                const ownedHostIds = hosts.getOwnedHostIds(targetAvatarId, avatar.name);
                for (const hostId of ownedHostIds) {
                    absentHostIds.delete(hostId);
                }
                if (ownedHostIds.length > 0 && !isReturning) {
                    hosts.notifyPresenceChanged();
                    syncAll();
                }
            }
            sendTo(ws, {
                type: "welcome",
                selfId: targetAvatarId,
                roomName,
                publicOrigin,
                serverTimeMs: Date.now(),
                weatherSeed,
                layout: office.getLayout(),
                avatars: office.getAvatars(),
                hosts: hosts.getHostSummaries(),
                threads: getSharedThreads(),
                availableThreads: getAvailableThreadsForSocket(socketId),
                furniture: hosts.getFurniture(),
                things: thingDesk.all,
                runs: arcade.runs,
                champions: arcade.champions,
                cellar: cellar.state,
                benches: benches.list(),
                vakhter: vakhterSession.getStatus(),
                agentSpeech: agentSpeech.getState(),
                janitor: janitor.getState(),
                composerDrafts: [],
                graffiti: graffitiStrokes,
                leaderboard: getLeaderboardSnapshot(),
                frontendBuild: currentFrontendBuild,
                isNewToWardrobe: office.isNewToWardrobe(targetAvatarId),
            });
            sendTo(ws, { type: "robot_calls", calls: robotCalls.list() });
            sendMeetings(socketId, ws);
            sendAsks(socketId, ws);
            sendTo(ws, { type: "rack_shown", holes: mail.rack() });
            sendTo(ws, { type: "your_envelopes", envelopes: mail.envelopesOf(targetAvatarId) });
            if (effectiveExternalUserId && !isReturning)
                mail.arrive(targetAvatarId, avatar.name);
            sendTo(ws, announceCat(cat.getNews()));
            for (const job of cabRank.jobs)
                sendTo(ws, { type: "cab_ordered", job });
            elsewhereDesk.remind(avatar, (message) => sendTo(ws, message));
            streetWatch.join(socketId);
            if (msg.resumeMinigamesFrom !== undefined) {
                for (const { event } of deliveredGameMessages.values()) {
                    if (event && event.timestamp >= msg.resumeMinigamesFrom)
                        sendTo(ws, event);
                }
            }
            broadcast({ type: "avatar_updated", avatar });
            if (isReturning)
                return;
            activityTracker.recordActivity({
                kind: "join",
                actorName: avatar.name,
                summary: `${avatar.name} joined the office`,
                zoneId: avatar.activeZoneId,
            });
            return;
        }
        if (thingDesk.needsFreeHands(msg) && thingDesk.things.heldBy(avatarId))
            return;
        if (thingDesk.isAbout(msg)) {
            thingDesk.handle(msg, avatarId, (message) => sendTo(ws, message));
            return;
        }
        if (msg.type === "start_run" || msg.type === "play_run") {
            arcade.handle(msg, avatarId);
            return;
        }
        if (msg.type === "pull_lever" || msg.type === "stay_in_cellar") {
            cellar.handle(msg, avatarId);
            return;
        }
        if (boards.isAbout(msg)) {
            boards.handle(msg, { socketId, avatarId });
            return;
        }
        if (elsewhereDesk.isAbout(msg)) {
            elsewhereDesk.handle(msg, avatarId, (message) => sendTo(ws, message));
            return;
        }
        if (openPages.isAbout(msg)) {
            openPages.handle(msg, socketId);
            return;
        }
        if (msg.type === "work_bench") {
            const bench = benches.work(msg, avatarId);
            if (bench)
                broadcast({ type: "bench_updated", bench });
            return;
        }
        if (msg.type === "launch_timings") {
            launchLog.record(msg.timings);
            return;
        }
        if (msg.type === "move") {
            if (!office.canMove(avatarId))
                return;
            const avatar = office.moveAvatar(avatarId, msg.x, msg.y, msg.facing, msg.elev ?? 0, msg.floor, msg.perch);
            if (avatar) {
                broadcast({ type: "avatar_updated", avatar });
            }
            return;
        }
        if (msg.type === "change_look") {
            const avatar = office.changeLook(avatarId, msg.look);
            if (avatar)
                broadcast({ type: "avatar_updated", avatar });
            return;
        }
        if (msg.type === "open_letter") {
            if (mail.open(avatarId, msg.id))
                showReading(avatarId, true);
            return;
        }
        if (msg.type === "throw_letter_away") {
            mail.throwAway(avatarId, msg.id);
            showReading(avatarId, false);
            return;
        }
        if (msg.type === "answer_ask") {
            try {
                await robotCalls.answer(avatarId, msg.askId, msg.answers);
            }
            catch (err) {
                sendTo(ws, { type: "error", message: err instanceof Error ? err.message : "Failed to answer" });
                sendAsks(socketId, ws);
            }
            return;
        }
        if (msg.type === "convene_meeting" || msg.type === "say_at_meeting" || msg.type === "dismiss_meeting") {
            const person = office.getAvatar(avatarId);
            if (!person)
                return;
            try {
                if (msg.type === "convene_meeting") {
                    meetings.convene({ convener: person, topic: msg.topic, names: msg.zoneIds, tableId: msg.tableId });
                }
                else if (msg.type === "say_at_meeting")
                    meetings.say(person, msg.meetingId, msg.text);
                else
                    await meetings.dismiss(person, msg.meetingId, msg.wantsMinutes);
            }
            catch (err) {
                sendTo(ws, { type: "error", message: err instanceof Error ? err.message : "The meeting failed" });
            }
            return;
        }
        if (msg.type === "send_robot_back") {
            robotCalls.sendBack(avatarId, msg.askId);
            return;
        }
        if (msg.type === "set_do_not_disturb") {
            const avatar = office.setDoNotDisturb(avatarId, msg.active);
            if (avatar)
                broadcast({ type: "avatar_updated", avatar });
            return;
        }
        if (msg.type === "wardrobe_noticed") {
            office.noticeWardrobe(avatarId);
            return;
        }
        if (msg.type === "street_report") {
            if (streetWatch.hear(socketId, msg.report))
                cabRank.hear(msg.report);
            return;
        }
        if (msg.type === "order_cab") {
            const job = cabRank.take(avatarId, msg.order);
            if (job)
                broadcast({ type: "cab_ordered", job });
            streetWatch.wake();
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
        const isHostOwner = (hostId) => ownsHost(hostId, avatarId);
        const canModifyFurnitureAt = (x, y) => canFurnish(avatarId, x, y);
        const canWriteThread = (hostId, threadId) => {
            if (!hosts.isHostEnabled(hostId))
                return false;
            if (isHostOwner(hostId))
                return true;
            const room = resolveRoomForThread(hostId, threadId);
            return room !== null && hosts.isRoomUnlocked(hostId, room.threadId);
        };
        if (msg.type === "composer_draft") {
            return;
        }
        if (msg.type === "pickup_furniture") {
            if (office.isStunned(avatarId))
                return;
            const actor = office.getAvatar(avatarId);
            if (!actor || actor.carriedFurnitureKind || actor.carriedAgentZoneId)
                return;
            const item = hosts.getFurnitureById(msg.furnitureId);
            if (!item)
                return;
            if (!canModifyFurnitureAt(item.x, item.y)) {
                sendTo(ws, {
                    type: "error",
                    message: "This room is locked or offline.",
                });
                return;
            }
            if (Math.hypot(actor.x - item.x, actor.y - item.y) > 120) {
                return;
            }
            const isInUse = office.getAvatars().some((a) => a.sittingOnId === item.id || a.atBoard === item.id);
            if (isInUse) {
                return;
            }
            if (!hosts.removeFurniture(item.id))
                return;
            activityTracker.removeFurniture(item.id);
            boards.carry(item.id, avatarId);
            const updated = office.setCarriedFurniture(avatarId, item.kind);
            broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
            if (updated) {
                broadcast({ type: "avatar_updated", avatar: updated });
            }
            return;
        }
        if (msg.type === "pickup_agent") {
            if (office.isStunned(avatarId))
                return;
            const actor = office.getAvatar(avatarId);
            if (!actor || actor.carriedFurnitureKind || actor.carriedAgentZoneId)
                return;
            const agentSpot = msg.zoneId === JANITOR_ID
                ? janitor.canBePickedUp()
                    ? janitor.getState()
                    : null
                : (office
                    .getLayout()
                    .zones.find((z) => z.id === msg.zoneId && (z.kind === "main_desk" || z.kind === "cubicle"))?.agentSeat ?? null);
            if (!agentSpot)
                return;
            if (Math.hypot(actor.x - agentSpot.x, actor.y - agentSpot.y) > 130) {
                return;
            }
            const alreadyCarried = office.getAvatars().some((a) => a.carriedAgentZoneId === msg.zoneId);
            if (alreadyCarried)
                return;
            const updated = office.setCarriedAgent(avatarId, msg.zoneId);
            if (updated) {
                broadcast({ type: "avatar_updated", avatar: updated });
            }
            return;
        }
        if (msg.type === "throw_agent") {
            if (office.isStunned(avatarId))
                return;
            const actor = office.getAvatar(avatarId);
            if (!actor || !actor.carriedAgentZoneId)
                return;
            const zoneId = actor.carriedAgentZoneId;
            const layout = office.getLayout();
            const zone = layout.zones.find((z) => z.id === zoneId) ?? null;
            const bodyGrid = buildOfficeNavGrid(layout, hosts.getFurniture(), { includeExterior: true });
            const { x: fromX, y: fromY } = findNearestWalkablePoint(bodyGrid, actor.x, actor.y);
            let dx = msg.targetX - fromX;
            let dy = msg.targetY - fromY;
            let dist = Math.hypot(dx, dy);
            if (dist < 4) {
                const dirByFacing = {
                    up: [0, -1],
                    down: [0, 1],
                    left: [-1, 0],
                    right: [1, 0],
                };
                const dir = dirByFacing[actor.facing];
                dx = dir[0] * 160;
                dy = dir[1] * 160;
                dist = 160;
            }
            const maxDist = 280;
            const clampedDist = Math.min(dist, maxDist);
            const nx = dx / dist;
            const ny = dy / dist;
            const others = office.getAvatars().filter((a) => a.id !== avatarId);
            let toX = fromX;
            let toY = fromY;
            let hitAvatar = null;
            for (let s = 6; s <= clampedDist; s += 6) {
                const px = fromX + nx * s;
                const py = fromY + ny * s;
                if (!isPointWalkable(px, py, layout, 12)) {
                    break;
                }
                if (!isNavPointWalkable(bodyGrid, px, py)) {
                    break;
                }
                toX = px;
                toY = py;
                const hit = others.find((o) => Math.hypot(o.x - px, o.y - py) <= 24) ?? null;
                if (hit) {
                    hitAvatar = hit;
                    toX = hit.x;
                    toY = hit.y;
                    break;
                }
            }
            const traveled = Math.hypot(toX - fromX, toY - fromY);
            const flightMs = Math.round(Math.max(160, Math.min(560, (traveled / 400) * 1000)));
            const updatedThrower = office.setCarriedAgent(avatarId, null);
            if (updatedThrower) {
                broadcast({ type: "avatar_updated", avatar: updatedThrower });
            }
            const now = Date.now();
            broadcast({
                type: "agent_thrown",
                id: crypto.randomBytes(6).toString("hex"),
                zoneId,
                provider: zone?.provider ?? null,
                throwerId: avatarId,
                throwerName: actor.name,
                fromX: Math.round(fromX),
                fromY: Math.round(fromY),
                toX: Math.round(toX),
                toY: Math.round(toY),
                hitAvatarId: hitAvatar?.id ?? null,
                hitAvatarName: hitAvatar?.name ?? null,
                stunDurationMs: hitAvatar ? CHAIR_STUN_DURATION_MS : 0,
                flightMs,
                dizzyMs: AGENT_DIZZY_DURATION_MS,
                timestamp: now,
            });
            if (zoneId === JANITOR_ID) {
                janitor.putDown({ x: toX, y: toY }, Math.atan2(nx, ny), flightMs);
            }
            const cargo = zoneId === JANITOR_ID ? "the janitor" : `agent ${zone?.label ?? zoneId}`;
            activityTracker.recordActivity({
                kind: "agent_throw",
                actorName: actor.name,
                summary: hitAvatar
                    ? `${actor.name} yeeted ${cargo} into ${hitAvatar.name}`
                    : `${actor.name} yeeted ${cargo}`,
                zoneId,
                timestamp: now,
            });
            if (hitAvatar) {
                const timer = setTimeout(() => {
                    throwTimers.delete(timer);
                    if (closed)
                        return;
                    showStun(office.stunAvatar(hitAvatar.id, Date.now() + CHAIR_STUN_DURATION_MS));
                }, flightMs);
                timer.unref?.();
                throwTimers.add(timer);
            }
            return;
        }
        if (msg.type === "paint_graffiti") {
            if (office.isStunned(avatarId))
                return;
            const actor = office.getAvatar(avatarId);
            const can = thingDesk.things.heldBy(avatarId);
            const paint = can && paintOfCan(can.id);
            if (!actor || !paint)
                return;
            const stroke = {
                id: msg.strokeId,
                authorId: avatarId,
                authorName: actor.name,
                color: paint.hex,
                radius: msg.radius ?? 0.14,
                surface: msg.surface,
                nx: msg.nx,
                ny: msg.ny,
                nz: msg.nz,
                points: msg.points,
                timestamp: Date.now(),
            };
            const existingIdx = graffitiStrokes.findIndex((s) => s.id === stroke.id && s.authorId === avatarId);
            if (existingIdx >= 0) {
                graffitiStrokes[existingIdx] = stroke;
            }
            else {
                graffitiStrokes.push(stroke);
                if (graffitiStrokes.length > MAX_GRAFFITI_STROKES) {
                    graffitiStrokes.splice(0, graffitiStrokes.length - MAX_GRAFFITI_STROKES);
                }
            }
            scheduleSaveGraffiti();
            broadcast({ type: "graffiti_stroke", stroke });
            return;
        }
        if (msg.type === "clear_graffiti") {
            graffitiStrokes.length = 0;
            scheduleSaveGraffiti();
            broadcast({ type: "graffiti_sync", strokes: [] });
            return;
        }
        if (msg.type === "equip_mop") {
            if (office.isStunned(avatarId))
                return;
            const updated = office.setHoldingMop(avatarId, msg.active);
            if (updated) {
                broadcast({ type: "avatar_updated", avatar: updated });
                activityTracker.recordActivity({
                    kind: "mop_bucket",
                    actorName: updated.name,
                    summary: msg.active ? `${updated.name} picked up a mop` : `${updated.name} put away the mop`,
                });
            }
            return;
        }
        if (msg.type === "mop_scrub") {
            if (office.isStunned(avatarId))
                return;
            const actor = office.getAvatar(avatarId);
            if (!actor || !actor.holdingMop)
                return;
            const dx = msg.x - actor.x;
            const dy = msg.y - actor.y;
            const d = Math.hypot(dx, dy);
            const maxReach = 36;
            const sx = d <= maxReach ? msg.x : actor.x + (dx / d) * maxReach;
            const sy = d <= maxReach ? msg.y : actor.y + (dy / d) * maxReach;
            eraseGraffitiAt(Math.round(sx), Math.round(sy), msg.radius ?? 11, avatarId, actor.name);
            return;
        }
        if (msg.type === "gesture") {
            const person = office.getAvatar(avatarId);
            if (!person || office.isStunned(avatarId))
                return;
            gestures.make(person, msg.gesture, office.getAvatars(), Date.now()).forEach(broadcast);
            return;
        }
        if (msg.type === "pet_cat") {
            cat.pet(avatarId, msg.isPetting && !office.isStunned(avatarId));
            return;
        }
        if (msg.type === "carry_cat") {
            cat.carry(avatarId, msg.isCarrying && !office.isStunned(avatarId));
            return;
        }
        if (msg.type === "take_stance") {
            const avatar = office.takeStance(avatarId, msg.stance);
            if (avatar)
                broadcast({ type: "avatar_updated", avatar });
            return;
        }
        if (msg.type === "vehicle_crash") {
            const flung = thingDesk.things.heldBy(avatarId) ? office.flingAvatar(avatarId, true) : null;
            if (!flung)
                return;
            showStun(flung);
            activityTracker.recordActivity({
                kind: "vehicle_crash",
                actorName: flung.avatar.name,
                summary: `${flung.avatar.name} wiped out on their ride!`,
            });
            return;
        }
        if (msg.type === "hit_by_car") {
            const flung = office.flingAvatar(avatarId, msg.fallsForward);
            if (!flung)
                return;
            showStun(flung);
            activityTracker.recordActivity({
                kind: "vehicle_crash",
                actorName: flung.avatar.name,
                summary: `${flung.avatar.name} was hit by a car`,
            });
            return;
        }
        if (msg.type === "vakhter_toggle") {
            const actor = office.getAvatar(avatarId);
            const discordUserId = extractDiscordUserId(avatarId) ?? avatarId;
            const speakerName = actor?.name ?? "Guest";
            const result = await vakhterSession.toggleManualListening(discordUserId, speakerName, () => {
                if (vakhterBot && discordUserId) {
                    vakhterBot.flushSpeakerUtterance(discordUserId);
                }
            });
            if (result === "unavailable") {
                sendTo(ws, {
                    type: "error",
                    message: "Вахтёр сейчас не подключён к голосовому каналу Discord.",
                });
            }
            return;
        }
        if (msg.type === "set_agent_speech_allowed") {
            if (!isHostOwner(msg.hostId)) {
                sendTo(ws, { type: "error", message: "Only the host owner can let their agents speak." });
                return;
            }
            agentSpeech.setAllowed(msg.hostId, msg.allowed);
            return;
        }
        if (msg.type === "set_agent_speech_paused") {
            agentSpeech.setPaused(msg.paused);
            return;
        }
        if (msg.type === "throw_furniture") {
            if (office.isStunned(avatarId))
                return;
            const actor = office.getAvatar(avatarId);
            if (!actor || !actor.carriedFurnitureKind)
                return;
            const kind = actor.carriedFurnitureKind;
            const layout = office.getLayout();
            const fromX = actor.x;
            const fromY = actor.y;
            let dx = msg.targetX - fromX;
            let dy = msg.targetY - fromY;
            let dist = Math.hypot(dx, dy);
            if (dist < 4) {
                const dirByFacing = {
                    up: [0, -1],
                    down: [0, 1],
                    left: [-1, 0],
                    right: [1, 0],
                };
                const dir = dirByFacing[actor.facing];
                dx = dir[0] * 140;
                dy = dir[1] * 140;
                dist = 140;
            }
            const maxDist = 260;
            const clampedDist = Math.min(dist, maxDist);
            const nx = dx / dist;
            const ny = dy / dist;
            const roomContaining = (px, py) => layout.rooms.find((r) => px >= r.rect.x &&
                px <= r.rect.x + r.rect.w &&
                py >= r.rect.y &&
                py <= r.rect.y + r.rect.h) ?? null;
            let toX = fromX;
            let toY = fromY;
            let hitAvatar = null;
            const others = office
                .getAvatars()
                .filter((a) => a.id !== avatarId);
            if (janitor.canBeKnockedOut()) {
                const { x, y } = janitor.getState();
                others.push({ id: JANITOR_ID, name: JANITOR_NAME, x, y });
            }
            const step = 6;
            for (let s = step; s <= clampedDist; s += step) {
                const px = fromX + nx * s;
                const py = fromY + ny * s;
                if (!isPointInOffice(layout, px, py, 12)) {
                    break;
                }
                const prevRoom = roomContaining(toX, toY);
                const nextRoom = roomContaining(px, py);
                if (prevRoom?.id !== nextRoom?.id) {
                    const crossed = prevRoom ?? nextRoom;
                    if (crossed) {
                        const d = crossed.doorRect;
                        if (px < d.x - 6 || px > d.x + d.w + 6) {
                            break;
                        }
                    }
                }
                toX = px;
                toY = py;
                const hit = others.find((o) => Math.hypot(o.x - px, o.y - py) <= 24) ?? null;
                if (hit) {
                    hitAvatar = hit;
                    toX = hit.x;
                    toY = hit.y;
                    break;
                }
            }
            const traveled = Math.hypot(toX - fromX, toY - fromY);
            const flightMs = Math.round(Math.max(140, Math.min(520, (traveled / 420) * 1000)));
            const updatedThrower = office.setCarriedFurniture(avatarId, null);
            if (updatedThrower) {
                broadcast({ type: "avatar_updated", avatar: updatedThrower });
            }
            const now = Date.now();
            const hitJanitor = hitAvatar?.id === JANITOR_ID;
            const stunDurationMs = hitJanitor ? JANITOR_KNOCKOUT_MS : CHAIR_STUN_DURATION_MS;
            const throwId = crypto.randomBytes(6).toString("hex");
            boards.carry(avatarId, throwId);
            broadcast({
                type: "furniture_thrown",
                id: throwId,
                throwerId: avatarId,
                throwerName: actor.name,
                kind,
                fromX: Math.round(fromX),
                fromY: Math.round(fromY),
                toX: Math.round(toX),
                toY: Math.round(toY),
                hitAvatarId: hitAvatar?.id ?? null,
                hitAvatarName: hitAvatar?.name ?? null,
                stunDurationMs: hitAvatar ? stunDurationMs : 0,
                flightMs,
                timestamp: now,
            });
            if (hitJanitor) {
                janitor.knockOut(Math.atan2(nx, ny), flightMs);
            }
            activityTracker.recordActivity({
                kind: "chair_throw",
                actorName: actor.name,
                summary: hitAvatar
                    ? `${actor.name} threw a ${kind} and stunned ${hitAvatar.name} for ${stunDurationMs / 1000}s`
                    : `${actor.name} threw a ${kind}`,
                timestamp: now,
            });
            const timer = setTimeout(() => {
                throwTimers.delete(timer);
                if (closed)
                    return;
                const curLayout = office.getLayout();
                let landX = toX;
                let landY = toY;
                if (hitAvatar) {
                    showStun(office.stunAvatar(hitAvatar.id, Date.now() + CHAIR_STUN_DURATION_MS));
                    const bounceX = toX - nx * 18;
                    const bounceY = toY - ny * 18;
                    if (isPointInWalkableMap(curLayout, bounceX, bounceY, 12)) {
                        landX = bounceX;
                        landY = bounceY;
                    }
                }
                const isFree = isPointInWalkableMap(curLayout, landX, landY, 10);
                const [restX, restY, turn] = isFree ? [landX, landY, Math.atan2(nx, ny)] : [fromX, fromY, 0];
                const { id } = hosts.placeFurniture(kind, Math.round(restX), Math.round(restY), turn, curLayout);
                boards.carry(throwId, id);
                broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
            }, flightMs);
            throwTimers.add(timer);
            return;
        }
        if (msg.type === "toggle_host") {
            if (!isHostOwner(msg.hostId)) {
                sendTo(ws, { type: "error", message: "Only the host owner can toggle this T3 host." });
                return;
            }
            await hosts.setHostEnabled(msg.hostId, msg.enabled);
            return;
        }
        if (msg.type === "sit") {
            if (office.isStunned(avatarId))
                return;
            const avatar = office.sitAvatar(avatarId, msg.furnitureId, msg.x, msg.y, msg.rotation, msg.seatSlot ?? null);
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
            stopDiscordDictation(socketId);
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
            const wantsDiscordVoice = msg.source === "discord" || avatar?.voiceSource === "discord";
            let discordUserId = null;
            if (wantsDiscordVoice) {
                discordUserId = extractDiscordUserId(avatarId);
                if (!discordUserId) {
                    sendTo(ws, {
                        type: "voice_transcript",
                        committed: "",
                        tentative: "",
                        final: true,
                        hostId: "",
                        error: "Discord user ID missing — reopen T3 Office in Discord Activity.",
                    });
                    return;
                }
                if (!vakhterBot || !vakhterBot.isConnected()) {
                    sendTo(ws, {
                        type: "voice_transcript",
                        committed: "",
                        tentative: "",
                        final: true,
                        hostId: "",
                        error: "Позови Вахтёра в голосовой канал (/vakhter join), чтобы диктовать из Discord Activity.",
                    });
                    return;
                }
                if (!vakhterBot.isUserInVoiceChannel(discordUserId)) {
                    const chName = vakhterBot.getChannelName() ?? "Discord";
                    sendTo(ws, {
                        type: "voice_transcript",
                        committed: "",
                        tentative: "",
                        final: true,
                        hostId: "",
                        error: `Зайди в голосовой канал «${chName}» с Вахтёром, чтобы диктовать из Discord Activity.`,
                    });
                    return;
                }
            }
            const ownedHostId = hosts
                .getHostSummaries()
                .find((h) => h.enabled && h.connected && h.speechAvailable && isHostOwner(h.id))?.id ??
                null;
            const personalHostId = avatar?.personalT3HostId ?? ownedHostId;
            const zoneHostId = msg.hostId ?? zone?.hostId ?? null;
            const startPromise = voiceRouter.startSession({
                speakerId: socketId,
                personalHostId,
                zoneHostId,
                zoneId: msg.zoneId,
                emitter: {
                    onTranscript: (payload) => {
                        if (payload.final) {
                            stopDiscordDictation(socketId);
                        }
                        sendTo(ws, { type: "voice_transcript", ...payload });
                    },
                    onStateChanged: (active, targetHostId, targetZoneId) => {
                        if (!active) {
                            stopDiscordDictation(socketId);
                        }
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
            if (wantsDiscordVoice && discordUserId && vakhterBot) {
                const stopDictation = vakhterBot.startUserDictation(discordUserId, (pcm16) => {
                    voiceRouter.feedPcm16(socketId, pcm16);
                }, () => {
                    discordDictationCleanupBySocket.delete(socketId);
                    voiceRouter.stopSession(socketId);
                });
                discordDictationCleanupBySocket.set(socketId, stopDictation);
            }
            const started = await startPromise;
            if (!started) {
                stopDiscordDictation(socketId);
            }
            return;
        }
        if (msg.type === "voice_stop") {
            stopDiscordDictation(socketId);
            const cleared = office.setHoldingPtt(avatarId, false);
            if (cleared) {
                broadcast({ type: "avatar_updated", avatar: cleared });
            }
            broadcast({
                type: "voice_status",
                speakerId: avatarId,
                active: false,
                targetHostId: null,
                targetZoneId: null,
            });
            if (msg.abort) {
                voiceRouter.abortSession(socketId);
            }
            else {
                voiceRouter.stopSession(socketId);
            }
            return;
        }
        if (msg.type === "request_thread_messages") {
            if (!canReadThread(socketId, msg.hostId, msg.threadId))
                return;
            const adapter = hosts.getAdapter(msg.hostId);
            if (!adapter) {
                sendTo(ws, { type: "error", message: "T3 host not found" });
                return;
            }
            try {
                const result = await adapter.readThread(msg.threadId);
                const snapshot = threadSnapshot(msg.hostId, msg.threadId, result, msg.knownMediaCount);
                recordThreadStandSummary(msg.hostId, msg.threadId, snapshot.standSummary);
                sendTo(ws, snapshot);
                await robotCalls.notice(msg.hostId, msg.threadId, result.pendingRequestCount);
            }
            catch (err) {
                const message = err instanceof Error ? err.message : "Failed to read thread";
                if (/thread not found|not found/i.test(message)) {
                    void hosts.refreshHost(msg.hostId);
                    return;
                }
                sendTo(ws, {
                    type: "error",
                    message,
                });
            }
            return;
        }
        if (msg.type === "send_vakhter_message") {
            stopDiscordDictation(socketId);
            voiceRouter.abortSession(socketId);
            const clearedPtt = office.setHoldingPtt(avatarId, false);
            if (clearedPtt) {
                broadcast({ type: "avatar_updated", avatar: clearedPtt });
            }
            const avatar = office.getAvatar(avatarId);
            const senderName = avatar?.name ?? "User";
            try {
                const { hostId, threadId } = await vakhterSession.sendTextCommand(senderName, msg.text, avatarId, msg.attachments);
                recordSentAttachments(hostId, threadId, `[${senderName}]: ${msg.text.trim()}`, msg.attachments);
                const adapter = hosts.getAdapter(hostId);
                if (adapter) {
                    const snapshot = await adapter.readThread(threadId).catch(() => null);
                    if (snapshot) {
                        broadcast(threadSnapshot(hostId, threadId, snapshot));
                    }
                }
            }
            catch (err) {
                sendTo(ws, {
                    type: "error",
                    message: err instanceof Error ? err.message : "Failed to send message to Вахтёр",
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
            const targetZone = office
                .getLayout()
                .zones.find((z) => z.hostId === msg.hostId && z.targetThreadId === msg.threadId);
            const rerouteToParent = targetZone &&
                targetZone.kind === "cubicle" &&
                targetZone.threadId !== null &&
                targetZone.threadId !== msg.threadId &&
                (!targetZone.writable || msg.threadId.startsWith("thread:subagent:"));
            const deliverThreadId = rerouteToParent ? targetZone.threadId : msg.threadId;
            const attributed = avatar
                ? rerouteToParent
                    ? `[${avatar.name} → ${targetZone.label}]: ${msg.text}`
                    : `[${avatar.name}]: ${msg.text}`
                : msg.text;
            try {
                stopDiscordDictation(socketId);
                voiceRouter.abortSession(socketId);
                const clearedPtt = office.setHoldingPtt(avatarId, false);
                if (clearedPtt) {
                    broadcast({ type: "avatar_updated", avatar: clearedPtt });
                }
                await briefings.deliver(msg.hostId, deliverThreadId, attributed, (text) => adapter.sendMessage(deliverThreadId, text, msg.mode, msg.attachments));
                recordSentAttachments(msg.hostId, deliverThreadId, attributed, msg.attachments);
                const result = await adapter.readThread(deliverThreadId);
                const snapshot = threadSnapshot(msg.hostId, deliverThreadId, result);
                recordThreadStandSummary(msg.hostId, deliverThreadId, snapshot.standSummary);
                await robotCalls.notice(msg.hostId, deliverThreadId, result.pendingRequestCount);
                broadcastToThreadReaders(msg.hostId, deliverThreadId, snapshot);
                void hosts.refreshHost(msg.hostId);
            }
            catch (err) {
                sendTo(ws, {
                    type: "error",
                    message: err instanceof Error ? err.message : "Failed to send message",
                });
            }
            return;
        }
        if (msg.type === "configure_thread") {
            if (!hosts.isHostEnabled(msg.hostId)) {
                sendTo(ws, {
                    type: "error",
                    message: "This room is offline. Turn T3 back on to change settings.",
                });
                return;
            }
            if (!canWriteThread(msg.hostId, msg.threadId)) {
                sendTo(ws, {
                    type: "error",
                    message: "This room is locked. Only the owner can configure agents here.",
                });
                return;
            }
            const adapter = hosts.getAdapter(msg.hostId);
            if (!adapter) {
                sendTo(ws, { type: "error", message: "T3 host not found" });
                return;
            }
            try {
                await adapter.configureThread(msg.threadId, msg.modelSelection);
                const result = await adapter.readThread(msg.threadId);
                const snapshot = threadSnapshot(msg.hostId, msg.threadId, result);
                recordThreadStandSummary(msg.hostId, msg.threadId, snapshot.standSummary);
                broadcastToThreadReaders(msg.hostId, msg.threadId, snapshot);
                void hosts.refreshHost(msg.hostId);
            }
            catch (err) {
                sendTo(ws, {
                    type: "error",
                    message: err instanceof Error ? err.message : "Failed to configure thread",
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
                stopDiscordDictation(socketId);
                voiceRouter.abortSession(socketId);
                const clearedPtt = office.setHoldingPtt(avatarId, false);
                if (clearedPtt) {
                    broadcast({ type: "avatar_updated", avatar: clearedPtt });
                }
                const message = msg.message?.trim() || msg.attachments?.length
                    ? briefings.brief(msg.hostId, msg.message ?? "")
                    : undefined;
                const threadId = await adapter.launchThread({
                    projectId: msg.projectId,
                    title: msg.title,
                    message,
                    attachments: msg.attachments,
                    scratch: msg.scratch,
                    worktree: msg.worktree,
                    modelSelection: msg.modelSelection,
                    runtimeMode: msg.runtimeMode,
                    interactionMode: msg.interactionMode,
                });
                if (message === undefined)
                    briefings.expectFirstMessage(msg.hostId, threadId);
                recordSentAttachments(msg.hostId, threadId, msg.message ?? "", msg.attachments);
                hosts.pinThread(msg.hostId, threadId);
                await hosts.refreshHost(msg.hostId);
                const currentLayout = office.getLayout();
                const createdRoom = currentLayout.rooms.find((r) => r.hostId === msg.hostId && r.threadId === threadId);
                if (createdRoom) {
                    const roomZones = currentLayout.zones.filter((z) => z.roomId === createdRoom.id);
                    const recycled = hosts.populateRoomFromRandomArchive(createdRoom, roomZones);
                    if (recycled.length > 0) {
                        broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
                    }
                    const moved = office.moveAvatar(avatarId, Math.round(createdRoom.rect.x + createdRoom.rect.w / 2), Math.round(createdRoom.rect.y + createdRoom.rect.h / 2), "up");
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
            }
            catch (err) {
                sendTo(ws, {
                    type: "error",
                    message: err instanceof Error ? err.message : "Failed to launch thread",
                });
            }
            return;
        }
        if (msg.type === "start_mcp_oauth") {
            const verifiedSession = verifiedSessionByWs.get(ws) ?? null;
            const effectiveOwnerName = verifiedSession ? verifiedSession.displayName : msg.ownerName;
            try {
                const parsedTarget = new URL(msg.mcpUrl.trim());
                if (!allowPrivateHosts && isPrivateOrLocalHostname(parsedTarget.hostname)) {
                    sendTo(ws, { type: "error", message: PRIVATE_HOST_REJECTED_ERROR });
                    return;
                }
                const callbackBase = (publicOrigin
                    ? new URL(publicOrigin).origin
                    : (socketOriginById.get(socketId) ?? `http://127.0.0.1:${actualBoundPort}`)).replace(/\/+$/, "");
                const redirectUri = `${callbackBase}/api/t3-oauth/callback`;
                const flow = await startMcpOAuthAuthorization({
                    mcpUrl: msg.mcpUrl,
                    redirectUri,
                    clientLabel: `T3 Office (${effectiveOwnerName})`,
                });
                for (const [k, v] of pendingMcpOAuth) {
                    if (Date.now() - v.createdAt > 10 * 60_000) {
                        pendingMcpOAuth.delete(k);
                    }
                }
                pendingMcpOAuth.set(flow.state, {
                    flow,
                    ownerName: effectiveOwnerName,
                    ownerUserId: avatarId,
                    customName: msg.name,
                    createdAt: Date.now(),
                });
                sendTo(ws, {
                    type: "mcp_oauth_ready",
                    authorizeUrl: flow.authorizeUrl,
                    state: flow.state,
                });
            }
            catch (err) {
                sendTo(ws, {
                    type: "error",
                    message: err instanceof Error ? err.message : "Failed to start T3 Connect authorization",
                });
            }
            return;
        }
        if (msg.type === "register_pairing_link") {
            const verifiedSession = verifiedSessionByWs.get(ws) ?? null;
            const effectiveOwnerName = verifiedSession ? verifiedSession.displayName : msg.ownerName;
            try {
                const parsed = parsePairingLink(msg.pairingInput);
                const parsedUrl = new URL(parsed.baseUrl);
                const parsedIsPrivate = isPrivateOrLocalHostname(parsedUrl.hostname);
                if (msg.targetHostId && !isHostOwner(msg.targetHostId)) {
                    sendTo(ws, { type: "error", message: "Only the host owner can update credentials for this host." });
                    return;
                }
                let upgradeTarget = msg.targetHostId
                    ? hosts.getDirectHostConfig(msg.targetHostId)
                    : null;
                if (!upgradeTarget && parsedIsPrivate && !allowPrivateHosts) {
                    const candidate = hosts.findDirectHostForOwner(avatarId, effectiveOwnerName);
                    if (candidate && !isPrivateOrLocalHostname(new URL(candidate.baseUrl).hostname)) {
                        upgradeTarget = candidate;
                    }
                }
                if (upgradeTarget) {
                    const targetHostName = new URL(upgradeTarget.baseUrl).hostname;
                    if (!allowPrivateHosts && isPrivateOrLocalHostname(targetHostName)) {
                        sendTo(ws, { type: "error", message: PRIVATE_HOST_REJECTED_ERROR });
                        return;
                    }
                    const creds = await resolveT3Credentials({
                        baseUrl: upgradeTarget.baseUrl,
                        rawToken: parsed.rawToken,
                        clientLabel: `T3 Office (${effectiveOwnerName})`,
                        requireExchange: true,
                    });
                    hosts.upgradeDirectHostCredentials(upgradeTarget.id, {
                        token: creds.accessToken,
                        mcpToken: creds.mcpToken,
                    });
                    await hosts.refreshHost(upgradeTarget.id);
                    const summary = hosts.getHostSummaries().find((h) => h.id === upgradeTarget.id);
                    if (summary && !summary.connected && summary.lastError) {
                        sendTo(ws, { type: "error", message: `${summary.name}: ${summary.lastError}` });
                    }
                    return;
                }
                if (!allowPrivateHosts && parsedIsPrivate) {
                    sendTo(ws, { type: "error", message: PRIVATE_HOST_REJECTED_ERROR });
                    return;
                }
                const creds = await resolveT3Credentials({
                    baseUrl: parsed.baseUrl,
                    rawToken: parsed.rawToken,
                    clientLabel: `T3 Office (${effectiveOwnerName})`,
                });
                const label = msg.name && msg.name.trim().length > 0
                    ? msg.name.trim()
                    : (creds.suggestedName ?? `${effectiveOwnerName}'s T3`);
                const hostId = hosts.registerDirectHost({
                    name: label,
                    baseUrl: creds.baseUrl,
                    token: creds.accessToken,
                    mcpToken: creds.mcpToken,
                    ownerName: effectiveOwnerName,
                    ownerUserId: avatarId,
                });
                await hosts.refreshHost(hostId);
                const summary = hosts.getHostSummaries().find((h) => h.id === hostId);
                if (summary && !summary.connected && summary.lastError) {
                    sendTo(ws, { type: "error", message: `${summary.name}: ${summary.lastError}` });
                }
            }
            catch (err) {
                const rawMsg = err instanceof Error ? err.message : "Failed to connect T3 pairing link";
                sendTo(ws, {
                    type: "error",
                    message: rawMsg,
                });
            }
            return;
        }
        if (msg.type === "register_direct_host") {
            const verifiedSession = verifiedSessionByWs.get(ws) ?? null;
            const effectiveOwnerName = verifiedSession ? verifiedSession.displayName : msg.ownerName;
            try {
                const targetUrl = new URL(msg.baseUrl);
                if (!allowPrivateHosts && isPrivateOrLocalHostname(targetUrl.hostname)) {
                    sendTo(ws, { type: "error", message: PRIVATE_HOST_REJECTED_ERROR });
                    return;
                }
                const creds = await resolveT3Credentials({
                    baseUrl: msg.baseUrl,
                    rawToken: msg.token,
                    clientLabel: `T3 Office (${effectiveOwnerName})`,
                });
                const hostId = hosts.registerDirectHost({
                    name: msg.name,
                    baseUrl: creds.baseUrl,
                    token: creds.accessToken,
                    mcpToken: creds.mcpToken,
                    ownerName: effectiveOwnerName,
                    ownerUserId: avatarId,
                });
                await hosts.refreshHost(hostId);
                const summary = hosts.getHostSummaries().find((h) => h.id === hostId);
                if (summary && !summary.connected && summary.lastError) {
                    sendTo(ws, { type: "error", message: `${summary.name}: ${summary.lastError}` });
                }
            }
            catch (err) {
                const rawMsg = err instanceof Error ? err.message : "Failed to register T3 host";
                sendTo(ws, {
                    type: "error",
                    message: rawMsg,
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
            closeRoom(msg.hostId, msg.threadId);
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
            }
            catch (err) {
                sendTo(ws, {
                    type: "error",
                    message: err instanceof Error ? err.message : "Failed to settle thread",
                });
                return;
            }
            closeRoom(msg.hostId, msg.threadId, avatarId);
            await hosts.refreshHost(msg.hostId);
            return;
        }
        if (msg.type === "place_furniture") {
            const currentLayout = office.getLayout();
            if (!isPointInWalkableMap(currentLayout, msg.x, msg.y, 12)) {
                return;
            }
            if (!canModifyFurnitureAt(msg.x, msg.y)) {
                const roomAt = currentLayout.rooms.find((r) => msg.x >= r.rect.x &&
                    msg.x <= r.rect.x + r.rect.w &&
                    msg.y >= r.rect.y &&
                    msg.y <= r.rect.y + r.rect.h);
                const offline = Boolean(roomAt && !roomAt.hostEnabled);
                sendTo(ws, {
                    type: "error",
                    message: offline
                        ? "This room is offline. Turn T3 back on to build here."
                        : "This room is locked. Only the owner can build here.",
                });
                return;
            }
            hosts.placeFurniture(msg.kind, msg.x, msg.y, msg.rotation, office.getLayout());
            broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
            return;
        }
        if (msg.type === "remove_furniture") {
            const existing = hosts.getFurnitureById(msg.id);
            if (!existing)
                return;
            if (!canModifyFurnitureAt(existing.x, existing.y)) {
                sendTo(ws, {
                    type: "error",
                    message: "This room is locked or offline. Cannot remove furniture here.",
                });
                return;
            }
            if (hosts.removeFurniture(msg.id)) {
                unseatAvatarsFromFurniture(msg.id);
                boards.forget(msg.id);
                activityTracker.removeFurniture(msg.id);
                broadcast({ type: "furniture_sync", furniture: hosts.getFurniture() });
            }
            return;
        }
        if (msg.type === "interact_furniture") {
            const item = hosts.getFurnitureById(msg.furnitureId);
            if (!item)
                return;
            if (thingDesk.handsOut(item.kind) && thingDesk.things.heldBy(avatarId))
                return;
            if (!canModifyFurnitureAt(item.x, item.y)) {
                sendTo(ws, {
                    type: "error",
                    message: "This room is locked or offline.",
                });
                return;
            }
            const actor = office.getAvatar(avatarId);
            const actorName = actor?.name ?? "Guest";
            performFurnitureInteraction({
                furnitureId: item.id,
                actorId: avatarId,
                actorName,
                track: msg.track,
            });
            return;
        }
        if (msg.type === "drink_state") {
            const prevTimer = drinkTimers.get(avatarId);
            if (prevTimer) {
                clearTimeout(prevTimer);
                drinkTimers.delete(avatarId);
            }
            const updated = office.setDrinkState(avatarId, msg.active, msg.sipsLeft);
            if (updated) {
                broadcast({ type: "avatar_updated", avatar: updated });
            }
            return;
        }
        if (msg.type === "sip_drink") {
            const res = office.startDrinkSip(avatarId);
            if (!res)
                return;
            broadcast({ type: "avatar_updated", avatar: res.avatar });
            if (res.finished) {
                const prevTimer = drinkTimers.get(avatarId);
                if (prevTimer) {
                    clearTimeout(prevTimer);
                    drinkTimers.delete(avatarId);
                }
                return;
            }
            const prevTimer = drinkTimers.get(avatarId);
            if (prevTimer)
                clearTimeout(prevTimer);
            drinkTimers.set(avatarId, setTimeout(() => {
                drinkTimers.delete(avatarId);
                const done = office.finishDrinkSip(avatarId);
                if (done) {
                    broadcast({ type: "avatar_updated", avatar: done });
                }
            }, 400));
            return;
        }
        if ((msg.type === "report_game_result" || msg.type === "minigame_event") &&
            msg.deliveryId !== undefined &&
            deliveredGameMessages.has(msg.deliveryId)) {
            sendTo(ws, { type: "minigame_delivered", deliveryId: msg.deliveryId });
            return;
        }
        if (msg.type === "report_game_result") {
            if (msg.deliveryId !== undefined)
                recordGameMessageDelivery(ws, msg.deliveryId, null);
            const item = hosts.getFurnitureById(msg.furnitureId);
            if (!item)
                return;
            savedMinigameSnapshots.delete(item.id);
            const actor = office.getAvatar(avatarId);
            const actorName = actor?.name ?? "Guest";
            const prev = highScoreById.get(item.id);
            let label = msg.summary;
            if (msg.score > 0 && (!prev || msg.score > prev.score)) {
                highScoreById.set(item.id, { score: msg.score, holder: actorName });
                label = `NEW RECORD · ${msg.summary}`;
            }
            const now = Date.now();
            activityTracker.recordGameResult(item, actorName, msg.score, msg.won, msg.summary, highScoreById.get(item.id) ?? null, now);
            recordLeaderboardResult(item.kind, actorName, msg.score, msg.won, msg.summary, now);
            broadcast({
                type: "furniture_interaction",
                furnitureId: item.id,
                kind: item.kind,
                actorId: avatarId,
                actorName,
                outcome: msg.won ? "jackpot" : msg.score > 0 ? "win" : "lose",
                label,
                timestamp: now,
            });
            return;
        }
        if (msg.type === "minigame_event") {
            const item = hosts.getFurnitureById(msg.furnitureId);
            if (!item)
                return;
            const actor = office.getAvatar(avatarId);
            const actorName = actor?.name ?? "Guest";
            const now = Date.now();
            const evType = typeof msg.payload.type === "string" ? msg.payload.type : "";
            if (evType === "return_lobby" || evType === "end_game" || evType === "match_lobby") {
                savedMinigameSnapshots.delete(item.id);
            }
            else if (evType === "spectate_sync" || evType === "table_snapshot") {
                if (msg.payload.phase === "playing") {
                    savedMinigameSnapshots.set(item.id, {
                        kind: msg.kind,
                        payload: {
                            ...msg.payload,
                            type: "spectate_sync",
                            senderId: "server-snapshot",
                        },
                        actorId: "server-snapshot",
                        actorName: "T3 Office",
                        updatedAt: now,
                    });
                }
            }
            else if (evType === "spectate_request") {
                const saved = savedMinigameSnapshots.get(item.id);
                if (saved && saved.kind === msg.kind) {
                    sendTo(ws, {
                        type: "minigame_event",
                        furnitureId: item.id,
                        kind: saved.kind,
                        actorId: saved.actorId,
                        actorName: saved.actorName,
                        payload: saved.payload,
                        timestamp: now,
                    });
                }
            }
            activityTracker.recordMinigameEvent(item, avatarId, actorName, msg.payload, now);
            const event = {
                type: "minigame_event",
                furnitureId: item.id,
                kind: msg.kind,
                actorId: avatarId,
                actorName,
                payload: msg.payload,
                timestamp: now,
                deliveryId: msg.deliveryId,
            };
            if (msg.deliveryId !== undefined)
                recordGameMessageDelivery(ws, msg.deliveryId, event);
            broadcast(event);
        }
    }
    const boundPort = await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(options.port, options.host ?? "0.0.0.0", () => {
            const addr = server.address();
            if (typeof addr === "object" && addr) {
                actualBoundPort = addr.port;
                resolve(addr.port);
            }
            else {
                actualBoundPort = options.port;
                resolve(options.port);
            }
        });
    });
    if (vakhterBot) {
        void vakhterBot.start().catch((err) => {
            const msg = err instanceof Error ? err.message : String(err);
            process.stderr.write(`[t3-office:vakhter] Failed to start Discord bot: ${msg}\n`);
        });
    }
    if (telegramBot) {
        void telegramBot.start().catch((err) => {
            const msg = err instanceof Error ? err.message : String(err);
            process.stderr.write(`[t3-office:telegram] Failed to start Telegram bot: ${msg}\n`);
        });
    }
    return {
        port: boundPort,
        hosts,
        office,
        getActivityPhase,
        close: (closeOptions) => new Promise((resolve) => {
            closed = true;
            if (liveSessionFilePath) {
                saveLiveSession(liveSessionFilePath, {
                    savedAt: Date.now(),
                    avatars: office.getSignedInAvatars(),
                    hosts: hosts.getHostsWithThreads(),
                    absentHostIds: Array.from(absentHostIds),
                    minigameSnapshots: Array.from(savedMinigameSnapshots, ([furnitureId, snapshot]) => ({
                        furnitureId,
                        ...snapshot,
                    })),
                    deliveredGameMessages: Array.from(deliveredGameMessages, ([deliveryId, delivery]) => ({
                        deliveryId,
                        ...delivery,
                    })),
                });
            }
            lookBook.flush();
            benches.save();
            elsewhereDesk.save();
            janitor.stop();
            cat.stop();
            thingDesk.stop();
            cellar.stop();
            clearInterval(standProbeTimer);
            clearInterval(robotCallsTimer);
            clearInterval(heartbeatTimer);
            streetWatch.stop();
            if (frontendWatchTimer)
                clearTimeout(frontendWatchTimer);
            boards.flush();
            mail.flush();
            openPages.close();
            if (graffitiSaveTimer) {
                clearTimeout(graffitiSaveTimer);
                saveGraffiti();
            }
            frontendWatcher?.close();
            hosts.stopPolling();
            agentSpeech.dispose();
            vakhterSession.dispose();
            stopLocalSpeech();
            if (vakhterBot && !closeOptions?.stayInVoiceChannel) {
                void vakhterBot.stop().catch(() => undefined);
            }
            if (telegramBot) {
                void telegramBot.stop().catch(() => undefined);
            }
            void callRecorder?.dispose();
            for (const timer of disconnectTimers.values()) {
                clearTimeout(timer);
            }
            disconnectTimers.clear();
            for (const timer of throwTimers) {
                clearTimeout(timer);
            }
            throwTimers.clear();
            for (const ws of clients.values()) {
                ws.close();
            }
            roomWss.close();
            tunnelWss.close();
            const deliveries = robotCalls.close();
            server.close(() => void deliveries.then(resolve));
        }),
    };
}
const isEntrypoint = process.argv[1] &&
    path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntrypoint) {
    const port = Number(process.env.PORT ?? "4100");
    const demoMode = process.env.T3_OFFICE_DEMO === "1";
    const initialT3Url = process.env.T3_URL;
    const initialT3Token = process.env.T3_TOKEN;
    const stateFile = process.env.T3_OFFICE_STATE_FILE ??
        path.join(os.homedir(), ".config", "t3-office", "hosts.json");
    const vakhterAllowedUsers = (process.env.VAKHTER_ALLOWED_USERS ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter((id) => id.length > 0);
    const awsAccessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim() || "";
    const awsSecretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim() || "";
    const pollyVoice = process.env.POLLY_VOICE?.trim() || "Maxim";
    const pollyTts = awsAccessKeyId.length > 0 &&
        awsSecretAccessKey.length > 0 &&
        pollyVoice.toLowerCase() !== "off" &&
        pollyVoice.toLowerCase() !== "none"
        ? {
            accessKeyId: awsAccessKeyId,
            secretAccessKey: awsSecretAccessKey,
            region: process.env.AWS_REGION?.trim() || "eu-central-1",
            voice: pollyVoice,
            engine: process.env.POLLY_ENGINE?.trim() || "standard",
        }
        : null;
    const azureSpeechKey = process.env.AZURE_SPEECH_KEY?.trim() || "";
    const azureSpeech = azureSpeechKey.length > 0
        ? {
            key: azureSpeechKey,
            region: process.env.AZURE_SPEECH_REGION?.trim() || "swedencentral",
            voice: process.env.AZURE_SPEECH_VOICE?.trim() || "en-US-BrianMultilingualNeural",
        }
        : null;
    const vakhterPhaseFile = path.join(os.tmpdir(), "vakhter-phase");
    const callRecording = process.env.VAKHTER_RECORDING === "1"
        ? {
            directory: path.join(path.dirname(stateFile), CALL_RECORDINGS_DIRECTORY),
            retentionDays: Number(process.env.VAKHTER_RECORDING_DAYS ?? "30"),
            maxBytes: Number(process.env.VAKHTER_RECORDING_MAX_GB ?? "5") * 1024 ** 3,
        }
        : null;
    const exitDespiteNativeWork = () => process.kill(process.pid, "SIGKILL");
    process.once("exit", exitDespiteNativeWork);
    void warmUpLocalRecognition();
    if (isStandby)
        await waitForPreviousVersion();
    warmUpLocalSpeech();
    void startOfficeServer({
        port,
        demoMode,
        callRecording,
        discordBotToken: process.env.DISCORD_BOT_TOKEN,
        discordGuildId: process.env.DISCORD_GUILD_ID,
        telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
        telegramAllowedChatIds: parseAllowedChatIds(process.env.ALLOWED_CHAT_IDS),
        vakhterHostId: process.env.VAKHTER_HOST_ID,
        vakhterAllowedUsers: vakhterAllowedUsers.length > 0 ? vakhterAllowedUsers : undefined,
        pollyTts,
        azureSpeech,
        tunnelSecret: process.env.T3_OFFICE_TUNNEL_SECRET,
        initialT3Url,
        initialT3Token,
        initialT3Name: process.env.T3_NAME,
        roomName: process.env.T3_OFFICE_ROOM ?? "T3 Office",
        stateFile,
        mcpToken: process.env.T3_OFFICE_MCP_TOKEN?.trim() || undefined,
    }).then((running) => {
        process.stdout.write(`[t3-office] server listening on http://0.0.0.0:${running.port}${demoMode ? " (demo host enabled)" : ""}${pollyTts ? ` (polly tts: ${pollyTts.region}, voice=${pollyTts.voice}, engine=${pollyTts.engine})` : ""}${azureSpeech ? ` (azure speech: ${azureSpeech.region}, voice=${azureSpeech.voice})` : ""}\n`);
        let publishedPhase = null;
        const publishActivity = () => {
            const phase = running.getActivityPhase();
            if (phase === publishedPhase)
                return;
            publishedPhase = phase;
            fs.writeFileSync(vakhterPhaseFile, phase);
        };
        publishActivity();
        const activityTimer = setInterval(publishActivity, ACTIVITY_PUBLISH_INTERVAL_MS);
        const hasVoiceLine = process.env[VOICE_LINE_SOCKET_ENV] !== undefined;
        let shuttingDown = false;
        const shutdown = (stayInVoiceChannel) => {
            if (shuttingDown)
                return;
            shuttingDown = true;
            clearInterval(activityTimer);
            setTimeout(exitDespiteNativeWork, 500).unref();
            void running.close({ stayInVoiceChannel }).finally(exitDespiteNativeWork);
        };
        process.once("SIGTERM", () => shutdown(hasVoiceLine));
        process.once("SIGINT", () => shutdown(hasVoiceLine));
        if (isStandby) {
            announceStarted(() => shutdown(true));
        }
    });
}
