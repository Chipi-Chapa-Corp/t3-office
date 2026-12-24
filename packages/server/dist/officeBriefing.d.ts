import type { T3Message } from "@t3-office/protocol";
export declare const OFFICE_BRIEFING: string;
export declare function hideOfficeBriefing(messages: readonly T3Message[]): readonly T3Message[];
export declare class OfficeBriefings {
    #private;
    constructor(canSpeakInCall: (hostId: string) => boolean);
    brief(hostId: string, message: string): string;
    expectFirstMessage(hostId: string, threadId: string): void;
    attachNote(hostId: string, threadId: string, note: string): void;
    deliver<T>(hostId: string, threadId: string, message: string, send: (message: string) => Promise<T>): Promise<T>;
    callT3Tool(hostId: string, name: string, args: Record<string, unknown>, call: (args: Record<string, unknown>) => Promise<unknown>): Promise<unknown>;
}
