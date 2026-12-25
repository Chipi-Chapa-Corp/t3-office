import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FurnitureKind } from "@t3-office/protocol";
import { expect, it, onTestFinished } from "vitest";
import { startOfficeServer } from "./index.ts";
import { TestSocket } from "./testSocket.ts";

async function start(stateFile: string) {
  const office = await startOfficeServer({ port: 0, stateFile });
  let closing: Promise<void> | null = null;
  const close = () => (closing ??= office.close({ stayInVoiceChannel: true }));
  onTestFinished(close);
  return { port: office.port, close };
}

function createState(): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-carried-"));
  onTestFinished(() => fs.rmSync(folder, { recursive: true, force: true }));
  return path.join(folder, "hosts.json");
}

async function join(port: number) {
  const socket = await TestSocket.connect(port);
  onTestFinished(() => socket.close());
  socket.send({ type: "join", name: "ann", externalUserId: "ann" });
  const welcome = await socket.waitFor("welcome");
  const { x, y } = welcome.avatars.find(({ id }) => id === welcome.selfId)!;
  const place = async (kind: FurnitureKind) => {
    socket.send({ type: "place_furniture", kind, x, y, rotation: 0 });
    const { furniture } = await socket.waitFor("furniture_sync", (sync) => sync.furniture.some((item) => item.kind === kind));
    return furniture.find((item) => item.kind === kind)!.id;
  };
  const pickUpChair = async () => {
    socket.send({ type: "pickup_furniture", furnitureId: await place("armchair") });
    await socket.waitFor("avatar_updated", ({ avatar }) => avatar.carriedFurnitureKind === "armchair");
    await socket.waitFor("furniture_sync", ({ furniture }) => !furniture.some(({ kind }) => kind === "armchair"));
  };
  return { socket, welcome, place, pickUpChair };
}

it.each(["the bucket", "the shortcut"])("puts a carried chair down when its bearer takes the mop from %s", async (from) => {
  const { port } = await start(createState());
  const { socket, place, pickUpChair } = await join(port);
  const bucket = await place("mop_bucket");
  await pickUpChair();
  socket.send(from === "the bucket" ? { type: "interact_furniture", furnitureId: bucket } : { type: "equip_mop", active: true });
  const { avatar } = await socket.waitFor("avatar_updated", ({ avatar }) => avatar.holdingMop);
  expect(avatar.carriedFurnitureKind).toBeNull();
  const { furniture } = await socket.waitFor("furniture_sync");
  expect(furniture.map(({ kind }) => kind).toSorted()).toEqual(["armchair", "mop_bucket"]);
});

it("hands a carried chair over to the next version of the server, once", async () => {
  const state = createState();
  const before = await start(state);
  const { pickUpChair } = await join(before.port);
  await pickUpChair();
  const closed = before.close();
  const after = await start(state);
  await closed;
  const { welcome } = await join(after.port);
  expect(welcome.furniture.map(({ kind }) => kind)).toEqual(["armchair"]);
  expect(JSON.parse(fs.readFileSync(state, "utf8")).furniture).toHaveLength(1);
});
