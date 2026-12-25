import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { LIST_EVERY_MS, OpenPages, PICTURE_EVERY_MS } from "./openPages.js";
const THREAD = { hostId: "h", threadId: "t" };
const page = (id, hasStream = true) => ({ id, title: `secret ${id}`, address: `https://secret.test/${id}`, state: "open", hasStream, updatedAt: "2026-12-24T10:00:00Z" });
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
function office(open = [page("a"), page("b", false)], file = null) {
    const sent = [];
    const streams = [];
    const around = { open, readers: new Set(["ann", "bob"]) };
    const pages = new OpenPages(file, {
        ownsHost: (socketId) => socketId === "ann",
        mayRead: (socketId) => around.readers.has(socketId),
        list: async () => around.open,
        watch: async (_host, _thread, pageId, width, onPicture, onGone) => {
            const stream = { name: `${pageId}:${width}`, paint: (byte) => onPicture(new Uint8Array([byte])), drop: onGone, asked: 0, isStopped: false };
            streams.push(stream);
            return { next: () => void (stream.asked += 1), stop: () => void (stream.isStopped = true) };
        },
        send: (to, news) => sent.push({ to, news }),
    });
    const look = async (socketId, large = null) => {
        pages.handle({ type: "watch_pages", boards: [THREAD], large: large ? { ...THREAD, pageId: large } : null }, socketId);
        await vi.advanceTimersByTimeAsync(0);
    };
    const running = () => streams.filter(({ isStopped }) => !isStopped).map(({ name }) => name);
    const heard = (socketId) => sent.filter(({ to }) => to === socketId).map(({ news }) => news);
    const share = (socketId, isShared) => pages.handle({ type: "share_pages", ...THREAD, isShared }, socketId);
    return { pages, around, streams, look, running, heard, share };
}
describe("who sees the pages of a thread", () => {
    it("remembers what was shared, also when the disk fills up while it is saved", async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-pages-"));
        onTestFinished(() => fs.rmSync(folder, { recursive: true }));
        const file = path.join(folder, "shared-pages.json");
        const { share } = office([], file);
        share("ann", true);
        const { writeFileSync } = fs;
        const fullDisk = vi.spyOn(fs, "writeFileSync").mockImplementation((target, text, options) => {
            writeFileSync(target, String(text).slice(0, 1), options);
            throw new Error("ENOSPC");
        });
        expect(() => share("ann", true)).toThrow("ENOSPC");
        fullDisk.mockRestore();
        const { look, heard } = office([], file);
        await look("bob");
        expect(heard("bob")).toMatchObject([{ isShared: true }]);
    });
    it("shows them to the owner, and only blank windows to others", async () => {
        const { look, heard, streams } = office();
        await look("bob");
        expect(streams).toEqual([]);
        await look("ann");
        streams[0].paint(1);
        expect(heard("ann")[0]).toMatchObject({ count: 2, pages: [{ id: "a" }, { id: "b" }], isOwn: true });
        expect(heard("bob")).toEqual([{ type: "pages_shown", ...THREAD, count: 2, pages: null, isShared: false, isOwn: false }]);
    });
    it("shows them to readers of the thread while the owner shares them, and to nobody else", async () => {
        const { look, heard, share, running } = office();
        await look("bob");
        await look("eve");
        share("bob", true);
        expect(running()).toEqual([]);
        share("ann", true);
        await vi.advanceTimersByTimeAsync(0);
        expect(heard("bob").at(-1)).toMatchObject({ pages: [{ id: "a" }, { id: "b" }], isShared: true });
        expect(running()).toEqual(["a:480"]);
        expect(JSON.stringify(heard("eve"))).not.toContain("secret");
        share("ann", false);
        expect(heard("bob").at(-1)).toMatchObject({ pages: null });
        expect(running()).toEqual([]);
    });
    it("stops at once for a reader who may no longer read", async () => {
        const { look, share, around, pages, running, heard } = office();
        share("ann", true);
        await look("bob");
        expect(running()).toEqual(["a:480"]);
        around.readers.delete("bob");
        pages.recheck();
        expect(running()).toEqual([]);
        expect(heard("bob").at(-1)).toMatchObject({ pages: null });
    });
});
describe("the load on the computer of the owner", () => {
    it("is one stream for a page however many look, and none when nobody does", async () => {
        const { look, share, pages, running, streams, heard } = office();
        share("ann", true);
        await look("ann");
        streams[0].paint(1);
        await look("bob");
        expect(running()).toEqual(["a:480"]);
        expect(heard("bob").filter(({ type }) => type === "page_pictured")).toHaveLength(1);
        pages.leave("ann");
        expect(running()).toEqual(["a:480"]);
        pages.leave("bob");
        expect(running()).toEqual([]);
        expect(vi.getTimerCount()).toBe(0);
    });
    it("asks for the next picture only after a pause", async () => {
        const { look, streams } = office();
        await look("ann");
        streams[0].paint(1);
        await vi.advanceTimersByTimeAsync(PICTURE_EVERY_MS.small - 1);
        expect(streams[0].asked).toBe(0);
        await vi.advanceTimersByTimeAsync(1);
        expect(streams[0].asked).toBe(1);
    });
    it("sends the large picture only to the one who opened it", async () => {
        const { look, share, running, streams, heard } = office();
        share("ann", true);
        await look("ann", "a");
        await look("bob");
        expect(running().toSorted()).toEqual(["a:1280", "a:480"]);
        streams.find(({ name }) => name === "a:1280").paint(1);
        const large = (socketId) => heard(socketId).filter((news) => news.type === "page_pictured" && news.size === "large");
        expect([large("ann").length, large("bob").length]).toEqual([1, 0]);
        await look("ann");
        expect(running()).toEqual(["a:480"]);
    });
    it("lets a closed page go and picks a lost stream up again", async () => {
        const { look, around, running, streams, heard } = office();
        await look("ann");
        streams[0].drop();
        expect(running()).toEqual([]);
        await vi.advanceTimersByTimeAsync(LIST_EVERY_MS);
        expect(running()).toEqual(["a:480"]);
        around.open = [];
        await vi.advanceTimersByTimeAsync(LIST_EVERY_MS);
        expect(running()).toEqual([]);
        expect(heard("ann").at(-1)).toMatchObject({ count: 0, pages: [] });
    });
});
