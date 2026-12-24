import { HAND_WAITS_MS } from "@t3-office/protocol";
export const WITHIN_REACH = 32;
const SHORTEST_PAUSE_MS = 500;
export function canGesture({ holdingMop, carriedFurnitureKind, carriedAgentZoneId }) {
    return !holdingMop && carriedFurnitureKind === null && carriedAgentZoneId === null;
}
export class Gestures {
    #lastAt = new Map();
    #raisedAt = new Map();
    make(person, gesture, others, now) {
        if (!canGesture(person) || now - (this.#lastAt.get(person.id) ?? -Infinity) < SHORTEST_PAUSE_MS)
            return [];
        this.#lastAt.set(person.id, now);
        this.#raisedAt.delete(person.id);
        const gestured = (avatarId, partnerId) => ({ type: "gestured", avatarId, gesture, partnerId, at: now });
        if (gesture !== "highFive")
            return [gestured(person.id, null)];
        const partner = this.#whoWaits(person, others, now);
        if (!partner) {
            this.#raisedAt.set(person.id, now);
            return [gestured(person.id, null)];
        }
        this.#raisedAt.delete(partner.id);
        return [gestured(person.id, partner.id), gestured(partner.id, person.id)];
    }
    #whoWaits(person, others, now) {
        const away = ({ x, y }) => Math.hypot(x - person.x, y - person.y);
        const waiting = others.filter(({ id }) => id !== person.id && now - (this.#raisedAt.get(id) ?? -Infinity) < HAND_WAITS_MS);
        const [nearest] = waiting.sort((a, b) => away(a) - away(b));
        return nearest && away(nearest) <= WITHIN_REACH ? nearest : null;
    }
}
