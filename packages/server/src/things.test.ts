import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { type Course, RIDES, spareOf, type ThingRequest, type ThingSpot } from "@t3-office/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { startOfficeServer } from "./index.ts";
import { TestSocket } from "./testSocket.ts";

type MakeThing = Extract<ThingRequest, { type: "make_thing" }>;

const BICYCLE = "bicycle:entrance-1";
const SPOT = { at: [2, 0, 1], turn: [0, 0, 0, 1] } as const;

describe("a bicycle shared by the whole office", () => {
  const cleanups: Array<() => Promise<void> | void> = [];
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  async function join(port: number, name: string) {
    const socket = await TestSocket.connect(port);
    cleanups.push(() => socket.close());
    socket.send({ type: "join", name });
    const welcome = await socket.waitFor("welcome");
    const { x, y } = welcome.avatars.find(({ id }) => id === welcome.selfId)!;
    return { socket, id: welcome.selfId, x, y, things: welcome.things };
  }

  it("is seen by everybody where its rider took it and put it, also by those who come later", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const ann = await join(office.port, "Ann");
    const bob = await join(office.port, "Bob");
    const seen = (by: string) => ({ thing }: { thing: { place: { type: string; by?: string } } }) => thing.place.by === by;

    ann.socket.send({ type: "equip_mop", active: true });
    await bob.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === ann.id && avatar.holdingMop);
    ann.socket.send({ type: "take_thing", id: BICYCLE, x: ann.x + 20, y: ann.y, isUsed: true });
    await bob.socket.waitFor("thing_updated", seen(ann.id));
    await bob.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === ann.id && !avatar.holdingMop);

    bob.socket.send({ type: "take_thing", id: BICYCLE, x: bob.x, y: bob.y, isUsed: true });
    const refusal = await bob.socket.waitFor("thing_updated");
    expect(refusal.thing.place).toMatchObject({ by: ann.id });
    bob.socket.send({ type: "take_thing", id: "bicycle:entrance-2", x: bob.x + 900, y: bob.y, isUsed: true });
    expect((await bob.socket.waitFor("things_went_home")).ids).toEqual(["bicycle:entrance-2"]);

    ann.socket.send({ type: "hit_by_car", fallsForward: false });
    const frame = { area: "hall", isEast: false, isSouth: false };
    ann.socket.send({ type: "put_thing", id: BICYCLE, frame, spot: { at: [...SPOT.at], turn: [...SPOT.turn] }, flight: null });
    const dropped = await bob.socket.waitFor("thing_updated", ({ thing }) => thing.place.type === "left");
    expect(dropped.thing.place).toMatchObject({ frame, spot: SPOT });

    const carol = await join(office.port, "Carol");
    expect(carol.things).toEqual([dropped.thing]);
  });

  it("flies the same way for everybody, lies where it landed for those who come later, and rings for all", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const ann = await join(office.port, "Ann");
    const bob = await join(office.port, "Bob");
    const frame = { area: "hall", isEast: false, isSouth: false };
    const at = (x: number, y = 0): ThingSpot => ({ at: [x, y, 1], turn: [0, 0, 0, 1] });
    const flight = [at(0, 1), at(0.5, 1.2), at(1, 0.8), at(1.4)];
    const kick = { type: "kick_thing", id: "ball:one", x: ann.x, y: ann.y, frame, spot: at(1.4) } as const;

    ann.socket.send({ ...kick, flight: [at(0), at(30)] });
    ann.socket.send({ ...kick, x: ann.x + 900, flight });
    ann.socket.send({ ...kick, flight });
    const flown = await bob.socket.waitFor("thing_updated");
    expect(flown.thing.place).toMatchObject({ type: "left", flight, spot: at(1.4) });
    const carol = await join(office.port, "Carol");
    expect(carol.things).toEqual([{ ...flown.thing, place: { ...flown.thing.place, flight: null } }]);

    const departure = { frame, flight: [at(0, 1), at(0, 3), at(0, 5)] };
    bob.socket.send({ type: "take_thing", id: "party_balloon:one", x: bob.x, y: bob.y, isUsed: false });
    bob.socket.send({ type: "finish_thing", id: "party_balloon:one", departure });
    const released = await ann.socket.waitFor("thing_updated", ({ thing }) => thing.place.type === "gone");
    expect(released.thing.place).toMatchObject({ departure });
    const dora = await join(office.port, "Dora");
    expect(dora.things.find(({ id }) => id === "party_balloon:one")?.place).toMatchObject({ type: "gone", departure: null });

    bob.socket.send({ type: "signal_thing", id: "bicycle:one", signal: 3 });
    ann.socket.send({ type: "take_thing", id: "bicycle:one", x: ann.x, y: ann.y, isUsed: true });
    ann.socket.send({ type: "signal_thing", id: "bicycle:one", signal: 0 });
    expect(await bob.socket.waitFor("thing_signalled")).toMatchObject({ id: "bicycle:one", signal: 0 });
  });

  it("puts somebody on a ride of their own when an agent asks the rack for one", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const ann = await join(office.port, "Ann");
    ann.socket.send({ type: "place_furniture", kind: "ride_rack", x: ann.x, y: ann.y, rotation: 0 });
    const { furniture } = await ann.socket.waitFor("furniture_sync", (sync) => sync.furniture.some(({ kind }) => kind === "ride_rack"));
    const rack = furniture.find(({ kind }) => kind === "ride_rack")!;
    ann.socket.send({ type: "interact_furniture", furnitureId: rack.id });
    const { thing } = await ann.socket.waitFor("thing_updated");
    expect(RIDES.map((ride) => spareOf(ride, ann.id))).toContain(thing.id);
    expect(thing.place).toEqual({ type: "held", by: ann.id, isUsed: true });
  });

  it.each([["bookshelf", "book", false], ["coffee_table", "coffee", false], ["plant", "watering_can", true]] as const)("comes from the furniture it belongs to: %s", async (kind, lent, isUsed) => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const ann = await join(office.port, "Ann");
    ann.socket.send({ type: "place_furniture", kind, x: ann.x, y: ann.y, rotation: 0 });
    const { furniture } = await ann.socket.waitFor("furniture_sync", (sync) => sync.furniture.some((item) => item.kind === kind));
    ann.socket.send({ type: "interact_furniture", furnitureId: furniture.find((item) => item.kind === kind)!.id });
    const { thing } = await ann.socket.waitFor("thing_updated");
    expect(thing).toMatchObject({ id: spareOf(lent, ann.id), place: { type: "held", by: ann.id, isUsed } });
  });

  it("is made by two cooks at once, and both see the same dish", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const ann = await join(office.port, "Ann");
    const bob = await join(office.port, "Bob");
    const add: Omit<MakeThing, "what"> = { type: "make_thing", id: "ramen:counter-1", isKept: false, x: ann.x, y: ann.y, frame: { area: "street", isEast: false, isSouth: false }, spot: { at: [...SPOT.at], turn: [...SPOT.turn] }, flight: null };
    ann.socket.send({ ...add, x: ann.x + 900, what: "z" });
    ann.socket.send({ ...add, what: "b" });
    bob.socket.send({ ...add, x: bob.x, y: bob.y, what: "n" });
    const dishes = await Promise.all([ann, bob].map(({ socket }) => socket.waitFor("thing_updated", ({ thing }) => thing.made?.length === 2)));
    expect(dishes[0]!.thing).toEqual(dishes[1]!.thing);
    expect(dishes[0]!.thing.made!.map(({ what }) => what).sort()).toEqual(["b", "n"]);
  });

  it("stays where it was when the driver of a car loses the connection", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const ann = await join(office.port, "Ann");
    const bob = await join(office.port, "Bob");
    const course: Course = { clock: 1, at: [12, 0, 4], turn: [Math.PI / 2, 0, 0], heading: 0, speed: 9, gain: 0, bend: 0, spin: 0, steer: 0, lights: 1 };
    const drive = { type: "drive_thing", id: "motor:one", isSouth: true, course } as const;

    bob.socket.send(drive);
    ann.socket.send({ type: "take_thing", id: "motor:one", x: ann.x, y: ann.y, isUsed: true });
    ann.socket.send({ ...drive, course: { ...course, clock: 2 } });
    expect(await bob.socket.waitFor("thing_driven")).toMatchObject({ id: "motor:one", isSouth: true, course: { clock: 2 } });
    ann.socket.close();
    const left = await bob.socket.waitFor("thing_updated", ({ thing }) => thing.place.type === "left");
    expect(left.thing).toMatchObject({ id: "motor:one", place: { frame: { area: "street", isSouth: true }, spot: { at: [12, 0, 4] } } });
    const [, y, , w] = left.thing.place.type === "left" ? left.thing.place.spot.turn : [];
    expect(2 * Math.atan2(y!, w!)).toBeCloseTo(Math.PI / 2);
  });

  it("can be taken when the server starts again and its holder does not come back", async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "things-"));
    cleanups.push(() => fs.rmSync(folder, { recursive: true }));
    const options = { port: 0, allowPrivateHosts: true, stateFile: path.join(folder, "state.json") };
    const before = await startOfficeServer(options);
    const ann = await join(before.port, "Ann");
    ann.socket.send({ type: "take_thing", id: "motor:one", x: ann.x, y: ann.y, isUsed: true });
    await ann.socket.waitFor("thing_updated");
    await before.close();

    const after = await startOfficeServer(options);
    cleanups.push(() => after.close());
    const bob = await join(after.port, "Bob");
    expect(bob.things).toMatchObject([{ id: "motor:one", place: { by: ann.id } }]);
    bob.socket.send({ type: "take_thing", id: "motor:one", x: bob.x, y: bob.y, isUsed: true });
    expect((await bob.socket.waitFor("thing_updated")).thing.place).toMatchObject({ by: bob.id });
  });

  it("is shared by two hungry people, who never get the same slice", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const ann = await join(office.port, "Ann");
    const bob = await join(office.port, "Bob");
    for (const { socket, x, y } of [ann, bob]) socket.send({ type: "share_thing", id: "pizza:stone-1", kind: "pizza_slice", part: 2, x, y, frame: { area: "street", isEast: false, isSouth: false }, spot: { at: [...SPOT.at], turn: [...SPOT.turn] }, flight: null });
    const slices = await Promise.all([ann, bob].map(({ socket }) => socket.waitFor("thing_updated", ({ thing }) => thing.id === "pizza_slice:stone-1-2")));
    expect(slices[0]!.thing).toEqual(slices[1]!.thing);
    expect([ann.id, bob.id]).toContain(slices[0]!.thing.place.type === "held" && slices[0]!.thing.place.by);
  });

  it("hands everybody the photo that was taken and lets nobody print without a camera", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const ann = await join(office.port, "Ann");
    const bob = await join(office.port, "Bob");
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]);
    const camera = "instant_camera:picnic_blanket-1-5";
    const photo = (i: number) => `photo:${i.toString(16).padStart(8, "0")}`;
    const frame = { area: "hall", isEast: false, isSouth: false };
    const spot: ThingSpot = { at: [2, 0, 1], turn: [0, 0, 0, 1] };
    const snap = (i: number) => ({ type: "snap_thing", id: camera, photo: photo(i), jpeg: jpeg.toString("base64"), frame, spot, flight: null }) as const;

    bob.socket.send(snap(99));
    ann.socket.send({ type: "take_thing", id: camera, x: ann.x, y: ann.y, isUsed: false });
    ann.socket.send(snap(0));
    const { thing } = await bob.socket.waitFor("thing_updated", (message) => message.thing.id.startsWith("photo:"));
    expect(thing).toMatchObject({ id: photo(0), place: { type: "left", spot } });
    const shown = await fetch(`http://127.0.0.1:${office.port}/api/office-attachments/${thing.picture}`);
    expect(shown.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await shown.arrayBuffer())).toEqual(jpeg);

    bob.socket.send({ type: "take_thing", id: photo(0), x: bob.x, y: bob.y, isUsed: false });
    bob.socket.send({ type: "write_thing", id: photo(0), note: "us" });
    bob.socket.send({ type: "put_thing", id: photo(0), frame, spot, flight: null });
    const hung = await ann.socket.waitFor("thing_updated", (message) => message.thing.note === "us" && message.thing.place.type === "left");
    expect(hung.thing.picture).toBe(thing.picture);

    bob.socket.send({ type: "take_thing", id: photo(99), x: bob.x, y: bob.y, isUsed: false });
    await bob.socket.waitFor("things_went_home", ({ ids }) => ids.includes(photo(99)));
  });
});
