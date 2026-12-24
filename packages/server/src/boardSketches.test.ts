import { randomUUID } from "node:crypto";
import type { BoardElement, PlacedFurniture, ServerMessage } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Boards } from "./boards.ts";
import { HostRegistry } from "./hostRegistry.ts";
import { OfficeState } from "./officeState.ts";

const BOARD: PlacedFurniture = { id: "b", kind: "whiteboard", x: 0, y: 0, rotation: 0, lit: true };
const DRAWING = { elements: [{ type: "text", text: "hi" }] };
const box = (id: string = randomUUID()): BoardElement => ({ id, type: "rectangle", version: 1, versionNonce: 1, index: null, isDeleted: false, x: 0, y: 0, width: 1, height: 1 });

describe("a sketch by an agent", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function openBoards(present: readonly string[], sees = (_: string) => true) {
    const sent: { to: string; message: ServerMessage }[] = [];
    const send = (to: string, message: ServerMessage) => void sent.push({ to, message });
    const boards = new Boards(null, { office: new OfficeState(new HostRegistry()), boardAt: () => BOARD, canSee: sees, canDraw: () => true, present: () => present.map((id) => [id, id] as const), send, broadcast: () => undefined });
    const wanted = () => sent.flatMap(({ to, message }) => (message.type === "sketch_wanted" ? [{ to, id: message.id, elements: message.elements }] : []));
    const finish = (from: string, elements: BoardElement[]) => boards.handle({ type: "finish_sketch", sketch: wanted().at(-1)!.id, result: { elements, files: [], picture: null } }, { socketId: from, avatarId: from });
    return { boards, wanted, finish };
  }

  it("is made in the browser of somebody who may see the board, the nearest first", async () => {
    const { boards, wanted, finish } = openBoards(["stranger", "far", "near"], (avatar) => avatar !== "stranger");
    boards.handle({ type: "watch_boards", boards: ["b"] }, { socketId: "near", avatarId: "near" });
    const sketched = boards.sketch("b", "agent:h", DRAWING, false);
    expect(wanted().map(({ to }) => to)).toEqual(["near"]);
    finish("stranger", [box("forged")]);
    finish("near", [box("real")]);
    expect(await sketched).toEqual({ drawn: 1 });
    expect(boards.drawnOn("b").map(({ by, element }) => [by, element.id])).toEqual([["agent:h", "real"]]);
  });

  it("goes to the next browser when one is slow or leaves, and says so when none is there", async () => {
    const { boards, wanted, finish } = openBoards(["slow", "gone", "quick"]);
    const sketched = boards.sketch("b", "agent:h", DRAWING, false);
    await vi.advanceTimersByTimeAsync(15_000);
    boards.leave("gone");
    await vi.advanceTimersByTimeAsync(0);
    expect(wanted().map(({ to }) => to)).toEqual(["slow", "gone", "quick"]);
    finish("quick", [box()]);
    expect(await sketched).toEqual({ drawn: 1 });
    expect(await openBoards([]).boards.sketch("b", "agent:h", DRAWING, false)).toMatchObject({ refusal: expect.stringMatching(/Nobody/) });
  });

  it("takes away only the agent's own drawing, and only when the new one is there", async () => {
    const { boards, wanted, finish } = openBoards(["ann"]);
    for (const [by, id] of [["agent:h", "own"], ["agent:other", "foreign"]] as const) {
      const sketched = boards.sketch("b", by, DRAWING, false);
      finish("ann", [box(id)]);
      await sketched;
    }
    vi.advanceTimersByTime(10_000);
    const again = boards.sketch("b", "agent:h", DRAWING, true);
    expect(wanted().at(-1)!.elements.map(({ id }) => id)).toEqual(["foreign"]);
    expect(boards.drawnOn("b")).toHaveLength(2);
    finish("ann", [box("new"), box("foreign")]);
    expect(await again).toEqual({ drawn: 1 });
    expect(boards.drawnOn("b").map(({ element }) => element.id)).toEqual(["foreign", "new"]);
    expect(await boards.sketch("b", "agent:h", DRAWING, true)).toMatchObject({ refusal: expect.stringMatching(/fresh/) });
  });

  it("is asked for the picture alone when the person who drew is gone before taking it", async () => {
    const { boards, wanted, finish } = openBoards(["ann"]);
    boards.handle({ type: "watch_boards", boards: ["b"] }, { socketId: "ann", avatarId: "ann" });
    const sketched = boards.sketch("b", "agent:h", DRAWING, false);
    finish("ann", [box("a")]);
    await sketched;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(wanted()).toHaveLength(1);
    boards.handle({ type: "change_board", board: "b", elements: [box("c")] }, { socketId: "bob", avatarId: "bob" });
    await vi.advanceTimersByTimeAsync(4_000);
    expect(wanted().at(-1)).toMatchObject({ to: "ann", elements: [{ id: "a" }, { id: "c" }] });
  });
});
