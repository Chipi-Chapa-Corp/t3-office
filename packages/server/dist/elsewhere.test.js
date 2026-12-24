import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ELSEWHERE_X, MOST_DEEDS } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Chronicles, MOST_DEEDS_BETWEEN_SAVES } from "./chronicles.js";
import { startOfficeServer } from "./index.js";
import { SAVED_AFTER_MS } from "./savedSoon.js";
import { TestSocket } from "./testSocket.js";
const CELLAR = { place: "cellar", copy: "ann1" };
const LANDING = { x: ELSEWHERE_X + 40, y: 60, floor: 3, facing: "up" };
describe("the chronicle of a place elsewhere", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    it("keeps every deed in order across a restart, and the brief of whoever came first", () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "chronicles-"));
        const file = path.join(folder, "chronicles.json");
        const chronicles = new Chronicles(file);
        chronicles.open(CELLAR, "first");
        chronicles.tell(CELLAR, 0, "down", "ann");
        chronicles.tell(CELLAR, 0, "up", "bob");
        chronicles.save();
        const kept = new Chronicles(file).open(CELLAR, "second");
        expect(kept.brief).toBe("first");
        expect(kept.deeds.map(({ who, what }) => [who, what])).toEqual([["ann", "down"], ["bob", "up"]]);
        fs.rmSync(folder, { recursive: true });
    });
    it("starts anew once, and forgets deeds meant for the visit before", () => {
        const chronicles = new Chronicles(null);
        chronicles.open(CELLAR, "");
        chronicles.tell(CELLAR, 0, "down", "ann");
        expect(chronicles.restart(CELLAR, 0, "again")).toMatchObject({ visit: 1, brief: "again", deeds: [] });
        expect(chronicles.restart(CELLAR, 0, "late")).toBeNull();
        expect(chronicles.tell(CELLAR, 0, "down", "ann")).toBeNull();
    });
    it("keeps copies apart, is never overfull and cannot be flooded by one person", () => {
        const chronicles = new Chronicles(null);
        chronicles.open(CELLAR, "");
        for (let i = 0; i < MOST_DEEDS_BETWEEN_SAVES; i += 1)
            expect(chronicles.tell(CELLAR, 0, "x", "ann")).not.toBeNull();
        expect(chronicles.tell(CELLAR, 0, "x", "ann")).toBeNull();
        expect(chronicles.open({ ...CELLAR, copy: "bob1" }, "").deeds).toEqual([]);
        for (let i = MOST_DEEDS_BETWEEN_SAVES; i < MOST_DEEDS; i += 1)
            expect(chronicles.tell(CELLAR, 0, "x", `person-${i}`)).not.toBeNull();
        expect(chronicles.tell(CELLAR, 0, "x", "carol")).toBeNull();
        vi.advanceTimersByTime(SAVED_AFTER_MS);
        expect(chronicles.open(CELLAR, "").deeds).toHaveLength(MOST_DEEDS);
    });
});
describe("a person elsewhere", () => {
    it("is known to be there with what was done, also after a reload, and comes back to where they left", async () => {
        const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
        const join = async (name) => {
            const socket = await TestSocket.connect(office.port);
            socket.send({ type: "join", name });
            return { socket, welcome: await socket.waitFor("welcome") };
        };
        const [ann, bob] = [await join("Ann"), await join("Bob")];
        const id = ann.welcome.selfId;
        const before = ann.welcome.avatars.find((avatar) => avatar.id === id);
        ann.socket.send({ type: "enter_elsewhere", ...CELLAR, brief: "", at: LANDING });
        const { chronicle } = await ann.socket.waitFor("chronicle_opened");
        const { avatar } = await bob.socket.waitFor("avatar_updated", (message) => message.avatar.elsewhere !== null);
        expect(avatar).toMatchObject({ x: LANDING.x, y: LANDING.y, floor: 3, elsewhere: CELLAR });
        ann.socket.send({ type: "tell_deed", visit: chronicle.visit, what: "down" });
        const { deed } = await bob.socket.waitFor("deed_told");
        expect(deed).toMatchObject({ who: id, what: "down" });
        ann.socket.send({ type: "leave_elsewhere" });
        const back = await bob.socket.waitFor("avatar_updated", (message) => message.avatar.elsewhere === null && message.avatar.id === id);
        expect(back.avatar).toMatchObject({ x: before.x, y: before.y, floor: before.floor });
        for (const { socket } of [ann, bob])
            await socket.close();
        await office.close();
    });
});
