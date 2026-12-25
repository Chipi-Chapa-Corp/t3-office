import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { VoiceConnectionStatus } from "@discordjs/voice";
import { WebSocket } from "ws";
import { VOICE_LINE_PATH, decodeVoiceLineMessage, encodeVoiceLineMessage, } from "./voiceLine.js";
const RECONNECT_DELAY_MS = 200;
export class VoiceCall extends EventEmitter {
    guildId;
    speaking = new EventEmitter();
    #send;
    #packetsByUser = new Map();
    #preparedPacket = null;
    state = {
        status: VoiceConnectionStatus.Signalling,
        rejoinAttempts: 0,
        reason: null,
        closeCode: null,
    };
    constructor(guildId, send) {
        super();
        this.guildId = guildId;
        this.#send = send;
    }
    receive(event) {
        if (event.type === "state") {
            this.state = event.state;
            this.emit("state", event.state);
        }
        else if (event.type === "error") {
            this.emit("error", event.message);
        }
        else if (event.type === "speaking") {
            this.speaking.emit(event.speaking ? "start" : "end", event.userId);
        }
        else {
            this.#packetsByUser.get(event.userId)?.push(event.packet);
        }
    }
    async reaches(statuses, timeoutMs) {
        if (statuses.includes(this.state.status))
            return;
        await new Promise((resolve, reject) => {
            const settle = (finish) => {
                clearTimeout(timer);
                this.off("state", onState);
                finish();
            };
            const onState = ({ status }) => {
                if (statuses.includes(status))
                    settle(resolve);
                else if (status === VoiceConnectionStatus.Destroyed) {
                    settle(() => reject(new Error("The voice call has ended")));
                }
            };
            const timer = setTimeout(() => settle(() => reject(new Error(`The voice call is still ${this.state.status}`))), timeoutMs);
            this.on("state", onState);
        });
    }
    packetsOf(userId) {
        const packets = new Readable({ objectMode: true, read: () => undefined });
        this.#packetsByUser.set(userId, packets);
        packets.once("close", () => {
            if (this.#packetsByUser.get(userId) === packets)
                this.#packetsByUser.delete(userId);
        });
        return packets;
    }
    rejoin() {
        this.#send({ type: "rejoin" });
    }
    destroy() {
        this.#send({ type: "leave" });
    }
    subscribe(player) {
        player["subscribe"](this);
    }
    setSpeaking(speaking) {
        this.#send({ type: "speaking", speaking });
    }
    playOpusPacket(packet) {
        this.#send({ type: "packet", packet });
    }
    prepareAudioPacket(packet) {
        this.#preparedPacket = packet;
    }
    dispatchAudio() {
        if (this.#preparedPacket)
            this.playOpusPacket(this.#preparedPacket);
        this.#preparedPacket = null;
    }
    onSubscriptionRemoved() { }
}
export class VoiceLineClient {
    #socketPath;
    #onRestored;
    #socket = null;
    #reconnectTimer = null;
    #call = null;
    #callId = 0;
    #waiting = [];
    constructor(socketPath, onRestored) {
        this.#socketPath = socketPath;
        this.#onRestored = onRestored;
    }
    connect(isRestoring = false) {
        const socket = new WebSocket(`ws+unix:${this.#socketPath}:${VOICE_LINE_PATH}`);
        this.#socket = socket;
        socket.on("open", () => {
            for (const command of this.#waiting.splice(0))
                this.#send(command);
            if (isRestoring)
                this.#onRestored();
        });
        socket.on("message", (data) => {
            const event = decodeVoiceLineMessage(data);
            if (event.callId === this.#callId)
                this.#call?.receive(event);
        });
        socket.on("error", () => undefined);
        socket.on("close", () => {
            if (this.#socket !== socket)
                return;
            const losesCall = this.#call !== null && this.#waiting.length === 0;
            this.#reconnectTimer = setTimeout(() => this.connect(isRestoring || losesCall), RECONNECT_DELAY_MS);
            if (losesCall)
                this.#loseCall();
        });
    }
    join(guildId, channelId) {
        this.#callId += 1;
        const callId = this.#callId;
        const call = new VoiceCall(guildId, (command) => {
            if (this.#call !== call)
                return;
            if (command.type === "leave")
                this.#call = null;
            this.#send(command);
        });
        this.#call = call;
        this.#send({ type: "join", callId, guildId, channelId });
        return call;
    }
    close() {
        const socket = this.#socket;
        this.#socket = null;
        if (this.#reconnectTimer)
            clearTimeout(this.#reconnectTimer);
        socket?.close();
    }
    #loseCall() {
        const call = this.#call;
        this.#call = null;
        call?.receive({
            type: "state",
            callId: this.#callId,
            state: { ...call.state, status: VoiceConnectionStatus.Destroyed },
        });
    }
    #send(command) {
        if (this.#socket?.readyState === WebSocket.OPEN) {
            this.#socket.send(encodeVoiceLineMessage(command));
        }
        else if (command.type === "join") {
            this.#waiting = [command];
        }
        else if (command.type === "leave") {
            this.#waiting = [];
        }
    }
}
