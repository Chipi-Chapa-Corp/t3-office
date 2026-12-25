import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import dgram from "node:dgram";
import http from "node:http";
import https from "node:https";
import { WebSocketServer } from "ws";
export const GUILD_ID = "200000000000000001";
export const CHANNEL_ID = "300000000000000001";
const BOT_ID = "100000000000000001";
const HUMAN_ID = "100000000000000002";
const SSRC = 1;
const DISCOVERY_RESPONSE = 2;
const RTP_HEADER_BYTES = 12;
const RTP_VERSION_BYTE = 0x80;
const bot = { id: BOT_ID, username: "vakhter", discriminator: "0000", avatar: null, bot: true };
const human = { id: HUMAN_ID, username: "human", discriminator: "0", avatar: null };
const member = (user) => ({ user, roles: [], joined_at: "2026-01-01T00:00:00Z", deaf: false, mute: false, flags: 0 });
const voiceState = (user, sessionId, channelId) => ({
    guild_id: GUILD_ID,
    user_id: user.id,
    channel_id: channelId,
    session_id: sessionId,
    member: member(user),
    deaf: false,
    mute: false,
    self_deaf: false,
    self_mute: false,
    self_video: false,
    suppress: false,
    request_to_speak_timestamp: null,
});
function readVoicePacket(message, key) {
    const nonce = Buffer.concat([message.subarray(-4), Buffer.alloc(8)]);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAAD(message.subarray(0, RTP_HEADER_BYTES));
    decipher.setAuthTag(message.subarray(-20, -4));
    return {
        at: performance.now(),
        sequence: message.readUInt16BE(2),
        timestamp: message.readUInt32BE(4),
        opus: Buffer.concat([decipher.update(message.subarray(RTP_HEADER_BYTES, -20)), decipher.final()]),
    };
}
function listen(server) {
    return new Promise((resolve) => {
        server.listen(0, "127.0.0.1", () => resolve(server.address().port));
    });
}
function selfSignedCertificate() {
    const pem = execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-subj", "/CN=voice", "-keyout", "-", "-out", "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return { key: pem, cert: pem };
}
export async function startFakeDiscord(isBotInCall) {
    const callEvents = [];
    const heard = [];
    const secretKey = crypto.randomBytes(32);
    let botCall = isBotInCall
        ? { gateway: null, sessionId: "voice-before-the-test" }
        : null;
    let isHumanInCall = true;
    const udp = dgram.createSocket("udp4");
    udp.on("message", (message, sender) => {
        if (message[0] === RTP_VERSION_BYTE) {
            heard.push(readVoicePacket(message, secretKey));
            return;
        }
        if (message.length !== 74 || message.readUInt16BE(0) !== 1)
            return;
        const response = Buffer.from(message);
        response.writeUInt16BE(DISCOVERY_RESPONSE, 0);
        response.write(sender.address, 8);
        response.writeUInt16BE(sender.port, 72);
        udp.send(response, sender.port, sender.address);
    });
    await new Promise((resolve) => udp.bind(0, "127.0.0.1", resolve));
    const voiceServer = https.createServer(selfSignedCertificate());
    const voiceGateway = new WebSocketServer({ server: voiceServer });
    voiceGateway.on("connection", (socket) => {
        const send = (op, d) => socket.send(JSON.stringify({ op, d }));
        send(8, { heartbeat_interval: 10_000 });
        socket.on("message", (raw) => {
            const { op, d } = JSON.parse(String(raw));
            if (op === 0) {
                callEvents.push("voice connected");
                send(2, { ssrc: SSRC, ip: "127.0.0.1", port: udp.address().port, modes: ["aead_aes256_gcm_rtpsize"] });
            }
            if (op === 1) {
                send(4, { mode: "aead_aes256_gcm_rtpsize", secret_key: [...secretKey], dave_protocol_version: 0 });
            }
            if (op === 3)
                send(6, { t: d.t });
        });
        socket.on("close", () => callEvents.push("voice disconnected"));
    });
    const voicePort = await listen(voiceServer);
    const server = http.createServer((req, res) => {
        res.setHeader("Content-Type", "application/json");
        if (req.url.includes("/interactions/")) {
            res.statusCode = 404;
            res.end(JSON.stringify({ code: 10062, message: "Unknown interaction" }));
            return;
        }
        res.end(JSON.stringify(req.url.includes("/gateway/bot")
            ? {
                url: `ws://127.0.0.1:${port}`,
                shards: 1,
                session_start_limit: { total: 1000, remaining: 1000, reset_after: 0, max_concurrency: 1 },
            }
            : []));
    });
    const gateway = new WebSocketServer({ server });
    let sequence = 0;
    const dispatch = (socket, t, d) => socket.send(JSON.stringify({ op: 0, s: ++sequence, t, d }));
    const broadcast = (t, d) => {
        for (const socket of gateway.clients)
            dispatch(socket, t, d);
    };
    gateway.on("connection", (socket) => {
        const sessionId = crypto.randomUUID();
        socket.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 45_000 } }));
        socket.on("message", (raw) => {
            const packet = JSON.parse(String(raw));
            if (packet.op === 1)
                socket.send(JSON.stringify({ op: 11 }));
            if (packet.op === 2) {
                dispatch(socket, "READY", {
                    v: 10,
                    user: bot,
                    guilds: [{ id: GUILD_ID, unavailable: true }],
                    session_id: sessionId,
                    resume_gateway_url: `ws://127.0.0.1:${port}`,
                    application: { id: BOT_ID, flags: 0 },
                });
                dispatch(socket, "GUILD_CREATE", {
                    id: GUILD_ID,
                    name: "guild",
                    owner_id: HUMAN_ID,
                    roles: [{ id: GUILD_ID, name: "@everyone", permissions: "0", position: 0, color: 0, hoist: false, managed: false, mentionable: false, flags: 0 }],
                    emojis: [],
                    stickers: [],
                    features: [],
                    channels: [{ id: CHANNEL_ID, type: 2, name: "voice", position: 0, permission_overwrites: [], bitrate: 64_000, user_limit: 0 }],
                    members: [member(bot), member(human)],
                    voice_states: [
                        ...(botCall ? [voiceState(bot, botCall.sessionId, CHANNEL_ID)] : []),
                        ...(isHumanInCall ? [voiceState(human, "voice-human", CHANNEL_ID)] : []),
                    ],
                    presences: [],
                    threads: [],
                    stage_instances: [],
                    guild_scheduled_events: [],
                    soundboard_sounds: [],
                    member_count: 2,
                    joined_at: "2026-01-01T00:00:00Z",
                });
            }
            if (packet.op === 4) {
                const { channel_id: channelId } = packet.d;
                if (!channelId)
                    callEvents.push("bot left");
                else if (botCall?.gateway !== socket) {
                    callEvents.push("bot joined");
                    if (botCall)
                        for (const call of voiceGateway.clients)
                            call.close(4014);
                }
                botCall = channelId ? { gateway: socket, sessionId } : null;
                broadcast("VOICE_STATE_UPDATE", voiceState(bot, sessionId, channelId));
                if (channelId) {
                    dispatch(socket, "VOICE_SERVER_UPDATE", {
                        token: "voice-token",
                        guild_id: GUILD_ID,
                        endpoint: `127.0.0.1:${voicePort}`,
                    });
                }
            }
        });
    });
    const port = await listen(server);
    return {
        api: `http://127.0.0.1:${port}/api`,
        callEvents,
        heard,
        voicePackets: () => heard.length,
        hangUpEveryone() {
            isHumanInCall = false;
            broadcast("VOICE_STATE_UPDATE", voiceState(human, "voice-human", null));
        },
        command(name, subcommand) {
            broadcast("INTERACTION_CREATE", {
                id: "400000000000000001",
                application_id: BOT_ID,
                type: 2,
                token: "token",
                version: 1,
                guild_id: GUILD_ID,
                channel_id: CHANNEL_ID,
                member: { ...member(human), permissions: "0" },
                entitlements: [],
                authorizing_integration_owners: {},
                data: { id: "500000000000000001", type: 1, name, options: [{ type: 1, name: subcommand, options: [] }] },
            });
        },
        close() {
            for (const socket of [...gateway.clients, ...voiceGateway.clients])
                socket.terminate();
            server.closeAllConnections();
            server.close();
            voiceServer.close();
            udp.close();
        },
    };
}
