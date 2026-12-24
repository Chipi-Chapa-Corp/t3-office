import { BOARD, type BoardMark, type BoardRequest, type LineDrawn, PEN_WIDTHS, drawMark, followPen } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { BoardStore } from "./boardStore.ts";
import { LiveBoard } from "./liveBoard.ts";

const FRAME = 1 / 60;
const chunk = (points: number[], isDone: boolean): LineDrawn => ({ type: "line_drawn", board: "b", id: "l", by: "ann", ink: "blue", width: PEN_WIDTHS.medium, points, isDone });
const wave = Array.from({ length: 80 }, (_, i) => [100 + i * 10, Math.round(400 + Math.sin(i / 5) * 120)]).flat();

describe("a line somebody else draws", () => {
  it("only ever grows at its end, so what is on the board stays where it is", () => {
    const board = new LiveBoard();
    let before: readonly number[] = [];
    for (let i = 0; i < wave.length; i += 10) {
      board.draw(chunk(wave.slice(i, i + 10), i + 10 >= wave.length), false);
      const path = board.entries[0]!.drawn.strokes[0]!.path;
      if (i > 0) expect(path.slice(0, before.length)).toEqual(before);
      before = path;
    }
    expect(before).toEqual(followPen(wave));
  });

  it("follows the pen smoothly and is caught up soon after the pen stops", () => {
    const board = new LiveBoard();
    let last = wave[0]!;
    for (let i = 0; i < wave.length; i += 10) {
      board.draw(chunk(wave.slice(i, i + 10), i + 10 >= wave.length), false);
      for (let frame = 0; frame < 4; frame += 1) {
        board.advance(FRAME);
        const { x, isDown } = board.penOf("ann")!;
        expect(x).toBeGreaterThanOrEqual(last);
        expect(x - last).toBeLessThan(45);
        expect(isDown || board.entries[0]!.shown === board.entries[0]!.length).toBe(true);
        last = x;
      }
    }
    for (let frame = 0; frame < 60; frame += 1) board.advance(FRAME);
    expect(board.penOf("ann")).toMatchObject({ x: wave.at(-2), y: wave.at(-1), isDown: false });
  });

  it("is written letter after letter by the same pen when it is text, one mark after the other", () => {
    const board = new LiveBoard();
    const text = (id: string, y: number): BoardMark => ({ kind: "text", id, by: "robot", x: 60, y, ink: "red", size: "medium", text: "queue → база" });
    board.write(text("a", 60), false);
    board.write(text("b", 300), false);
    board.advance(FRAME);
    expect(board.entries.map(({ shown }) => shown > 0)).toEqual([true, false]);
    for (let frame = 0; frame < 900; frame += 1) board.advance(FRAME);
    expect(board.entries.every(({ shown, length }) => shown === length)).toBe(true);
  });
});

describe("drawing yourself", () => {
  function sit() {
    const sent: BoardRequest[] = [];
    const store = new BoardStore((request) => void sent.push(request));
    store.join("me");
    return { sent, store };
  }

  it("shows the line at once and tells the office every point exactly once", () => {
    const { sent, store } = sit();
    store.press("b", { ink: "black", width: 11 }, { x: 10, y: 10 });
    for (let x = 12; x <= 600; x += 2) store.drag({ x, y: 10 });
    const [entry] = store.board("b")!.entries;
    expect(entry!.shown).toBe(entry!.length);
    store.lift();
    const told = sent.filter((request) => request.type === "draw_line");
    expect(told.at(-1)!.isDone).toBe(true);
    const [mark] = store.marksOn("b");
    expect(told.flatMap(({ points }) => points)).toEqual(mark!.kind === "line" && mark!.points);
    expect(told.flatMap(({ points }) => points).length).toBeLessThan(200);
  });

  it("asks for a board once when it comes near and again after a reconnect", () => {
    const { sent, store } = sit();
    store.watch(["b"]);
    store.watch(["b"]);
    expect(sent).toHaveLength(1);
    store.join("me");
    store.watch(["b"]);
    expect(sent).toHaveLength(2);
  });
});

it("keeps handwriting on the board", () => {
  const { strokes } = drawMark({ kind: "text", id: "t", by: "a", x: 900, y: 40, ink: "black", size: "medium", text: "A long sentence that has to break, та ще й українською, unbreakableunbreakableunbreakable" });
  for (const { path } of strokes) for (let i = 0; i < path.length; i += 2) expect(path[i]).toBeLessThanOrEqual(BOARD.width + 4);
});
