import { afterEach, describe, expect, it } from "vitest";
import { CAR_FLIGHT_MS } from "@t3-office/protocol";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
describe("a player hit by a car", () => {
    const cleanups = [];
    afterEach(async () => {
        for (const cleanup of cleanups.splice(0).reverse())
            await cleanup();
    });
    async function join(port, name) {
        const socket = await TestSocket.connect(port);
        cleanups.push(() => socket.close());
        socket.send({ type: "join", name });
        const { selfId } = await socket.waitFor("welcome");
        return { socket, selfId };
    }
    it("is seen flying and lying stunned by everybody, and walks again only after getting up", async () => {
        const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
        cleanups.push(() => office.close());
        const victim = await join(office.port, "Alice");
        const witness = await join(office.port, "Bob");
        const see = (x) => witness.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === victim.selfId && avatar.x === x, 1_500);
        victim.socket.send({ type: "move", x: 300, y: 2100, facing: "right" });
        await see(300);
        victim.socket.send({ type: "hit_by_car", fallsForward: true });
        const { avatar: hit } = await witness.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === victim.selfId && avatar.stunnedUntil !== null);
        victim.socket.send({ type: "move", x: 360, y: 2100, facing: "right", elev: 0.8 });
        expect((await see(360)).avatar).toMatchObject({ elev: 0.8, fallsForward: true, stunnedUntil: hit.stunnedUntil });
        await new Promise((resolve) => setTimeout(resolve, CAR_FLIGHT_MS + 50));
        victim.socket.send({ type: "hit_by_car", fallsForward: true });
        victim.socket.send({ type: "move", x: 420, y: 2100, facing: "right" });
        await expect(see(420)).rejects.toThrow();
        victim.socket.send({ type: "move", x: 480, y: 2100, facing: "right" });
        expect((await see(480)).avatar.elev).toBe(0);
    }, 10_000);
});
