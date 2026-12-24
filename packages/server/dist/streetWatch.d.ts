import type { StreetReport } from "@t3-office/protocol";
export declare const ASKS_EVERY_MS = 1000;
export declare const ANSWERS_WITHIN_MS = 500;
export interface StreetWatchers {
    readonly ask: (socketId: string) => void;
    readonly tell: (socketId: string, report: StreetReport) => void;
    readonly isAloneWorthAsking: () => boolean;
}
export declare class StreetWatch {
    #private;
    constructor(watchers: StreetWatchers);
    join(socketId: string): void;
    leave(socketId: string): void;
    wake(): void;
    hear(socketId: string, report: StreetReport): boolean;
    stop(): void;
}
