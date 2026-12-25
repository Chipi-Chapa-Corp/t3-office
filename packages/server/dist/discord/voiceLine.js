import fs from "node:fs";
import http from "node:http";
import v8 from "node:v8";
import { EndBehaviorType, NetworkingStatusCode, VoiceConnectionStatus, joinVoiceChannel, } from "@discordjs/voice";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { WebSocketServer } from "ws";
export const VOICE_LINE_PATH = "/v1";
const RESUBSCRIBE_DELAY_MS = 80;
const FRAME_MS = 20;
const RTP_TICKS_PER_MS = 48;
const RTP_TIMESTAMPS = 2 ** 32;
export function encodeVoiceLineMessage(message) {
    return v8.serialize(message);
}
export function decodeVoiceLineMessage(data) {
    return v8.deserialize(data);
}
export async function startVoiceLine(options) {
    let login = null;
    let connection = null;
    let office = null;
    let isRetiring = false;
    let isSilent = true;
    let lastPacketAt = performance.now();
    const send = (event) => {
        if (office)
            office.socket.send(encodeVoiceLineMessage({ ...event, callId: office.callId }));
    };
    const logIn = () => {
        login ??= new Promise((resolve, reject) => {
            const client = new Client({
                intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
            });
            client.once(Events.ClientReady, () => resolve(client));
            client.login(options.botToken).catch(reject);
        }).catch((error) => {
            login = null;
            throw error;
        });
        return login;
    };
    const sendState = (call, state = call.state) => {
        const isDisconnected = state.status === VoiceConnectionStatus.Disconnected;
        send({
            type: "state",
            state: {
                status: state.status,
                rejoinAttempts: call.rejoinAttempts,
                reason: isDisconnected ? state.reason : null,
                closeCode: isDisconnected && "closeCode" in state ? state.closeCode : null,
            },
        });
    };
    const listen = (call, userId) => {
        if (connection !== call || call.receiver.subscriptions.has(userId))
            return;
        const packets = call.receiver.subscribe(userId, { end: { behavior: EndBehaviorType.Manual } });
        packets.on("data", (packet) => send({ type: "packet", userId, packet }));
        packets.on("error", ({ message }) => send({ type: "error", message }));
        packets.once("close", () => setTimeout(() => listen(call, userId), RESUBSCRIBE_DELAY_MS));
    };
    const play = (call, packet) => {
        const now = performance.now();
        if (isSilent && call.state.status === VoiceConnectionStatus.Ready) {
            const { state } = call.state.networking;
            if (state.code === NetworkingStatusCode.Ready) {
                const silentMs = Math.max(0, now - lastPacketAt - FRAME_MS);
                state.connectionData.timestamp =
                    (state.connectionData.timestamp + Math.round(silentMs * RTP_TICKS_PER_MS)) % RTP_TIMESTAMPS;
            }
        }
        isSilent = false;
        lastPacketAt = now;
        call.playOpusPacket(packet);
    };
    const setSpeaking = (speaking) => {
        if (!speaking)
            isSilent = true;
        connection?.setSpeaking(speaking);
    };
    const hangUp = () => {
        const call = connection;
        connection = null;
        if (call && call.state.status !== VoiceConnectionStatus.Destroyed)
            call.destroy();
        if (isRetiring)
            void stop();
    };
    const dial = (guild, channelId) => {
        const call = joinVoiceChannel({
            channelId,
            guildId: guild.id,
            adapterCreator: guild.voiceAdapterCreator,
            selfDeaf: false,
            selfMute: false,
            daveEncryption: true,
        });
        connection = call;
        call.on("stateChange", (_previous, state) => {
            if (connection === call)
                sendState(call, state);
        });
        call.on("error", ({ message }) => send({ type: "error", message }));
        call.receiver.speaking.on("start", (userId) => {
            listen(call, userId);
            send({ type: "speaking", userId, speaking: true });
        });
        call.receiver.speaking.on("end", (userId) => send({ type: "speaking", userId, speaking: false }));
        return call;
    };
    const join = async (guildId, channelId) => {
        const joining = office;
        const client = await logIn();
        if (office !== joining)
            return;
        const isSameCall = connection?.joinConfig.guildId === guildId && connection.joinConfig.channelId === channelId;
        if (!isSameCall)
            hangUp();
        const call = connection ?? dial(client.guilds.cache.get(guildId), channelId);
        if (call.state.status === VoiceConnectionStatus.Disconnected)
            call.rejoin();
        sendState(call);
        for (const userId of call.receiver.speaking.users.keys()) {
            send({ type: "speaking", userId, speaking: true });
        }
    };
    const obey = (socket, command) => {
        if (command.type === "join") {
            office = { socket, callId: command.callId };
            join(command.guildId, command.channelId).catch((error) => {
                send({ type: "error", message: error instanceof Error ? error.message : String(error) });
            });
            return;
        }
        if (office?.socket !== socket)
            return;
        if (command.type === "leave") {
            office = null;
            hangUp();
        }
        else if (command.type === "rejoin") {
            connection?.rejoin();
        }
        else if (command.type === "speaking") {
            setSpeaking(command.speaking);
        }
        else if (connection) {
            play(connection, command.packet);
        }
    };
    const server = http.createServer();
    const offices = new WebSocketServer({ server });
    offices.on("connection", (socket, request) => {
        if (request.url !== VOICE_LINE_PATH) {
            void stop();
            return;
        }
        socket.on("message", (data) => obey(socket, decodeVoiceLineMessage(data)));
        socket.on("close", () => {
            if (office?.socket !== socket)
                return;
            office = null;
            setSpeaking(false);
        });
    });
    let stopped = null;
    const stop = () => {
        stopped ??= (async () => {
            isRetiring = false;
            hangUp();
            for (const socket of offices.clients)
                socket.terminate();
            server.close();
            fs.rmSync(options.socketPath, { force: true });
            const client = await login?.catch(() => null);
            await client?.destroy();
            options.onStopped?.();
        })();
        return stopped;
    };
    fs.rmSync(options.socketPath, { force: true });
    await new Promise((resolve) => server.listen(options.socketPath, resolve));
    return {
        retire() {
            isRetiring = true;
            if (!connection)
                void stop();
        },
        stop,
    };
}
