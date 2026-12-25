import { CAB_SEAT } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CabRank } from "./cabRank.js";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
const order = (vehicle, along = 40) => ({ town: 1, vehicle, lane: 0, skip: 0, turns: [], stays: [{ lane: 0, along, hold: 10 }], at: 12, speed: 8 });
describe("who tells a cab where to go", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    const rank = () => {
        const passengers = [];
        const cabs = new CabRank(() => passengers);
        const sit = (id, vehicle, place = 0) => void passengers.push({ id, sittingOnId: `${CAB_SEAT}${vehicle}-${place}` });
        const report = (...numbers) => ({
            town: 1,
            time: Date.now() / 1000,
            late: numbers.map((trip) => ({ vehicle: 4, isHired: true, trip, setOff: 0, at: 1, speed: 1, called: 0, stood: 0, granted: 0 })),
        });
        return { cabs, sit, report };
    };
    it("lets the one who whistled first have it, and only passengers once somebody is aboard", () => {
        const { cabs, sit } = rank();
        expect(cabs.take("ann", order(4))).not.toBeNull();
        expect(cabs.take("bob", order(4))).toBeNull();
        expect(cabs.take("bob", order(5))).not.toBeNull();
        sit("ann", 4);
        vi.advanceTimersByTime(60_000);
        expect(cabs.take("bob", order(4))).toBeNull();
        sit("bob", 4, 1);
        expect(cabs.take("bob", order(4, 90))?.stays[0]?.along).toBe(90);
        expect(cabs.take("ann", order(4, 70))?.stays[0]?.along).toBe(70);
        expect(cabs.jobs.map(({ vehicle, stays }) => [vehicle, stays[0].along])).toEqual([[4, 70], [5, 40]]);
    });
    it("numbers every order anew, so that nobody takes an old one for the present one", () => {
        const { cabs } = rank();
        const numbers = [1, 2, 3].map(() => cabs.take("ann", order(4)).number);
        expect(new Set(numbers).size).toBe(3);
    });
    it("forgets a cab when nobody drives it any more, but not before anybody could tell", () => {
        const { cabs, report } = rank();
        const { number } = cabs.take("ann", order(4));
        cabs.hear(report());
        vi.advanceTimersByTime(5_000);
        cabs.hear(report(number));
        expect(cabs.jobs).toHaveLength(1);
        cabs.hear(report());
        expect(cabs.jobs).toEqual([]);
    });
});
it("tells everybody about a cab, also somebody who comes later, over the wire", async () => {
    const server = await startOfficeServer({ port: 0 });
    const enter = async (name) => {
        const socket = await TestSocket.connect(server.port);
        socket.send({ type: "join", name });
        await socket.waitFor("welcome");
        return socket;
    };
    const ann = await enter("Ann");
    ann.send({ type: "order_cab", order: order(4) });
    const { job } = await ann.waitFor("cab_ordered");
    expect(job).toMatchObject(order(4));
    await ann.waitFor("street_asked");
    const bob = await enter("Bob");
    expect((await bob.waitFor("cab_ordered")).job).toEqual(job);
    for (const page of [ann, bob])
        page.close();
    await server.close();
});
