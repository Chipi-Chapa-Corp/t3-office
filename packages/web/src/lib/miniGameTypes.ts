import type { FurnitureKind } from "@t3-office/protocol";

export interface MiniGameMatchEvent {
  readonly id: number;
  readonly furnitureId: string;
  readonly kind: FurnitureKind;
  readonly actorId: string;
  readonly actorName: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly timestamp: number;
}

export interface ActiveMiniGame {
  readonly furnitureId: string;
  readonly kind: "ping_pong" | "arcade" | "chess_table" | "synth_station" | "meeting_table" | "sofa";
  readonly playerName: string;
  readonly opponents: readonly string[];
}

export function isRunWon(score: number, rivalScore: number, isGoalReached: boolean): boolean {
  return rivalScore > 0 ? score >= rivalScore : isGoalReached;
}

export function isMiniGameFurniture(
  kind: FurnitureKind,
): kind is ActiveMiniGame["kind"] {
  return (
    kind === "ping_pong" ||
    kind === "arcade" ||
    kind === "chess_table" ||
    kind === "synth_station" ||
    kind === "meeting_table" ||
    kind === "sofa"
  );
}
