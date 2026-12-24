import { afterEach, describe, expect, it } from "vitest";
import { startOfficeServer } from "./index.ts";
import { TestSocket } from "./testSocket.ts";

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

    ann.socket.send({ type: "hit_by_car" });
    const frame = { area: "hall", isEast: false, isSouth: false };
    ann.socket.send({ type: "put_thing", id: BICYCLE, frame, spot: { at: [...SPOT.at], turn: [...SPOT.turn] } });
    const dropped = await bob.socket.waitFor("thing_updated", ({ thing }) => thing.place.type === "left");
    expect(dropped.thing.place).toMatchObject({ frame, spot: SPOT });

    const carol = await join(office.port, "Carol");
    expect(carol.things).toEqual([dropped.thing]);
  });
});
