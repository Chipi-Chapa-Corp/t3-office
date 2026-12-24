import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startOfficeServer } from "./index.js";
import { ANSWERS_WITHIN_MS, ASKS_EVERY_MS, StreetWatch } from "./streetWatch.js";
import { TestSocket } from "./testSocket.js";
function office() {
    const asked = [];
    const heard = {};
    const isDeaf = new Set();
    let isCabOut = false;
    const report = () => ({ town: 1, time: Date.now() / 1000, late: [] });
    const watch = new StreetWatch({
        ask: (page) => {
            asked.push(page);
            if (!isDeaf.has(page))
                setTimeout(() => watch.hear(page, report()), 50);
        },
        tell: (page, news) => void (heard[page] ??= []).push(news),
        isAloneWorthAsking: () => isCabOut,
    });
    const sendCab = () => {
        isCabOut = true;
        watch.wake();
    };
    return { watch, asked, heard, isDeaf, report, sendCab };
}
describe("one page tells the others where the late cars are", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    it("asks nobody while somebody is alone", async () => {
        const { watch, asked } = office();
        watch.join("ann");
        await vi.advanceTimersByTimeAsync(ASKS_EVERY_MS * 3);
        expect(asked).toEqual([]);
    });
    it("asks somebody who is alone as soon as a cab is out", async () => {
        const { watch, asked, heard, sendCab } = office();
        watch.join("ann");
        sendCab();
        await vi.advanceTimersByTimeAsync(ASKS_EVERY_MS * 2.5);
        expect(asked.length).toBeGreaterThan(2);
        watch.leave("ann");
        watch.join("ann again");
        expect(heard["ann again"]).toHaveLength(1);
    });
    it("asks the longest present page and tells everybody else, a newcomer at once", async () => {
        const { watch, asked, heard } = office();
        for (const page of ["ann", "bob"])
            watch.join(page);
        await vi.advanceTimersByTimeAsync(60);
        expect(heard).toEqual({ bob: [expect.objectContaining({ town: 1 })] });
        watch.join("eve");
        expect(heard["eve"]).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(ASKS_EVERY_MS * 2.5);
        expect(new Set(asked)).toEqual(new Set(["ann"]));
        expect(heard["ann"]).toBeUndefined();
        expect(heard["eve"].length).toBeGreaterThan(2);
    });
    it("goes on to the next page when the asked one is asleep, tells an old story or leaves", async () => {
        const { watch, asked, heard, isDeaf, report } = office();
        isDeaf.add("ann");
        for (const page of ["ann", "bob", "eve"])
            watch.join(page);
        watch.hear("ann", { ...report(), time: Date.now() / 1000 - 60 });
        watch.hear("eve", report());
        await vi.advanceTimersByTimeAsync(ANSWERS_WITHIN_MS + 60);
        expect(asked).toEqual(["ann", "bob"]);
        expect(heard["ann"]).toHaveLength(1);
        isDeaf.add("bob");
        await vi.advanceTimersByTimeAsync(ASKS_EVERY_MS);
        expect(asked.at(-1)).toBe("bob");
        watch.leave("bob");
        expect(asked.at(-1)).toBe("eve");
    });
    it("does not pester a room full of sleeping pages", async () => {
        const { watch, asked, isDeaf } = office();
        for (const page of ["ann", "bob"]) {
            isDeaf.add(page);
            watch.join(page);
        }
        await vi.advanceTimersByTimeAsync(60_000);
        expect(asked.length).toBeLessThan(70);
    });
});
it("passes the late cars of the first page on to a page that comes later, over the wire", async () => {
    const server = await startOfficeServer({ port: 0 });
    const enter = async (name) => {
        const socket = await TestSocket.connect(server.port);
        socket.send({ type: "join", name });
        await socket.waitFor("welcome");
        return socket;
    };
    const [ann, bob] = [await enter("Ann"), await enter("Bob")];
    await ann.waitFor("street_asked");
    const report = { town: 7, time: Date.now() / 1000, late: [{ vehicle: 3, isHired: false, trip: 12, setOff: 100.5, at: 48.25, speed: 0, called: 0, stood: 0, granted: 1 }] };
    ann.send({ type: "street_report", report });
    expect(await bob.waitFor("street_reported")).toEqual({ type: "street_reported", report });
    const eve = await enter("Eve");
    expect(await eve.waitFor("street_reported")).toEqual({ type: "street_reported", report });
    for (const page of [ann, bob, eve])
        page.close();
    await server.close();
});
