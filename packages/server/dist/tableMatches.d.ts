import type { LiveSession } from "./liveSession.ts";
export type SavedMatch = Omit<LiveSession["minigameSnapshots"][number], "furnitureId">;
export declare function saveMatch(previous: SavedMatch | undefined, report: {
    readonly kind: SavedMatch["kind"];
    readonly payload: SavedMatch["payload"];
    readonly playerId: string;
    readonly now: number;
}): SavedMatch | undefined;
export declare function isDeserted({ payload, left }: SavedMatch): boolean;
export declare function isShownTo(match: SavedMatch, visitorId: string, now: number): boolean;
export declare function clearedTable({ payload }: SavedMatch): Record<string, unknown>;
