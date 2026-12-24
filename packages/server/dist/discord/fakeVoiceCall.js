import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { NetworkingStatusCode, VoiceConnectionStatus } from "@discordjs/voice";
import prism from "prism-media";
const FRAME_MS = 20;
const FRAME_BYTES = 960 * 4;
const AUDIBLE_PEAK = 1_000;
export class FakeVoiceCall extends EventEmitter {
    heard = [];
    state = {
        status: VoiceConnectionStatus.Ready,
        networking: { state: { code: NetworkingStatusCode.Ready, connectionData: { timestamp: 0 } } },
    };
    joinConfig = { guildId: "guild", channelId: "channel" };
    rejoinAttempts = 0;
    receiver = {
        speaking: Object.assign(new EventEmitter(), { users: new Map() }),
        subscriptions: new Map(),
        subscribe: (userId) => {
            const packets = new Readable({ objectMode: true, read: () => undefined });
            this.receiver.subscriptions.set(userId, packets);
            return packets;
        },
    };
    #decoder = new prism.opus.Decoder({ rate: 48_000, channels: 2, frameSize: 960 });
    constructor() {
        super();
        this.#decoder.on("data", (pcm) => this.heard.push({ at: Date.now(), pcm }));
    }
    playOpusPacket(packet) {
        this.#decoder.write(packet);
    }
    setSpeaking() { }
    destroy() { }
    audibleSince(since) {
        return this.heard.filter(({ at, pcm }) => at >= since &&
            new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2).some((sample) => Math.abs(sample) > AUDIBLE_PEAK));
    }
    async talk(userId, pcm48kStereo) {
        const encoder = new prism.opus.Encoder({ rate: 48_000, channels: 2, frameSize: 960 });
        const packets = await Readable.from(Array.from({ length: Math.floor(pcm48kStereo.byteLength / FRAME_BYTES) }, (_, index) => Buffer.from(pcm48kStereo.subarray(index * FRAME_BYTES, (index + 1) * FRAME_BYTES))))
            .pipe(encoder)
            .toArray();
        this.receiver.speaking.emit("start", userId);
        const startedAt = Date.now();
        for (const [index, packet] of packets.entries()) {
            const waitMs = startedAt + index * FRAME_MS - Date.now();
            if (waitMs > 0)
                await new Promise((resolve) => setTimeout(resolve, waitMs));
            this.receiver.subscriptions.get(userId)?.push(packet);
        }
        this.receiver.speaking.emit("end", userId);
    }
}
export function fakeDiscordClient({ ChannelType, Events }, people, onGuildWrite = () => undefined) {
    const members = new Map([...people].map(([id, displayName]) => [id, { id, displayName, user: { username: displayName, bot: false } }]));
    const channel = {
        id: "channel",
        name: "Office",
        type: ChannelType.GuildVoice,
        isVoiceBased: () => true,
        send: async (text) => onGuildWrite(text),
    };
    const bot = {
        id: "bot",
        displayName: "T3 Office",
        nickname: null,
        setNickname: async (nickname) => onGuildWrite(nickname),
    };
    const guild = {
        id: "guild",
        channels: { cache: new Map([[channel.id, channel]]) },
        members: { cache: members, me: bot },
        voiceStates: {
            cache: new Map([
                ["bot", { id: "bot", channelId: channel.id, channel }],
                ...[...members].map(([id, member]) => [id, { id, channelId: channel.id, member }]),
            ]),
        },
        voiceAdapterCreator: () => undefined,
    };
    Object.assign(channel, { guild });
    return class extends EventEmitter {
        user = { id: "bot", tag: "Вахтёр#0001" };
        guilds = { cache: new Map([[guild.id, guild]]) };
        async login() {
            this.emit(Events.ClientReady, { user: this.user, application: { id: "app" }, guilds: this.guilds });
        }
        async destroy() { }
    };
}
