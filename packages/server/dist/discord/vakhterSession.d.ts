import { type T3HostSummary, type T3Message, type T3ThreadSummary, type UploadAttachmentInput, type VakhterStatus } from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
import type { DiscordVoiceOutput } from "./adapter.ts";
import { type AzureSpeechConfig } from "./azureSpeech.ts";
import type { CallRecorder } from "./callRecorder.ts";
import { type PollyTtsConfig } from "./pollyTts.ts";
export declare const VAKHTER_SYSTEM_INSTRUCTIONS: string;
export interface VakhterThreadRef {
    readonly hostId: string;
    readonly threadId: string;
    readonly ownerName: string;
}
export type VakhterSpeakResult = {
    readonly ok: true;
    readonly channelName: string | null;
    readonly spokenText: string;
} | {
    readonly ok: false;
    readonly reason: "not_in_call" | "empty_text" | "tts_error";
    readonly error?: string;
};
type CallLog = Pick<CallRecorder, "recordUtterance" | "recordTurn">;
export interface VakhterHostProvider {
    getHostSummaries(): T3HostSummary[];
    getAdapter(hostId: string): T3HostAdapter | null;
    getAllRawThreads?(): T3ThreadSummary[];
    isHostOwner?(hostId: string, userId: string, name: string): boolean;
}
export interface VakhterSessionOptions {
    readonly enabled: boolean;
    readonly hosts: VakhterHostProvider;
    readonly threadsFile?: string | null;
    readonly preferredHostId?: string | null;
    readonly allowedUserIds?: readonly string[];
    readonly listenTimeoutMs?: number;
    readonly payloadSubmitTimeoutMs?: number;
    readonly pollIntervalMs?: number;
    readonly turnTimeoutMs?: number;
    readonly quietWindowMs?: number;
    readonly maxWaitForQuietMs?: number;
    readonly transcribeSpeech?: (pcm16: Uint8Array) => Promise<string>;
    readonly transcribeTerms?: (pcm16: Uint8Array, signal: AbortSignal) => Promise<string>;
    readonly fallbackSynthesizeSpeech?: (text: string) => Promise<{
        mimeType: string;
        bytes: Uint8Array;
    } | null>;
    readonly pollyTts?: PollyTtsConfig | null;
    readonly azureSpeech?: AzureSpeechConfig | null;
    readonly recorder?: CallLog | null;
    readonly isAgentVoice?: (heardAt: number, text: string) => boolean;
    readonly onStatusChange?: (status: VakhterStatus) => void;
}
export interface SpeakerUtterance {
    readonly speakerId: string;
    readonly speakerName: string;
    readonly pcm16: Uint8Array;
    readonly startedAt: number;
    readonly speechEndedAt: number;
}
interface Speaker {
    readonly userId: string;
    readonly displayName: string;
}
export declare class VakhterSession {
    #private;
    constructor(options: VakhterSessionOptions);
    getStatus(): VakhterStatus;
    isConnected(): boolean;
    isSpeaking(): boolean;
    speakText(rawText: string): Promise<VakhterSpeakResult>;
    getVakhterThreads(): readonly VakhterThreadRef[];
    chatMessages(hostId: string, threadId: string, messages: readonly T3Message[]): readonly T3Message[];
    getActiveSpeaker(hostId?: string): Speaker | null;
    toggleManualListening(speakerId: string, speakerName: string, flushUserAudio?: () => void): Promise<"started" | "submitted" | "cancelled" | "busy" | "unavailable">;
    attachChannel(options: {
        readonly guildId: string;
        readonly channelName: string;
        readonly output: DiscordVoiceOutput;
    }): void;
    setRecording(recording: boolean): void;
    updateChannelName(channelName: string): void;
    detachChannel(): void;
    resetThread(): Promise<void>;
    sendTextCommand(senderName: string, text: string, senderUserId?: string, attachments?: readonly UploadAttachmentInput[]): Promise<{
        hostId: string;
        threadId: string;
    }>;
    dispose(): void;
    setAudioBuffering(speakerId: string, speakerName: string, buffering: boolean): void;
    setSpeakerActive(speakerId: string, speakerName: string, active: boolean): void;
    probeEarlyBargeIn(speakerId: string, speakerName: string, pcm16: Uint8Array): Promise<boolean>;
    enqueueUtterance(utterance: SpeakerUtterance): void;
    synthesizeAgentSpeech(hostId: string, text: string): Promise<Uint8Array>;
}
export {};
