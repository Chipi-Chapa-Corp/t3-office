import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BOARD, type BoardMark } from "@t3-office/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { pictureOf } from "./boardImage.ts";
import { startOfficeServer } from "./index.ts";
import { TestSocket } from "./testSocket.ts";

const line = (board: string, id: string, points: number[], isDone = true) => ({ type: "draw_line", board, id, ink: "blue", width: 11, points, isDone }) as const;

describe("a whiteboard", () => {
  const cleanups: Array<() => Promise<void> | void> = [];
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  async function openOffice(stateFile?: string) {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true, stateFile });
    cleanups.push(() => office.close());
    const join = async (name: string) => {
      const socket = await TestSocket.connect(office.port);
      cleanups.push(() => socket.close());
      socket.send({ type: "join", name });
      return { socket, welcome: await socket.waitFor("welcome") };
    };
    return { office, join };
  }

  async function hangBoard({ socket, welcome }: { socket: TestSocket; welcome: { selfId: string; avatars: readonly { id: string; x: number; y: number }[] } }) {
    const { x, y } = welcome.avatars.find(({ id }) => id === welcome.selfId)!;
    socket.send({ type: "place_furniture", kind: "whiteboard", x: x + 40, y, rotation: 0 });
    const { furniture } = await socket.waitFor("furniture_sync", (sync) => sync.furniture.some(({ kind }) => kind === "whiteboard"));
    return furniture.find(({ kind }) => kind === "whiteboard")!.id;
  }

  function stateFile(): string {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "boards-"));
    cleanups.push(() => fs.rmSync(folder, { recursive: true }));
    return path.join(folder, "state.json");
  }

  it("shows a line to the others while it is being drawn and to whoever comes later", async () => {
    const { join } = await openOffice();
    const [ann, bob] = [await join("Ann"), await join("Bob")];
    const board = await hangBoard(ann);
    bob.socket.send({ type: "watch_boards", boards: [board] });
    expect((await bob.socket.waitFor("board_shown")).marks).toEqual([]);
    ann.socket.send(line(board, "l1", [10, 10, 20, 20], false));
    expect(await bob.socket.waitFor("line_drawn")).toMatchObject({ by: ann.welcome.selfId, points: [10, 10, 20, 20], isDone: false });
    ann.socket.send(line(board, "l1", [30, 20]));
    await bob.socket.waitFor("line_drawn", ({ isDone }) => isDone);
    const cas = await join("Cas");
    cas.socket.send({ type: "watch_boards", boards: [board] });
    expect((await cas.socket.waitFor("board_shown")).marks).toEqual([{ kind: "line", id: "l1", by: ann.welcome.selfId, ink: "blue", width: 11, points: [10, 10, 20, 20, 30, 20] }]);
  });

  it("tells nothing about a board to people who are not near it", async () => {
    const { join } = await openOffice();
    const [ann, bob] = [await join("Ann"), await join("Bob")];
    const board = await hangBoard(ann);
    ann.socket.send(line(board, "l1", [10, 10, 20, 20]));
    await expect(bob.socket.waitFor("line_drawn", undefined, 300)).rejects.toThrow();
  });

  it("takes back only your own last mark, and a wipe as a whole", async () => {
    const { join } = await openOffice();
    const [ann, bob] = [await join("Ann"), await join("Bob")];
    const board = await hangBoard(ann);
    ann.socket.send({ type: "watch_boards", boards: [board] });
    await ann.socket.waitFor("board_shown");
    ann.socket.send(line(board, "a", [10, 10, 20, 20]));
    bob.socket.send(line(board, "b", [30, 10, 40, 20]));
    await ann.socket.waitFor("line_drawn");
    ann.socket.send({ type: "undo_on_board", board });
    expect(await ann.socket.waitFor("mark_undone")).toMatchObject({ id: "a" });
    bob.socket.send({ type: "wipe_board", board });
    expect((await ann.socket.waitFor("board_shown")).marks).toEqual([]);
    ann.socket.send({ type: "undo_on_board", board });
    expect((await ann.socket.waitFor("board_shown")).marks.map(({ id }) => id)).toEqual(["b"]);
  });

  it("keeps its drawing over a restart and while somebody carries it to another place", async () => {
    const file = stateFile();
    const before = await openOffice(file);
    const ann = await before.join("Ann");
    const board = await hangBoard(ann);
    ann.socket.send({ type: "write_on_board", board, mark: { kind: "text", id: "t", x: 50, y: 60, ink: "red", size: "large", text: "Привіт, hello!" } });
    ann.socket.send({ type: "pickup_furniture", furnitureId: board });
    await ann.socket.waitFor("furniture_sync", ({ furniture }) => furniture.length === 0);
    ann.socket.send({ type: "throw_furniture", targetX: 0, targetY: 0 });
    const { furniture } = await ann.socket.waitFor("furniture_sync", ({ furniture }) => furniture.length === 1);
    await before.office.close();
    const after = await openOffice(file);
    const bob = await after.join("Bob");
    bob.socket.send({ type: "watch_boards", boards: [furniture[0]!.id] });
    expect((await bob.socket.waitFor("board_shown")).marks).toMatchObject([{ id: "t", text: "Привіт, hello!" }]);
    expect(fs.readdirSync(path.join(path.dirname(file), "boards"))).toHaveLength(1);
  });

  it("goes with the board when somebody removes it", async () => {
    const file = stateFile();
    const { office, join } = await openOffice(file);
    const ann = await join("Ann");
    const board = await hangBoard(ann);
    ann.socket.send(line(board, "a", [10, 10, 20, 20]));
    ann.socket.send({ type: "remove_furniture", id: board });
    await ann.socket.waitFor("furniture_sync", ({ furniture }) => furniture.length === 0);
    await office.close();
    const folder = path.join(path.dirname(file), "boards");
    expect(fs.existsSync(folder) ? fs.readdirSync(folder) : []).toEqual([]);
  });

  it("is a picture in which ink covers paper and the eraser takes both away", () => {
    const by = "ann";
    const marks: BoardMark[] = [
      { kind: "note", id: "n", by, x: 600, y: 400, paper: "yellow", text: "ship it" },
      { kind: "line", id: "l", by, ink: "red", width: 22, points: [0, 520, BOARD.width, 520] },
    ];
    const drawn = pictureOf(marks);
    expect(drawn.subarray(1, 4).toString()).toBe("PNG");
    const wipe = Array.from({ length: 16 }, (_, row): BoardMark => ({ kind: "line", id: `e${row}`, by, ink: "eraser", width: 120, points: [0, row * 70, BOARD.width, row * 70] }));
    expect(pictureOf([...marks, ...wipe]).equals(pictureOf([]))).toBe(true);
    expect(drawn.equals(pictureOf([]))).toBe(false);
  });
});
