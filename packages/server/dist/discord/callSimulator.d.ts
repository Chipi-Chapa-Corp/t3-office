import type { TurnRecord, UtteranceDecision } from "./callRecorder.ts";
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
                status: string | null;
                id: string;
                role: "user" | "assistant" | "system" | "tool";
                author: string | null;
                text: string;
                createdAt: string;
                attachments: {
                    id: string;
                    name: string;
                    url: string;
                    kind: "image" | "video" | "audio" | "file";
                    mimeType: string;
                    sizeBytes?: number | undefined;
                }[];
                toolName: string | null;
                position?: number | undefined;
                senderThreadId?: string | undefined;
            }[];
            threadStatus: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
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
        mode: "direct" | "tunnel" | "demo";
        connected: boolean;
        enabled: boolean;
        speechAvailable: boolean;
        ttsAvailable: boolean;
        projects: {
            path: string;
            id: string;
            name: string;
        }[];
        providers: {
            providerInstanceId: string;
            driverKind: string;
            displayName: string;
            models: {
                id: string;
                options?: {
                    values: (string | boolean)[];
                    id: string;
                    default?: string | boolean | undefined;
                }[] | undefined;
                label?: string | undefined;
                favorite?: boolean | undefined;
            }[];
            runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
        }[];
        threadsCount: number;
        lastError: string | null;
        ownerUserId?: string | null | undefined;
        localSpeechReady?: boolean | undefined;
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
    turnRecords: Omit<TurnRecord, "at">[];
    elapsed: () => number;
    finishTurn(): void;
    say(phrase: SpokenPhrase): Promise<void>;
};
