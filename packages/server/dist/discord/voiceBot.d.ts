import type { DiscordVoiceBridge, DiscordVoiceBridgeConfig, VoiceParticipant } from "./adapter.ts";
import type { VakhterSession } from "./vakhterSession.ts";
export interface DictationSinkEntry {
    readonly onPcm16: (pcm16: Uint8Array) => void;
    readonly onEnded?: () => void;
}
export declare class PerSpeakerDictationRouter {
    #private;
    register(discordUserId: string, entry: DictationSinkEntry): () => void;
    has(discordUserId: string): boolean;
    routePcm48kStereo(discordUserId: string, pcm48kStereo: Uint8Array): boolean;
    clearAll(): void;
}
export interface VoiceStateParticipantLike {
    readonly id: string;
    readonly channelId: string | null;
    readonly member?: {
        readonly user?: {
            readonly bot?: boolean;
        } | null;
    } | null;
}
export declare function countHumansInVoiceChannel(voiceStates: Iterable<VoiceStateParticipantLike>, channelId: string, botUserId: string | null): number;
export declare class DiscordVakhterBot implements DiscordVoiceBridge {
    #private;
    constructor(config: DiscordVoiceBridgeConfig, session: VakhterSession);
    start(): Promise<void>;
    stop(): Promise<void>;
    playAudioStream(mp3Bytes: Uint8Array): Promise<void>;
    isSpeakerActive(discordUserId: string): boolean;
    isAnyoneTalking(): boolean;
    isConnected(): boolean;
    getChannelName(): string | null;
    getGuildIds(): string[];
    isUserInAnyBotGuild(discordUserId: string): boolean;
    getVoiceParticipants(): readonly VoiceParticipant[];
    isUserInVoiceChannel(discordUserId: string): boolean;
    startUserDictation(discordUserId: string, onPcm16: (pcm16: Uint8Array) => void, onEnded?: () => void): () => void;
    flushSpeakerUtterance(discordUserId: string): void;
    playInterruptiblePcm48kStereo(pcm: Uint8Array, signal: AbortSignal): Promise<number>;
}
