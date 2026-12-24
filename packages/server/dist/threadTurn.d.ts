import type { T3Message, T3ThreadStatus } from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
export declare const TERMINAL_THREAD_STATUSES: ReadonlySet<T3ThreadStatus>;
export interface ThreadSnapshot {
    readonly messages: readonly T3Message[];
    readonly threadStatus: T3ThreadStatus | null;
}
type ReadableThread = Pick<T3HostAdapter, "readThread" | "readThreadLatest" | "sendMessage">;
export declare function readLatest(adapter: ReadableThread, threadId: string): Promise<ThreadSnapshot>;
export declare function newAssistantMessages(messages: readonly T3Message[], knownIds: ReadonlySet<string>): readonly T3Message[];
export declare function isThreadBusy(adapter: ReadableThread, threadId: string): Promise<boolean>;
export declare function askThread(adapter: ReadableThread, threadId: string, text: string, signal: AbortSignal): Promise<string>;
export {};
