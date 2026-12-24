import { type TurnRecord, type UtteranceOutcome, type UtteranceRecord } from "./callRecorder.ts";
export interface SuspectedMiss {
    readonly utterance: UtteranceRecord;
    readonly reason: string;
}
export interface ReplayUtterance {
    readonly speaker: string;
    readonly startMs: number;
    readonly endMs: number;
    readonly endpointMs: number;
    readonly sttMs: number;
    readonly text: string | null;
    readonly outcome: UtteranceOutcome;
}
export interface ReplayCase {
    readonly name: string;
    readonly utterances: readonly ReplayUtterance[];
}
export interface Percentiles {
    readonly count: number;
    readonly p50: number;
    readonly p90: number;
    readonly max: number;
}
export interface CallReport {
    readonly outcomes: Readonly<Partial<Record<UtteranceOutcome, number>>>;
    readonly stages: Readonly<Record<string, Percentiles | null>>;
    readonly misses: readonly SuspectedMiss[];
    readonly slowTurns: readonly TurnRecord[];
}
export declare function analyzeCall(utterances: readonly UtteranceRecord[], turns: readonly TurnRecord[]): CallReport;
export declare function toReplayCase(id: string, utterances: readonly UtteranceRecord[]): ReplayCase;
