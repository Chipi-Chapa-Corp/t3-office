import type { Readable } from "node:stream";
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
    playEncodedAudio(bytes: Uint8Array, onStart?: () => void): Promise<void>;
    playPcm48kStereoStream?(stream: Readable, onStart?: () => void): Promise<void>;
    stopPlayback?(): void;
    playChime(kind: IntercomChimeKind): Promise<void>;
    startListeningKeepalive?(): void;
    stopListeningKeepalive?(): void;
}
