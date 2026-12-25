import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { startOfficeServer } from "./index.ts";
import { TestSocket } from "./testSocket.ts";

const seat = (index: number, kind: "human" | "bot", id: string) => ({ index, kind, id, name: id, ready: true });

async function openTable() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-tables-"));
  const office = await startOfficeServer({ port: 0, stateFile: path.join(folder, "hosts.json") });
  onTestFinished(async () => {
    await office.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  const visit = async (name: string) => {
    const { socket, welcome } = await TestSocket.join(office.port, name, { externalUserId: name });
    const tell = (payload: Record<string, unknown>) =>
      socket.send({ type: "minigame_event", furnitureId: table.id, kind: "chess_table", payload });
    return {
      id: welcome.selfId,
      play: (rival: ReturnType<typeof seat>, isLeaving = false) =>
        tell({ type: "table_snapshot", phase: "playing", matchId: 7, hostActorId: welcome.selfId, slots: [seat(0, "human", welcome.selfId), rival], isLeaving }),
      open: () => tell({ type: "spectate_request" }),
      told: (type: string, timeoutMs?: number) => socket.waitFor("minigame_event", ({ payload }) => payload.type === type, timeoutMs),
    };
  };
  const builder = await TestSocket.join(office.port, "builder", { externalUserId: "builder" });
  const { x, y } = builder.welcome.avatars[0]!;
  builder.socket.send({ type: "place_furniture", kind: "chess_table", x, y, rotation: 0 });
  const table = (await builder.socket.waitFor("furniture_sync")).furniture[0]!;
  return visit;
}

it("frees the table when the only person leaves in the middle of a match, and lets them come back to it", async () => {
  const visit = await openTable();
  const [ann, watcher] = [await visit("ann"), await visit("watcher")];
  ann.play(seat(1, "bot", "kai"));
  watcher.open();
  expect((await watcher.told("spectate_sync")).payload.phase).toBe("playing");

  ann.play(seat(1, "bot", "kai"), true);
  expect((await watcher.told("match_lobby")).payload.slots).toMatchObject([{ kind: "empty" }, { kind: "empty" }]);
  const newcomer = await visit("newcomer");
  newcomer.open();
  await expect(newcomer.told("spectate_sync", 300)).rejects.toThrow("Timed out");
  ann.open();
  expect((await ann.told("spectate_sync")).payload.matchId).toBe(7);
});

it("keeps the match of two people open while one of them still plays", async () => {
  const visit = await openTable();
  const [ann, bob] = [await visit("ann"), await visit("bob")];
  ann.play(seat(1, "human", bob.id), true);
  const newcomer = await visit("newcomer");
  newcomer.open();
  expect((await newcomer.told("spectate_sync")).payload.matchId).toBe(7);
});
