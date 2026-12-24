import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DIGEST_LINES, PIGEONHOLES } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { sumUp } from "./digest.js";
import { startOfficeServer } from "./index.js";
import { AWAY_MS, Mail } from "./mail.js";
import { TestSocket } from "./testSocket.js";
const SECRET = "a plan nobody else may read";
const START = Date.parse("2026-12-24T10:00:00Z");
const thread = (id, status, updatedAt, title = SECRET) => ({
    id, hostId: "h", projectId: "p", projectName: "p", title, status, updatedAt: new Date(updatedAt).toISOString(), model: null, provider: null, branch: null, lastActivity: null, subagents: [],
});
function office({ threads = [], file = null } = {}) {
    const around = { threads };
    const told = [];
    const mail = new Mail(file, {
        isPresent: (id) => id === "ann",
        newsFor: async (id, since) => (around.threads === "not yet" ? "not yet" : id === "ann" ? sumUp(around.threads, ({ status }) => (status === "waiting" ? "May I?" : undefined), since) : null),
        tell: (to, message) => told.push({ to, message }),
        broadcast: (message) => told.push({ to: "everybody", message }),
    });
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
    const comeBack = async (after = AWAY_MS) => {
        mail.arrive("ann", "Ann", START);
        mail.leave("ann", START);
        mail.arrive("ann", "Ann", START + after);
        await settle();
    };
    return { mail, told, around, comeBack, settle, opened: () => told.filter(({ message }) => message.type === "letter_opened") };
}
describe("a letter about what happened", () => {
    it("puts who waits first, then what broke, then what is done, and leaves out old news", () => {
        const news = sumUp([thread("done", "completed", START + 5), thread("old", "completed", START - 5), thread("broken", "failed", START + 1), thread("runs", "running", START + 9), thread("asks", "waiting", START - 9)], ({ id }) => (id === "asks" ? "Which\n one?" : undefined), START);
        expect(news.lines.map(({ about, threadId, question }) => [about, threadId, question])).toEqual([["waiting", "asks", "Which one?"], ["broken", "broken", null], ["done", "done", null]]);
    });
    it("counts everything but names only the most important", () => {
        const news = sumUp([...Array.from({ length: 30 }, (_, i) => thread(`d${i}`, "completed", START + i + 1)), thread("f", "failed", START + 1)], () => undefined, START);
        expect(news.counts).toEqual({ waiting: 0, broken: 1, done: 30 });
        expect(news.lines).toHaveLength(DIGEST_LINES);
        expect(news.lines[0].about).toBe("broken");
    });
    it("does not exist when nothing happened, after a short absence, or on the first visit", async () => {
        const quiet = office();
        await quiet.comeBack();
        expect(quiet.mail.envelopesOf("ann")).toEqual([]);
        const reloaded = office({ threads: [thread("t", "completed", START + 5)] });
        await reloaded.comeBack(AWAY_MS - 1);
        expect(reloaded.mail.envelopesOf("ann")).toEqual([]);
    });
    it("waits for the computer with the threads, then comes once", async () => {
        const { mail, around, comeBack, settle } = office({ threads: "not yet" });
        await comeBack();
        expect(mail.envelopesOf("ann")).toEqual([]);
        around.threads = [thread("t", "failed", START + 5)];
        mail.writeDigests();
        mail.writeDigests();
        await settle();
        expect(mail.envelopesOf("ann").map(({ seal }) => seal)).toEqual(["broken"]);
    });
    it("grows while nobody reads it instead of piling up", async () => {
        const { mail, around, comeBack, settle, opened } = office({ threads: [thread("t", "completed", START + 5)] });
        await comeBack();
        mail.leave("ann", START + AWAY_MS);
        around.threads.push(thread("u", "failed", START + AWAY_MS + 5));
        mail.arrive("ann", "Ann", START + 3 * AWAY_MS);
        await settle();
        expect(mail.envelopesOf("ann")).toHaveLength(1);
        mail.open("ann", mail.envelopesOf("ann")[0].id);
        expect(opened()[0].message).toMatchObject({ letter: { since: START, counts: { waiting: 0, broken: 1, done: 1 } } });
    });
});
describe("the rack", () => {
    it("tells others only that a letter lies there, even when they ask for it", async () => {
        const { mail, told, comeBack, opened } = office({ threads: [thread("t", "failed", START + 5)] });
        mail.arrive("bob", "Bob", START);
        await comeBack();
        const { id } = mail.envelopesOf("ann")[0];
        mail.open("bob", id);
        mail.throwAway("bob", id);
        expect(opened()).toEqual([]);
        const notForAnn = JSON.stringify(told.filter(({ to }) => to !== "ann"));
        for (const secret of [SECRET, "broken", id])
            expect(notForAnn).not.toContain(secret);
        expect(mail.rack()).toContainEqual({ personId: "ann", name: "Ann", isFull: true });
        mail.open("ann", id);
        expect(opened().map(({ to }) => to)).toEqual(["ann"]);
    });
    it("is empty again once the letter is read", async () => {
        const { mail, comeBack } = office({ threads: [thread("t", "failed", START + 5)] });
        await comeBack();
        mail.throwAway("ann", mail.envelopesOf("ann")[0].id);
        expect(mail.rack()).toEqual([{ personId: "ann", name: "Ann", isFull: false }]);
    });
    it("keeps its holes for those who came last, in the order of names", () => {
        const { mail } = office();
        for (let i = 0; i < PIGEONHOLES + 2; i += 1)
            mail.arrive(`p${i}`, `Name ${9 - i}`, START + i);
        const names = mail.rack().map(({ name }) => name);
        expect(names).toHaveLength(PIGEONHOLES);
        expect(names).not.toContain("Name 9");
        expect(names).toEqual(names.toSorted());
    });
    it("survives a restart, cards too", () => {
        const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mail-")), "mail.json");
        const { mail } = office({ file });
        mail.arrive("ann", "Ann", START);
        expect(mail.post("ann", { from: "Bob", lines: ["Hello"], picture: 0, stamp: 0 })).toBe(true);
        expect(mail.post("nobody", { from: "Bob", lines: [], picture: 0, stamp: 0 })).toBe(false);
        mail.flush(START);
        expect(office({ file }).mail.rack()).toEqual([{ personId: "ann", name: "Ann", isFull: true }]);
    });
    it("writes nothing more once the office has closed around the people in it", async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mail-"));
        const { port, close } = await startOfficeServer({ port: 0, stateFile: path.join(dir, "hosts.json") });
        const ann = await TestSocket.connect(port);
        ann.send({ type: "join", name: "Ann", externalUserId: "ann" });
        await ann.waitFor("your_envelopes");
        await close();
        fs.rmSync(path.join(dir, "mail.json"));
        await new Promise((resolve) => setTimeout(resolve, 600));
        expect(fs.existsSync(path.join(dir, "mail.json"))).toBe(false);
    });
});
