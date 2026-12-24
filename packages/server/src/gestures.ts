import { type AvatarState, type Gesture, HAND_WAITS_MS, type ServerMessage } from "@t3-office/protocol";

export type Gestured = Extract<ServerMessage, { type: "gestured" }>;

export const WITHIN_REACH = 32;
const SHORTEST_PAUSE_MS = 500;

type Hands = Pick<AvatarState, "holdingMop" | "carriedFurnitureKind" | "carriedAgentZoneId">;
type Person = Hands & Pick<AvatarState, "id" | "x" | "y">;

export function canGesture({ holdingMop, carriedFurnitureKind, carriedAgentZoneId }: Hands): boolean {
  return !holdingMop && carriedFurnitureKind === null && carriedAgentZoneId === null;
}

export class Gestures {
  readonly #lastAt = new Map<string, number>();
  readonly #raisedAt = new Map<string, number>();

  make(person: Person, gesture: Gesture, others: readonly Person[], now: number): readonly Gestured[] {
    if (!canGesture(person) || now - (this.#lastAt.get(person.id) ?? -Infinity) < SHORTEST_PAUSE_MS) return [];
    this.#lastAt.set(person.id, now);
    this.#raisedAt.delete(person.id);
    const gestured = (avatarId: string, partnerId: string | null): Gestured => ({ type: "gestured", avatarId, gesture, partnerId, at: now });
    if (gesture !== "highFive") return [gestured(person.id, null)];
    const partner = this.#whoWaits(person, others, now);
    if (!partner) {
      this.#raisedAt.set(person.id, now);
      return [gestured(person.id, null)];
    }
    this.#raisedAt.delete(partner.id);
    return [gestured(person.id, partner.id), gestured(partner.id, person.id)];
  }

  #whoWaits(person: Person, others: readonly Person[], now: number): Person | null {
    const away = ({ x, y }: Person) => Math.hypot(x - person.x, y - person.y);
    const waiting = others.filter(({ id }) => id !== person.id && now - (this.#raisedAt.get(id) ?? -Infinity) < HAND_WAITS_MS);
    const [nearest] = waiting.sort((a, b) => away(a) - away(b));
    return nearest && away(nearest) <= WITHIN_REACH ? nearest : null;
  }
}
