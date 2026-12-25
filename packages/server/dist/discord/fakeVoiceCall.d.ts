import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { NetworkingStatusCode, VoiceConnectionStatus } from "@discordjs/voice";
import type * as DiscordJs from "discord.js";
export interface HeardFrame {
    readonly at: number;
    readonly pcm: Buffer;
}
export declare class FakeVoiceCall extends EventEmitter {
    #private;
    readonly heard: HeardFrame[];
    readonly state: {
        status: VoiceConnectionStatus;
        networking: {
            state: {
                code: NetworkingStatusCode;
                connectionData: {
                    timestamp: number;
                };
            };
        };
    };
    readonly joinConfig: {
        guildId: string;
        channelId: string;
    };
    readonly rejoinAttempts = 0;
    readonly receiver: {
        speaking: EventEmitter<[never]> & {
            users: Map<string, number>;
        };
        subscriptions: Map<string, Readable>;
        subscribe: (userId: string) => Readable;
    };
    constructor();
    playOpusPacket(packet: Buffer): void;
    setSpeaking(): void;
    destroy(): void;
    audibleSince(since: number): readonly HeardFrame[];
    talk(userId: string, pcm48kStereo: Uint8Array): Promise<void>;
}
export declare function fakeDiscordClient({ ChannelType, Events }: typeof DiscordJs, people: ReadonlyMap<string, string>, onGuildWrite?: (write: string) => void): new () => EventEmitter;
