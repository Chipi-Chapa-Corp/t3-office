import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { VoiceConnectionStatus, type AudioPlayer } from "@discordjs/voice";
import type * as DiscordJs from "discord.js";
import prism from "prism-media";

const FRAME_MS = 20;
const FRAME_BYTES = 960 * 4;
const AUDIBLE_PEAK = 1_000;

export interface HeardFrame {
  readonly at: number;
  readonly pcm: Buffer;
}

export class FakeVoiceCall extends EventEmitter {
  readonly heard: HeardFrame[] = [];
  readonly state = { status: VoiceConnectionStatus.Ready };
  readonly joinConfig = { guildId: "guild", channelId: "channel" };
  readonly rejoinAttempts = 0;
  readonly receiver = {
    speaking: new EventEmitter(),
    subscriptions: new Map<string, Readable>(),
    subscribe: (userId: string) => {
      const packets = new Readable({ objectMode: true, read: () => undefined });
      this.receiver.subscriptions.set(userId, packets);
      return packets;
    },
  };
  readonly #decoder = new prism.opus.Decoder({ rate: 48_000, channels: 2, frameSize: 960 });
  #packet: Buffer | null = null;

  constructor() {
    super();
    this.#decoder.on("data", (pcm: Buffer) => this.heard.push({ at: Date.now(), pcm }));
  }

  subscribe(player: AudioPlayer): unknown {
    return player["subscribe"](this as never);
  }

  prepareAudioPacket(packet: Buffer): Buffer {
    this.#packet = packet;
    return packet;
  }

  dispatchAudio(): boolean {
    if (!this.#packet) return false;
    this.#decoder.write(this.#packet);
    this.#packet = null;
    return true;
  }

  playOpusPacket(): void {}
  setSpeaking(): void {}
  onSubscriptionRemoved(): void {}
  destroy(): void {}

  audibleSince(since: number): readonly HeardFrame[] {
    return this.heard.filter(
      ({ at, pcm }) =>
        at >= since &&
        new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2).some(
          (sample) => Math.abs(sample) > AUDIBLE_PEAK,
        ),
    );
  }

  async talk(userId: string, pcm48kStereo: Uint8Array): Promise<void> {
    const encoder = new prism.opus.Encoder({ rate: 48_000, channels: 2, frameSize: 960 });
    const packets: Buffer[] = await Readable.from(
      Array.from({ length: Math.floor(pcm48kStereo.byteLength / FRAME_BYTES) }, (_, index) =>
        Buffer.from(pcm48kStereo.subarray(index * FRAME_BYTES, (index + 1) * FRAME_BYTES)),
      ),
    )
      .pipe(encoder)
      .toArray();
    this.receiver.speaking.emit("start", userId);
    const startedAt = Date.now();
    for (const [index, packet] of packets.entries()) {
      const waitMs = startedAt + index * FRAME_MS - Date.now();
      if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
      this.receiver.subscriptions.get(userId)?.push(packet);
    }
    this.receiver.speaking.emit("end", userId);
  }
}

export function fakeDiscordClient(
  { ChannelType, Events }: typeof DiscordJs,
  people: ReadonlyMap<string, string>,
  onGuildWrite: (write: string) => void = () => undefined,
): new () => EventEmitter {
  const members = new Map(
    [...people].map(([id, displayName]) => [id, { id, displayName, user: { username: displayName, bot: false } }]),
  );
  const channel = {
    id: "channel",
    name: "Office",
    type: ChannelType.GuildVoice,
    isVoiceBased: () => true,
    send: async (text: string) => onGuildWrite(text),
  };
  const bot = {
    id: "bot",
    displayName: "T3 Office",
    nickname: null,
    setNickname: async (nickname: string) => onGuildWrite(nickname),
  };
  const guild = {
    id: "guild",
    channels: { cache: new Map([[channel.id, channel]]) },
    members: { cache: members, me: bot },
    voiceStates: {
      cache: new Map<string, unknown>([
        ["bot", { id: "bot", channelId: channel.id, channel }],
        ...[...members].map(([id, member]) => [id, { id, channelId: channel.id, member }] as const),
      ]),
    },
    voiceAdapterCreator: () => undefined,
  };
  Object.assign(channel, { guild });
  return class extends EventEmitter {
    readonly user = { id: "bot", tag: "Вахтёр#0001" };
    readonly guilds = { cache: new Map([[guild.id, guild]]) };

    async login(): Promise<void> {
      this.emit(Events.ClientReady, { user: this.user, application: { id: "app" }, guilds: this.guilds });
    }

    async destroy(): Promise<void> {}
  };
}
