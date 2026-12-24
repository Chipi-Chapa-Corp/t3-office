import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { VoiceConnectionStatus, type AudioPlayer } from "@discordjs/voice";
import { type VoiceLineCommand, type VoiceLineEvent, type VoiceLineState } from "./voiceLine.ts";
interface VoiceCallEvents {
    readonly state: [VoiceLineState];
    readonly error: [string];
}
export declare class VoiceCall extends EventEmitter<VoiceCallEvents> {
    #private;
    readonly guildId: string;
    readonly speaking: EventEmitter<{
        start: [string];
        end: [string];
    }>;
    state: VoiceLineState;
    constructor(guildId: string, send: (command: VoiceLineCommand) => void);
    receive(event: VoiceLineEvent): void;
    reaches(statuses: readonly VoiceConnectionStatus[], timeoutMs: number): Promise<void>;
    packetsOf(userId: string): Readable;
    rejoin(): void;
    destroy(): void;
    subscribe(player: AudioPlayer): void;
    setSpeaking(speaking: boolean): void;
    playOpusPacket(packet: Buffer): void;
    prepareAudioPacket(packet: Buffer): void;
    dispatchAudio(): void;
    onSubscriptionRemoved(): void;
}
export declare class VoiceLineClient {
    #private;
    constructor(socketPath: string, onRestored: () => void);
    connect(isRestoring?: boolean): void;
    join(guildId: string, channelId: string): VoiceCall;
    close(): void;
}
export {};
