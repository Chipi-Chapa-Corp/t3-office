import { z } from "zod";
const PLAYER_SILENCE_MS = 10_000;
const TableSchema = z.object({
    phase: z.literal("playing"),
    hostActorId: z.string(),
    slots: z.array(z.object({ kind: z.string(), id: z.string() })),
});
function readTable(payload) {
    const table = TableSchema.safeParse(payload);
    if (!table.success)
        return { players: new Set(), seatCount: 0 };
    const { hostActorId, slots } = table.data;
    const humans = slots.filter(({ kind }) => kind === "human").map(({ id }) => id);
    return { players: new Set([hostActorId, ...humans]), seatCount: slots.length };
}
export function saveMatch(previous, report) {
    const { isLeaving, ...payload } = report.payload;
    if (!readTable(payload).players.has(report.playerId))
        return previous;
    const left = previous?.payload.matchId === payload.matchId ? previous.left.filter((id) => id !== report.playerId) : [];
    return {
        kind: report.kind,
        payload: { ...payload, type: "spectate_sync", senderId: "server-snapshot" },
        actorId: "server-snapshot",
        actorName: "T3 Office",
        updatedAt: report.now,
        left: isLeaving === true ? [...left, report.playerId] : left,
    };
}
export function isDeserted({ payload, left }) {
    return [...readTable(payload).players].every((id) => left.includes(id));
}
export function isShownTo(match, visitorId, now) {
    return readTable(match.payload).players.has(visitorId) || (!isDeserted(match) && now - match.updatedAt < PLAYER_SILENCE_MS);
}
export function clearedTable({ payload }) {
    const slots = Array.from({ length: readTable(payload).seatCount }, (_, index) => ({ index, kind: "empty", id: "", name: "", ready: false }));
    return { type: "match_lobby", senderId: "server-snapshot", slots };
}
