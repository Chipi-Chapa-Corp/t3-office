import { type T3ActivityItem, type T3Message } from "@t3-office/protocol";
export declare class MediaHistory {
    private readonly stateFile?;
    private readonly threads;
    constructor(stateFile?: string | undefined);
    collect(hostId: string, threadId: string, messages: readonly T3Message[], activity: readonly T3ActivityItem[], resolve: (src: string) => string | null): Map<string, {
        url: string;
        name: string;
        kind: "audio" | "image" | "video";
        group: string;
    }>;
}
