import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MOST_MADE, roomArea, WORLD_SCALE } from "@t3-office/protocol";
import { buildOfficeLayout } from "./layout.js";
import { ABANDONED_AFTER_MS, HOLDER_GRACE_MS, MOST_LYING, REFILLED_AFTER_MS, ThingRegistry } from "./thingRegistry.js";
const BICYCLE = "bicycle:entrance-1";
const layoutOf = (count) => buildOfficeLayout(Array.from({ length: count }, (_, i) => ({
    id: `t-${i}`,
    hostId: "host",
    projectId: "project",
    projectName: "project",
    title: `Room ${i}`,
    status: "running",
    updatedAt: "2026-12-24T18:00:00Z",
    model: "model",
    provider: "claude",
    branch: null,
    lastActivity: null,
    subagents: [],
})));
const layout = layoutOf(2);
const folders = [];
function put(area, at = [1, 0, 1], corner = {}) {
    return { id: BICYCLE, frame: { area, isEast: false, isSouth: false, ...corner }, spot: { at, turn: [0, 0, 0, 1] }, flight: null };
}
function open(present, stateFile = null, isWatched = () => false) {
    let now = 1_000_000;
    const things = new ThingRegistry(stateFile, () => now);
    const surroundings = { layout, isPresent: (id) => present.includes(id), isWatched };
    return {
        things,
        after(ms, shape = layout) {
            things.sendHome({ ...surroundings, layout: shape });
            now += ms;
            return things.sendHome({ ...surroundings, layout: shape });
        },
    };
}
afterEach(() => {
    for (const folder of folders.splice(0))
        fs.rmSync(folder, { recursive: true });
});
describe("things people move", () => {
    it("lets only the holder bring a thing back, and it is home again", () => {
        const { things } = open(["ann", "bob"]);
        things.take(BICYCLE, "ann", true);
        expect(things.bringBack(BICYCLE, "bob")).toEqual([]);
        expect(things.heldBy("ann")?.id).toBe(BICYCLE);
        expect(things.bringBack(BICYCLE, "ann")).toEqual([BICYCLE]);
        expect(things.get(BICYCLE)).toBeNull();
    });
    it("grow back at once under a running watering can, and only what was picked and eaten", () => {
        const { things } = open(["ann", "bob"]);
        const [can, eaten, dropped] = ["watering_can:park-1", "tomato:vegetable_bed-1-1", "tomato:vegetable_bed-1-2"];
        things.take(eaten, "ann", false);
        things.finish({ id: eaten, departure: null }, "ann");
        things.take(dropped, "ann", false);
        things.put({ ...put("hall"), id: dropped }, "ann");
        const water = (by) => things.water({ id: can, ids: [eaten, eaten, dropped] }, by);
        things.take(can, "bob", false);
        expect(water("bob")).toEqual([]);
        things.use({ id: can, step: 0, isUsed: true }, "bob");
        expect(water("ann")).toEqual([]);
        expect(water("bob")).toEqual([eaten]);
        expect(things.get(eaten)).toBeNull();
        expect(things.get(dropped)?.place.type).toBe("left");
    });
    it("belong to one person at a time, and a person has one pair of hands", () => {
        const { things } = open(["ann", "bob"]);
        expect(things.take(BICYCLE, "ann", true)?.place).toEqual({ type: "held", by: "ann", isUsed: true });
        expect(things.take(BICYCLE, "bob", true)).toBeNull();
        expect(things.take("bicycle:entrance-2", "ann", true)).toBeNull();
        expect(things.use({ id: BICYCLE, step: 0, isUsed: false }, "bob")).toBeNull();
        expect(things.put(put("hall"), "bob")).toBeNull();
        expect(things.put(put("hall"), "ann")?.place.type).toBe("left");
        expect(things.take(BICYCLE, "bob", false)?.place).toMatchObject({ by: "bob" });
    });
    it("stay where they were left after a restart", () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "things-"));
        folders.push(folder);
        const file = path.join(folder, "things.json");
        const before = open(["ann"], file).things;
        const left = put("hall", [5, 0, 2]);
        before.take(BICYCLE, "ann", true);
        before.put(left, "ann");
        expect(open([], file).things.get(BICYCLE)?.place).toMatchObject({ type: "left", frame: left.frame, spot: left.spot });
    });
    it("remember how far somebody got with them, whoever has them next", () => {
        const { things } = open(["ann", "bob"]);
        things.take("book:one", "ann", false);
        things.use({ id: "book:one", step: 7, isUsed: true }, "ann");
        things.put({ ...put("hall"), id: "book:one" }, "ann");
        expect(things.take("book:one", "bob", false)?.step).toBe(7);
    });
    it("keep what was written on them until they go home, and only the holder may write", () => {
        const { things } = open(["ann", "bob"]);
        const plane = "paper_plane:table";
        things.take(plane, "ann", false);
        expect(things.write({ id: plane, note: "No" }, "bob")).toBeNull();
        expect(things.write({ id: plane, note: "Lunch?" }, "ann")).toMatchObject({ note: "Lunch?", place: { by: "ann" } });
        things.put({ ...put("hall"), id: plane }, "ann");
        expect(things.take(plane, "bob", false)).toMatchObject({ note: "Lunch?" });
        expect(things.list()[0]).toMatchObject({ id: plane, note: "Lunch?" });
    });
    it("are gone once finished, for everybody, until the shelf is filled again", () => {
        const { things, after } = open(["ann", "bob"]);
        const apple = "apple:one";
        expect(things.finish({ id: apple, departure: null }, "ann")).toBeNull();
        things.take(apple, "ann", false);
        expect(things.finish({ id: apple, departure: null }, "bob")).toBeNull();
        expect(things.finish({ id: apple, departure: null }, "ann")?.place.type).toBe("gone");
        expect(things.take(apple, "bob", false)).toBeNull();
        expect(things.kick({ ...put("street"), id: apple })).toBeNull();
        expect(after(REFILLED_AFTER_MS - 1)).toEqual([]);
        expect(after(1)).toEqual([apple]);
        expect(things.take(apple, "bob", false)?.step).toBe(0);
    });
    it("leave the hands free while worn, one at a time", () => {
        const { things, after } = open(["ann"]);
        things.take("hat:one", "ann", false);
        expect(things.wear("hat:one", "bob", true)).toBeNull();
        expect(things.wear("hat:one", "ann", true)?.place).toEqual({ type: "worn", by: "ann" });
        expect(things.take("hat:one", "bob", false)).toBeNull();
        things.take("hat:two", "ann", false);
        expect(things.wear("hat:two", "ann", true)).toBeNull();
        expect(things.wear("hat:one", "ann", false)).toBeNull();
        things.put({ ...put("hall"), id: "hat:two" }, "ann");
        expect(things.wear("hat:one", "ann", false)?.place).toMatchObject({ type: "held", by: "ann" });
        expect(after(HOLDER_GRACE_MS)).toEqual([]);
    });
    it("can be kicked by anybody unless somebody holds them", () => {
        const { things } = open(["ann", "bob"]);
        const kicked = { ...put("street"), id: "ball:one" };
        expect(things.kick(kicked)?.place.type).toBe("left");
        things.take("ball:one", "ann", false);
        expect(things.kick(kicked)).toBeNull();
        expect(things.heldBy("ann")?.id).toBe("ball:one");
    });
    it("are counted up one by one unless somebody holds them, and forget the score when they go home", () => {
        const { things, after } = open(["ann"]);
        const board = { ...put("street"), id: "tally:hoop" };
        expect([1, 2, 3].map(() => things.count(board)?.step)).toEqual([1, 2, 3]);
        things.take(board.id, "ann", false);
        expect(things.count(board)).toBeNull();
        things.put(board, "ann");
        expect(things.count(board)?.step).toBe(4);
        expect(after(ABANDONED_AFTER_MS)).toEqual([board.id]);
        expect(things.count(board)?.step).toBe(1);
    });
    it("are made by several people without losing a step, remember when each was done, and start afresh at home", () => {
        const { things, after } = open(["ann", "bob"]);
        const bowl = { ...put("street"), id: "ramen:counter-1" };
        const doneTo = (what, by) => things.make({ ...bowl, what, isKept: false }, by)?.made?.map((step) => step.what).join("");
        expect(doneTo("b", "ann")).toBe("b");
        after(5_000);
        expect(doneTo("n", "bob")).toBe("bn");
        const [broth, noodles] = things.get(bowl.id).made;
        expect(noodles.at - broth.at).toBe(5_000);
        things.take(bowl.id, "ann", false);
        expect(doneTo("e", "bob")).toBeUndefined();
        expect(doneTo("e", "ann")).toBe("bne");
        expect(things.heldBy("ann")?.id).toBe(bowl.id);
        expect(things.put(bowl, "ann")?.made).toHaveLength(3);
        expect(after(ABANDONED_AFTER_MS)).toEqual([bowl.id]);
        expect(doneTo("n", "ann")).toBe("n");
        while (things.get(bowl.id).made.length < MOST_MADE)
            things.make({ ...bowl, what: "n", isKept: false }, "ann");
        expect(things.make({ ...bowl, what: "n", isKept: false }, "ann")).toBeNull();
    });
    it("keep what somebody made of them when they go home, and can be taken again", () => {
        const { things, after } = open(["ann"]);
        const vase = { ...put("street"), id: "vase:rack-1" };
        things.take(vase.id, "ann", false);
        things.make({ ...vase, what: "9abc", isKept: true }, "ann");
        things.make({ ...vase, what: "fired", isKept: false }, "ann");
        things.put(vase, "ann");
        expect(after(ABANDONED_AFTER_MS)).toEqual([vase.id]);
        expect(things.get(vase.id)).toMatchObject({ made: [{ what: "9abc" }, { what: "fired" }], place: { type: "home" } });
        expect(after(ABANDONED_AFTER_MS)).toEqual([]);
        expect(things.take(vase.id, "ann", false)?.made).toHaveLength(2);
        expect(things.bringBack(vase.id, "ann")).toEqual([vase.id]);
        expect(things.get(vase.id)).toMatchObject({ made: [{ what: "9abc" }, { what: "fired" }], place: { type: "home" } });
        things.take(vase.id, "ann", false);
        things.finish({ id: vase.id, departure: null }, "ann");
        expect(after(REFILLED_AFTER_MS)).toEqual([vase.id]);
        expect(things.get(vase.id)?.made).toHaveLength(2);
        things.take(vase.id, "ann", false);
        expect(things.make({ ...vase, what: "9xyz", isKept: true }, "ann")?.made).toMatchObject([{ what: "9xyz" }]);
    });
    it("are shared in pieces that carry what was done to the whole, each piece once and only into empty hands", () => {
        const { things, after } = open(["ann", "bob"]);
        const pizza = { ...put("street"), id: "pizza:stone-1" };
        const slice = (part, by) => things.share({ ...pizza, kind: "pizza_slice", part }, by);
        things.make({ ...pizza, what: "oven", isKept: false }, "ann");
        const [rest, piece] = slice(3, "ann");
        expect(piece).toMatchObject({ id: "pizza_slice:stone-1-3", made: [{ what: "oven" }], place: { type: "held", by: "ann" } });
        expect(rest.made.map(({ what }) => what)).toEqual(["oven", "shared3"]);
        expect(slice(4, "ann")).toBeNull();
        expect(slice(3, "bob")).toBeNull();
        things.take(pizza.id, "bob", false);
        things.put({ ...pizza, id: piece.id }, "ann");
        expect(slice(4, "ann")?.[0].place).toMatchObject({ type: "held", by: "bob" });
        things.finish({ id: pizza.id, departure: null }, "bob");
        expect(slice(5, "bob")).toBeNull();
        expect(after(REFILLED_AFTER_MS)).toEqual([pizza.id]);
        expect(slice(3, "bob")).toBeNull();
        expect(slice(6, "bob")?.[1].made).toEqual([]);
    });
    it("wait for a holder who lost the connection, then go home", () => {
        const { things, after } = open(["bob"]);
        things.take(BICYCLE, "ann", true);
        things.take("bicycle:entrance-2", "bob", true);
        expect(after(HOLDER_GRACE_MS - 1)).toEqual([]);
        expect(things.heldBy("ann")?.id).toBe(BICYCLE);
        expect(after(1)).toEqual([BICYCLE]);
        expect(things.list().map(({ id }) => id)).toEqual(["bicycle:entrance-2"]);
    });
    it("go home from the street and the lawn after a while but stay in the office", () => {
        const room = roomArea(layout.rooms[0].id);
        const onTheLawn = [-2, 0, 1];
        for (const [area, isLeft, at] of [["street", true], ["skatepark", true], ["hall", false], ["patio", false], [room, false], ["hall", true, onTheLawn], [room, true, onTheLawn]]) {
            const { things, after } = open(["ann"]);
            things.take(BICYCLE, "ann", false);
            things.put(put(area, at), "ann");
            expect(after(ABANDONED_AFTER_MS - 1)).toEqual([]);
            expect(after(1)).toEqual(isLeft ? [BICYCLE] : []);
        }
    });
    it("go home when their room is gone for good or another room was built over them, not while rooms are still loading", () => {
        const second = layout.rooms[1];
        const hall = layout.hallwayRect;
        const inside = [(second.rect.x + second.rect.w / 2 - hall.x) * WORLD_SCALE, 0, (second.rect.y + second.rect.h / 2 - hall.y) * WORLD_SCALE];
        for (const [spot, shape] of [[put(roomArea(second.id)), layoutOf(1)], [put("hall", inside), layout]]) {
            const { things, after } = open(["ann"]);
            things.take(BICYCLE, "ann", false);
            things.put(spot, "ann");
            expect(after(1_000, shape)).toEqual([]);
            expect(after(ABANDONED_AFTER_MS, shape)).toEqual([BICYCLE]);
        }
    });
    it("stay where they lie as long as somebody is around to see them go", () => {
        let isWatched = true;
        const { things, after } = open(["ann"], null, () => isWatched);
        things.take(BICYCLE, "ann", false);
        things.put(put("street"), "ann");
        expect(after(ABANDONED_AFTER_MS * 2)).toEqual([]);
        isWatched = false;
        after(0);
        expect(things.get(BICYCLE)).toBeNull();
    });
    it("do not pile up when they came off a shelf: the ones lying longest go back first, never one in somebody's hands", () => {
        const watched = "goods:fruit_stall-0-0-0-3";
        const { things, after } = open(["ann", "bob"], null, (id) => id === watched);
        const most = MOST_LYING.goods;
        const ids = Array.from({ length: most + 5 }, (_, i) => `goods:fruit_stall-0-0-0-${i + 1}`);
        things.take("goods:bread_rack-0-0-0-1", "bob", false);
        things.take(BICYCLE, "ann", false);
        things.put(put("hall"), "ann");
        for (const id of ids) {
            things.take(id, "ann", false);
            things.put({ ...put("hall"), id }, "ann");
            after(1);
        }
        expect(things.list()).toHaveLength(most + 3);
        expect([1, 2, 4, 5, 6].map((i) => things.get(`goods:fruit_stall-0-0-0-${i}`))).toEqual([null, null, null, null, expect.anything()]);
        expect(things.get(watched)).not.toBeNull();
        expect(things.heldBy("bob")?.id).toBe("goods:bread_rack-0-0-0-1");
    });
    it("keep only the newest photos", () => {
        const { things, after } = open(["ann"]);
        const camera = "instant_camera:picnic_blanket-1-5";
        things.take(camera, "ann", false);
        const { id: _bicycle, ...landing } = put("hall");
        const photos = Array.from({ length: MOST_LYING.photo + 1 }, (_, i) => `photo:${i}`);
        for (const photo of photos) {
            things.snap({ id: camera, photo, picture: "picture", ...landing }, "ann");
            after(1);
        }
        expect(things.list().map(({ id }) => id)).toEqual([camera, ...photos.slice(1)]);
    });
    it("do not fill the town up even while somebody stands there and watches", () => {
        const { things, after } = open(["ann"], null, () => true);
        const hardLimit = MOST_LYING.goods * 2;
        for (let i = 0; i <= hardLimit; i += 1) {
            const id = `goods:fruit_stall-0-0-0-${i + 1}`;
            things.take(id, "ann", false);
            things.put({ ...put("hall"), id }, "ann");
            after(1);
        }
        expect(things.list()).toHaveLength(hardLimit);
        expect(things.get("goods:fruit_stall-0-0-0-1")).toBeNull();
    });
    it("are given back by whoever holds or wears them, and by nobody else", () => {
        const { things } = open(["ann", "bob"]);
        things.take("straw_hat:one", "ann", false);
        things.wear("straw_hat:one", "ann", true);
        expect(things.bringBack("straw_hat:one", "bob")).toEqual([]);
        expect(things.bringBack("straw_hat:one", "ann")).toEqual(["straw_hat:one"]);
        expect(things.list()).toEqual([]);
    });
});
