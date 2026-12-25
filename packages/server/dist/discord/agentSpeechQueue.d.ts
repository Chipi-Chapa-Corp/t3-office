import type { AgentSpeaker, AgentSpeechState } from "@t3-office/protocol";
export declare const MAX_PHRASE_LENGTH = 200;
export declare const MAX_WAITING_PHRASES = 6;
export declare const MIN_PHRASE_INTERVAL_MS = 60000;
export declare const PHRASE_TTL_MS = 120000;
export declare const FRESH_AFTER_PAUSE_MS = 30000;
export declare const QUIET_BEFORE_SPEECH_MS = 1200;
export interface SpeechCall {
    isConnected(): boolean;
    isFloorFree(): boolean;
    play(pcm48kStereo: Uint8Array, signal: AbortSignal): Promise<number>;
}
export interface AgentSpeechQueueOptions {
    readonly settingsFile: string | null;
    readonly call: SpeechCall;
    readonly findSpeakingAgent: (hostId: string, threadId: string) => AgentSpeaker | null;
    readonly synthesize: (hostId: string, text: string) => Promise<Uint8Array>;
    readonly onChange: (state: AgentSpeechState) => void;
}
export type SpeechRefusal = "disabled" | "no_room" | "no_call" | "empty" | "too_long" | "too_often" | "queue_full";
export type SayResult = {
    readonly status: "queued" | "paused";
} | {
    readonly status: SpeechRefusal;
    readonly retryAfterSeconds?: number;
};
export declare class AgentSpeechQueue {
    #private;
    constructor(options: AgentSpeechQueueOptions);
    getState(): AgentSpeechState;
    isAllowed(hostId: string): boolean;
    get isEnabled(): boolean;
    setAllowed(hostId: string, allowed: boolean): void;
    setPaused(paused: boolean): {
        readonly droppedAsStale: number;
    };
    say(hostId: string, threadId: string, rawText: string): SayResult;
    isOwnVoice(heardAt: number, text: string): boolean;
    dispose(): void;
}
