import type { FurnitureKind, PlacedFurniture } from "@t3-office/protocol";
export type GamePhase = "idle" | "lobby" | "playing" | "ended";
export interface TrackedTableSlot {
    readonly index: number;
    readonly kind: "empty" | "human" | "bot";
    readonly id: string;
    readonly name: string;
    readonly ready: boolean;
}
export interface TrackedChessPiece {
    readonly color: "w" | "b";
    readonly type: "K" | "Q" | "R" | "N" | "P";
}
export interface TrackedChessState {
    readonly board: readonly (TrackedChessPiece | null)[];
    readonly turn: "w" | "b";
    readonly whiteCaptures: number;
    readonly blackCaptures: number;
    readonly lastMove: {
        readonly from: string;
        readonly to: string;
    } | null;
    readonly moves: readonly string[];
}
export interface TrackedPingPongState {
    readonly scores: readonly [number, number];
    readonly rally: number;
}
export interface TrackedDuelReaction {
    readonly seatIndex: number;
    readonly ms: number;
    readonly falseStart: boolean;
}
export interface TrackedDuelState {
    readonly round: number;
    readonly wins: readonly [number, number, number];
    readonly lastWinnerSeat: number | null;
    readonly reactions: readonly TrackedDuelReaction[];
}
export interface TrackedMemoryProgress {
    readonly step: number;
    readonly done: boolean;
    readonly fault: boolean;
}
export interface TrackedMemoryState {
    readonly round: number;
    readonly scores: readonly [number, number, number];
    readonly patternLength: number;
    readonly lastWinnerSeat: number | null;
    readonly progress: Readonly<Record<number, TrackedMemoryProgress>>;
}
export interface TrackedLiveScore {
    readonly actorId: string;
    readonly actorName: string;
    readonly score: number;
    readonly wave?: number;
    readonly combo?: number;
    readonly updatedAt: number;
}
export interface TrackedSlotSpin {
    readonly actorName: string;
    readonly reels: readonly string[];
    readonly outcome: string;
    readonly label: string;
    readonly timestamp: number;
}
export interface TrackedGameResult {
    readonly actorName: string;
    readonly score: number;
    readonly won: boolean;
    readonly summary: string;
    readonly timestamp: number;
}
export interface TrackedGameState {
    readonly furnitureId: string;
    readonly kind: FurnitureKind;
    readonly phase: GamePhase;
    readonly matchId: number;
    readonly hostActorId: string | null;
    readonly subGame: string | null;
    readonly slots: readonly TrackedTableSlot[];
    readonly chess: TrackedChessState | null;
    readonly pingPong: TrackedPingPongState | null;
    readonly duel: TrackedDuelState | null;
    readonly memory: TrackedMemoryState | null;
    readonly liveScores: Readonly<Record<string, TrackedLiveScore>>;
    readonly lastSpin: TrackedSlotSpin | null;
    readonly lastResult: TrackedGameResult | null;
    readonly highScore: {
        readonly score: number;
        readonly holder: string;
    } | null;
    readonly startedAt: number | null;
    readonly updatedAt: number;
}
export interface OfficeActivityEntry {
    readonly id: number;
    readonly timestamp: number;
    readonly kind: string;
    readonly actorName: string | null;
    readonly summary: string;
    readonly furnitureId: string | null;
    readonly zoneId: string | null;
}
export declare const GAME_FURNITURE_KINDS: ReadonlySet<FurnitureKind>;
export declare function chessIndexToSquare(idx: number): string;
export declare function createInitialChessBoard(): (TrackedChessPiece | null)[];
export declare function formatChessBoardAscii(board: readonly (TrackedChessPiece | null)[]): string;
export declare class OfficeActivityTracker {
    #private;
    recordActivity(params: {
        readonly kind: string;
        readonly actorName?: string | null;
        readonly summary: string;
        readonly furnitureId?: string | null;
        readonly zoneId?: string | null;
        readonly timestamp?: number;
    }): void;
    getRecentActivity(limit?: number): readonly OfficeActivityEntry[];
    removeFurniture(furnitureId: string): void;
    recordSlotSpin(item: PlacedFurniture, actorName: string, reels: readonly string[], outcome: string, label: string, timestamp: number): void;
    recordGameResult(item: PlacedFurniture, actorName: string, score: number, won: boolean, summary: string, highScore: {
        readonly score: number;
        readonly holder: string;
    } | null, timestamp: number): void;
    recordMinigameEvent(item: PlacedFurniture, actorId: string, actorName: string, payload: Record<string, unknown>, timestamp: number): void;
    getGameState(furnitureId: string): TrackedGameState | null;
    listGames(furniture: readonly PlacedFurniture[], highScores: ReadonlyMap<string, {
        readonly score: number;
        readonly holder: string;
    }>): readonly TrackedGameState[];
}
