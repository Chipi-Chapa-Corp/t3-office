import { describe, expect, it, onTestFinished } from "vitest";
import { CAR_FLIGHT_MS } from "@t3-office/protocol";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
describe("a player hit by a car", () => {
    it("is seen flying and lying stunned by everybody, and walks again only after getting up", async () => {
        const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
        onTestFinished(() => office.close());
        const victim = await TestSocket.join(office.port, "Alice");
        const witness = await TestSocket.join(office.port, "Bob");
        const see = (x) => witness.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === victim.welcome.selfId && avatar.x === x, 1_500);
        victim.socket.send({ type: "move", x: 300, y: 2100, facing: "right" });
        await see(300);
        victim.socket.send({ type: "hit_by_car", fallsForward: true });
        const { avatar: hit } = await witness.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === victim.welcome.selfId && avatar.stunnedUntil !== null);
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
