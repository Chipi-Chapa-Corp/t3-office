import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
const cleanups = [];
afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse())
        await cleanup();
});
async function join(port, name, resumeMinigamesFrom) {
    const socket = await TestSocket.connect(port);
    cleanups.push(() => socket.close());
    socket.send({ type: "join", name, externalUserId: name, resumeMinigamesFrom });
    return { socket, welcome: await socket.waitFor("welcome") };
}
it("delivers every game message exactly once across a server replacement", async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-live-"));
    cleanups.push(() => fs.rmSync(stateDir, { recursive: true, force: true }));
    const start = async () => {
        const office = await startOfficeServer({ port: 0, stateFile: path.join(stateDir, "hosts.json") });
        let closing = null;
        const close = () => (closing ??= office.close({ stayInVoiceChannel: true }));
        cleanups.push(close);
        return { port: office.port, close };
    };
    const before = await start();
    const ann = await join(before.port, "ann");
    const bob = await join(before.port, "bob");
    const { hallwayRect } = ann.welcome.layout;
    ann.socket.send({
        type: "place_furniture",
        kind: "chess_table",
        x: hallwayRect.x + 200,
        y: hallwayRect.y + hallwayRect.h / 2,
        rotation: 0,
    });
    const { furniture } = await ann.socket.waitFor("furniture_sync");
    const table = furniture.find((item) => item.kind === "chess_table");
    bob.socket.send({ type: "sit", furnitureId: table.id, seatSlot: 1, x: table.x, y: table.y, rotation: 0 });
    await ann.socket.waitFor("avatar_updated", ({ avatar }) => avatar.sittingOnId === table.id);
    bob.socket.close();
    const move = {
        type: "minigame_event",
        furnitureId: table.id,
        kind: "chess_table",
        payload: { type: "chess_move", from: 24, to: 18 },
        deliveryId: "move-1",
    };
    const result = {
        type: "report_game_result",
        furnitureId: table.id,
        score: 15,
        won: true,
        summary: "ann wins",
        deliveryId: "result-1",
    };
    ann.socket.send({ ...move, payload: { type: "table_snapshot", phase: "playing", matchId: 7 }, deliveryId: "snapshot-1" });
    ann.socket.send(move);
    await ann.socket.waitFor("minigame_delivered", (ack) => ack.deliveryId === move.deliveryId);
    await before.close();
    const after = await start();
    const annAgain = await join(after.port, "ann");
    annAgain.socket.send(move);
    await annAgain.socket.waitFor("minigame_delivered", (ack) => ack.deliveryId === move.deliveryId);
    annAgain.socket.send(result);
    annAgain.socket.send(result);
    await annAgain.socket.waitFor("minigame_delivered", (ack) => ack.deliveryId === result.deliveryId);
    await annAgain.socket.waitFor("minigame_delivered", (ack) => ack.deliveryId === result.deliveryId);
    await expect(annAgain.socket.waitFor("minigame_event", undefined, 200)).rejects.toThrow("Timed out");
    const bobAgain = await join(after.port, "bob", bob.welcome.serverTimeMs);
    expect((await bobAgain.socket.waitFor("minigame_event")).deliveryId).toBe("snapshot-1");
    expect((await bobAgain.socket.waitFor("minigame_event")).payload).toEqual(move.payload);
    await expect(bobAgain.socket.waitFor("minigame_event", undefined, 200)).rejects.toThrow("Timed out");
    expect(Object.values(bobAgain.welcome.leaderboard).flat()).toMatchObject([
        { playerName: "ann", wins: 1, gamesPlayed: 1 },
    ]);
});
