export declare function vakhterThreadTitle(ownerName: string): string;
export declare function isVakhterThreadTitle(title: string): boolean;
export declare function isTrivialFillerPayload(text: string): boolean;
export declare function hasWakeHotword(text: string): boolean;
export declare function isBargeInCancel(text: string): boolean;
export declare function mentionsWakeLikeWord(text: string): boolean;
export declare function hideOrdinaryWords(text: string): string;
export declare function isSttHallucination(text: string): boolean;
export declare function isEchoOf(text: string, spoken: string): boolean;
export declare function soundsUnfinished(text: string): boolean;
export declare function findCommandEnding(text: string): "send" | "cancel" | null;
export interface UtteranceEntry {
    readonly speakerId: string;
    readonly speakerName: string;
    readonly text: string;
    readonly timestamp: number;
}
export type HotwordTransition = {
    readonly action: "ignore";
} | {
    readonly action: "wake";
    readonly transcript: string;
} | {
    readonly action: "append";
    readonly transcript: string;
} | {
    readonly action: "recall";
} | {
    readonly action: "cancel";
} | {
    readonly action: "submit";
    readonly prompt: string;
    readonly displayCommand: string;
};
export declare class VakhterHotwordAccumulator {
    #private;
    get isListening(): boolean;
    get activeTranscript(): string;
    reset(): void;
    startListening(): void;
    forceSubmit(): {
        readonly prompt: string;
        readonly displayCommand: string;
    } | null;
    ingest(input: {
        readonly speakerId: string;
        readonly speakerName: string;
        readonly text: string;
        readonly wholeCommand?: string | null;
        readonly timestamp: number;
    }): HotwordTransition;
}
