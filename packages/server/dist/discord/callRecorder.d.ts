import type { VakhterPhase } from "@t3-office/protocol";
export type UtteranceOutcome = "wake" | "recall" | "append" | "continuation" | "submit" | "cancel" | "ignore" | "echo" | "too_short" | "too_quiet" | "stt_empty" | "stt_noise" | "stt_failed" | "disconnected";
export interface RecordedAudio {
    readonly speakerId: string;
    readonly speakerName: string;
    readonly pcm16: Uint8Array;
    readonly startedAt: number;
    readonly speechEndedAt: number;
}
export interface UtteranceDecision {
    readonly outcome: UtteranceOutcome;
    readonly turnId: string | null;
    readonly text: string | null;
    readonly phase: VakhterPhase;
    readonly endpointMs: number;
    readonly sttMs: number | null;
}
export interface UtteranceRecord extends UtteranceDecision {
    readonly id: string;
    readonly speakerId: string;
    readonly speakerName: string;
    readonly startedAt: number;
    readonly speechEndedAt: number;
    readonly rms: number;
}
export interface TurnRecord {
    readonly id: string;
    readonly at: number;
    readonly outcome: "answered" | "steered" | "failed";
    readonly steeredInto: string | null;
    readonly speechToSubmitMs: number;
    readonly submitToSentMs: number | null;
    readonly sentToFirstTextMs: number | null;
    readonly firstTextToAudioMs: number | null;
    readonly totalMs: number | null;
}
export interface CallRecorderOptions {
    readonly directory: string;
    readonly retentionDays: number;
    readonly maxBytes: number;
}
export declare const CALL_RECORDINGS_DIRECTORY = "vakhter-recordings";
export declare const UTTERANCES_FILE = "utterances.jsonl";
export declare const TURNS_FILE = "turns.jsonl";
export declare function listRecordedDays(directory: string): Promise<string[]>;
export declare function readRecords<T>(file: string): Promise<T[]>;
export declare class CallRecorder {
    #private;
    constructor(options: CallRecorderOptions);
    get isEnabled(): boolean;
    setEnabled(enabled: boolean): void;
    includeSpeaker(speakerId: string): void;
    skipSpeaker(speakerId: string): Promise<void>;
    recordUtterance(audio: RecordedAudio, decision: UtteranceDecision): void;
    recordTurn(turn: Omit<TurnRecord, "at">): void;
    dispose(): Promise<void>;
}
