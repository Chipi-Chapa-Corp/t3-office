import { type AvatarState, type Gesture, type ServerMessage } from "@t3-office/protocol";
export type Gestured = Extract<ServerMessage, {
    type: "gestured";
}>;
export declare const WITHIN_REACH = 32;
type Hands = Pick<AvatarState, "holdingMop" | "carriedFurnitureKind" | "carriedAgentZoneId">;
type Person = Hands & Pick<AvatarState, "id" | "x" | "y">;
export declare function canGesture({ holdingMop, carriedFurnitureKind, carriedAgentZoneId }: Hands): boolean;
export declare class Gestures {
    #private;
    make(person: Person, gesture: Gesture, others: readonly Person[], now: number): readonly Gestured[];
}
export {};
