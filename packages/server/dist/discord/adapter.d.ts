import type { Readable } from "node:stream";
import type { VoiceAudioIngress } from "@t3-office/protocol";
import type { IntercomChimeKind } from "./audioPcm.ts";
import type { CallRecorder } from "./callRecorder.ts";
export interface VoiceParticipant {
    readonly userId: string;
    readonly displayName: string;
}
export interface VoicePresenceEvent {
    readonly type: "joined" | "left" | "sync";
    readonly userId?: string;
    readonly displayName?: string;
    readonly participants: readonly VoiceParticipant[];
}
export interface DiscordVoiceBridgeConfig {
    readonly botToken: string;
    readonly clientId?: string;
    readonly guildId?: string;
    readonly preferredHostId?: string;
    readonly allowedUserIds?: readonly string[];
    readonly voiceStateFile?: string;
    readonly recorder: CallRecorder | null;
    readonly onVoice: (discordUserId: string, pcm16: Uint8Array) => void;
    readonly onVoicePresenceChange?: (event: VoicePresenceEvent) => void;
}
export interface DiscordVoiceOutput {
    playEncodedAudio(bytes: Uint8Array, mimeType: string, onStart?: () => void): Promise<void>;
    playPcm48kStereoStream?(stream: Readable, onStart?: () => void): Promise<void>;
    stopPlayback?(): void;
    playChime(kind: IntercomChimeKind): Promise<void>;
    stopPlayback?(): void;
    startListeningKeepalive?(): void;
    stopListeningKeepalive?(): void;
}
export interface DiscordVoiceBridge {
    start(ingress?: VoiceAudioIngress): Promise<void>;
    stop(): Promise<void>;
    playAudioStream(mp3Bytes: Uint8Array): Promise<void>;
    isSpeakerActive(discordUserId: string): boolean;
    isConnected(): boolean;
    getChannelName(): string | null;
    getVoiceParticipants(): readonly VoiceParticipant[];
    isUserInVoiceChannel(discordUserId: string): boolean;
    startUserDictation(discordUserId: string, onPcm16: (pcm16: Uint8Array) => void, onEnded?: () => void): () => void;
}
