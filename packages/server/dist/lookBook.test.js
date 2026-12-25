import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { defaultLook, encodeLook, randomLook } from "@t3-office/protocol";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
const cleanups = [];
afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse())
        await cleanup();
});
async function openOffice(stateDir) {
    const office = await startOfficeServer({ port: 0, stateFile: path.join(stateDir, "hosts.json") });
    let closing = null;
    const close = () => (closing ??= office.close({ stayInVoiceChannel: true }));
    cleanups.push(close);
    return { port: office.port, close };
}
async function join(port, name) {
    const socket = await TestSocket.connect(port);
    cleanups.push(() => socket.close());
    socket.send({ type: "join", name, externalUserId: name });
    const { avatars, selfId, isNewToWardrobe } = await socket.waitFor("welcome");
    return { socket, look: avatars.find(({ id }) => id === selfId).look, isNewToWardrobe };
}
function tempDir() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-looks-"));
    cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
    return dir;
}
const CHOSEN = encodeLook(randomLook(() => 0.42));
describe("a look", () => {
    it("starts as the person everybody knows, is shown to everyone at once and kept across reconnects and server restarts", async () => {
        const dir = tempDir();
        const before = await openOffice(dir);
        const ann = await join(before.port, "ann");
        const bob = await join(before.port, "bob");
        expect(ann.look).toBe(encodeLook(defaultLook("ann")));
        expect(bob.look).toBe(encodeLook(defaultLook("bob")));
        ann.socket.send({ type: "change_look", look: CHOSEN });
        await bob.socket.waitFor("avatar_updated", ({ avatar }) => avatar.name === "ann" && avatar.look === CHOSEN);
        ann.socket.close();
        expect((await join(before.port, "ann")).look).toBe(CHOSEN);
        await before.close();
        const after = await openOffice(dir);
        expect((await join(after.port, "ann")).look).toBe(CHOSEN);
        expect((await join(after.port, "bob")).look).toBe(bob.look);
    });
    it("invites an account to the wardrobe until it has noticed it or chosen a look, on every device and across restarts", async () => {
        const dir = tempDir();
        const before = await openOffice(dir);
        const ann = await join(before.port, "ann");
        const bob = await join(before.port, "bob");
        expect([ann.isNewToWardrobe, bob.isNewToWardrobe]).toEqual([true, true]);
        ann.socket.send({ type: "wardrobe_noticed" });
        bob.socket.send({ type: "change_look", look: CHOSEN });
        await ann.socket.waitFor("avatar_updated", ({ avatar }) => avatar.look === CHOSEN);
        expect((await join(before.port, "ann")).isNewToWardrobe).toBe(false);
        expect((await join(before.port, "bob")).isNewToWardrobe).toBe(false);
        await before.close();
        const after = await openOffice(dir);
        expect((await join(after.port, "ann")).isNewToWardrobe).toBe(false);
        expect((await join(after.port, "bob")).isNewToWardrobe).toBe(false);
        expect((await join(after.port, "cleo")).isNewToWardrobe).toBe(true);
    });
    it("does not change when a client sends garbage", async () => {
        const office = await openOffice(tempDir());
        const ann = await join(office.port, "ann");
        for (const look of ["<script>", "a".repeat(5000), 7, null, { hair: "long" }]) {
            ann.socket.send({ type: "change_look", look });
        }
        expect((await join(office.port, "ann")).look).toBe(encodeLook(defaultLook("ann")));
    });
});
