import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
const cleanups = [];
afterEach(async () => {
    for (const clean of cleanups.splice(0).reverse())
        await clean();
});
it("gives a letter to the connection of its owner only, whoever asks", async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mail-"));
    const now = Date.now();
    const letter = { kind: "digest", id: "the-letter", at: now, since: now - 5, counts: { waiting: 0, broken: 1, done: 0 }, lines: [{ about: "broken", hostId: "h", threadId: "t", title: "a secret plan", question: null }] };
    fs.writeFileSync(path.join(folder, "mail.json"), JSON.stringify({ "u:ann": { name: "Ann", arrivedAt: now, leftAt: now, letters: [letter] } }));
    const office = await startOfficeServer({ port: 0, roomName: "HQ", allowPrivateHosts: true, stateFile: path.join(folder, "state.json") });
    cleanups.push(() => office.close());
    const come = async (name) => {
        const socket = await TestSocket.connect(office.port);
        cleanups.push(() => socket.close());
        socket.send({ type: "join", name, color: "#ffffff", voiceSource: "browser", externalUserId: name.toLowerCase() });
        return socket;
    };
    const [bob, ann] = [await come("Bob"), await come("Ann")];
    expect((await bob.waitFor("rack_shown", ({ holes }) => holes.length === 2)).holes).toEqual([
        { personId: "u:ann", name: "Ann", isFull: true },
        { personId: "u:bob", name: "Bob", isFull: false },
    ]);
    expect((await bob.waitFor("your_envelopes")).envelopes).toEqual([]);
    expect((await ann.waitFor("your_envelopes")).envelopes).toEqual([{ id: "the-letter", seal: "broken" }]);
    bob.send({ type: "open_letter", id: "the-letter" });
    bob.send({ type: "throw_letter_away", id: "the-letter" });
    ann.send({ type: "open_letter", id: "the-letter" });
    expect((await ann.waitFor("letter_opened")).letter).toEqual(letter);
    await expect(bob.waitFor("letter_opened", undefined, 300)).rejects.toThrow();
    ann.send({ type: "throw_letter_away", id: "the-letter" });
    expect((await bob.waitFor("rack_shown", ({ holes }) => holes.every(({ isFull }) => !isFull))).holes).toHaveLength(2);
});
