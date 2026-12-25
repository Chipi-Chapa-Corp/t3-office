import type { T3HostSummary, T3Message } from "@t3-office/protocol";
import type { UtteranceDecision } from "./callRecorder.ts";
import { VakhterSession } from "./vakhterSession.ts";
export interface AgentStep {
    readonly afterMs: number;
    readonly says?: string;
    readonly finishes?: boolean;
}
export interface SpokenPhrase {
    readonly speaker: string;
    readonly text: string | null;
    readonly wholeCommand?: string;
    readonly terms?: string;
    readonly termsMs?: number;
    readonly speechMs: number;
    readonly sttMs: number;
    readonly endpointMs?: number;
}
export interface SentCommand {
    readonly how: "launch" | "new turn" | "steer";
    readonly text: string;
    readonly at: number;
}
export declare function loudPcm16(durationMs: number): Uint8Array;
export declare function summaryOf(owner: string, more?: Partial<T3HostSummary>): T3HostSummary;
export declare function makeMessage(id: string, text: string, role?: "user" | "assistant"): T3Message;
export declare function hear(session: VakhterSession, speakerId: string, speakerName: string, startedAt: number, pcm16?: Uint8Array<ArrayBufferLike>): void;
export declare function simulateCall(owner: string, turns: readonly (readonly AgentStep[])[]): {
    session: VakhterSession;
    adapter: {
        id: string;
        name: string;
        ownerName: string;
        mode: string;
        launchThread: import("vitest").Mock<({ message, title }: {
            message?: string;
            title: string;
        }) => Promise<"agent-thread" | "vakhter-thread">>;
        sendMessage: (_threadId: string, text: string) => Promise<void>;
        archiveThread: () => Promise<undefined>;
        unarchiveThread: () => Promise<undefined>;
        readThread: () => Promise<{
            messages: {
                id: string;
                role: "assistant" | "system" | "tool" | "user";
                author: string | null;
                text: string;
                createdAt: string;
                attachments: {
                    id: string;
                    name: string;
                    mimeType: string;
                    url: string;
                    kind: "audio" | "file" | "image" | "video";
                    sizeBytes?: number | undefined;
                }[];
                toolName: string | null;
                status: string | null;
                position?: number | undefined;
                senderThreadId?: string | undefined;
            }[];
            threadStatus: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
        }>;
        synthesizeSpeech: (text: string) => Promise<{
            mimeType: string;
            bytes: NodeJS.NonSharedUint8Array;
        }>;
    };
    hostSummary: {
        id: string;
        name: string;
        ownerName: string;
        ownerUserId?: string | null | undefined;
        mode: "demo" | "direct" | "tunnel";
        connected: boolean;
        enabled: boolean;
        speechAvailable: boolean;
        localSpeechReady?: boolean | undefined;
        ttsAvailable: boolean;
        projects: {
            id: string;
            name: string;
            path: string;
        }[];
        providers: {
            providerInstanceId: string;
            driverKind: string;
            displayName: string;
            models: {
                id: string;
                label?: string | undefined;
                options?: {
                    id: string;
                    values: (string | boolean)[];
                    default?: string | boolean | undefined;
                }[] | undefined;
                favorite?: boolean | undefined;
            }[];
            runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
        }[];
        threadsCount: number;
        lastError: string | null;
    };
    sent: SentCommand[];
    played: {
        readonly text: string;
        readonly at: number;
    }[];
    chimes: {
        readonly kind: string;
        readonly at: number;
    }[];
    outcomes: UtteranceDecision[];
    finishTurn(): void;
    say(phrase: SpokenPhrase): Promise<void>;
};
