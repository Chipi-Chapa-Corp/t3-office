import { BOARD, type BoardMark, type PlacedFurniture } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { type McpBoard, useBoards } from "./mcpBoards.ts";

const hang = (id: string, rules: Partial<McpBoard> = {}): McpBoard => ({ item: { id, kind: "whiteboard", x: 0, y: 0, rotation: 0, lit: true } satisfies PlacedFurniture, room: `room of ${id}`, refusesSight: null, refusesInk: null, ...rules });

function artist(marks: BoardMark[] = []) {
  return {
    marksOn: () => marks,
    perform: (_: string, __: string, drawn: readonly BoardMark[]) => {
      marks.push(...drawn);
      return { seconds: 3 };
    },
  };
}

const call = (tool: string, args: unknown, boards: readonly McpBoard[], at = artist()) => useBoards(`office_whiteboard_${tool}`, args, boards, at, "agent:h", (author) => author);

describe("whiteboard tools for agents", () => {
  it("draws shapes that stay on the board, with their words inside", () => {
    const marks: BoardMark[] = [];
    const shapes = [
      { shape: "box", x: 40, y: 40, w: 300, h: 140, text: "queue of jobs" },
      { shape: "ellipse", x: 1100, y: 800, w: 380, h: 240 },
      { shape: "arrow", points: [[340, 110], [1480, 1040]], ink: "red" },
      { shape: "note", x: 1480, y: 1040, text: "ship it" },
    ];
    expect(call("draw", { shapes }, [hang("a")], artist(marks))).toMatchObject({ ok: true, data: { boardId: "a", drawn: 6 } });
    for (const mark of marks) {
      const points = mark.kind === "line" ? mark.points : [mark.x, mark.y];
      points.forEach((value, i) => expect(value >= 0 && value <= (i % 2 ? BOARD.height : BOARD.width) && Number.isInteger(value)).toBe(true));
    }
    const words = marks.find((mark) => mark.kind === "text")!;
    expect(words.x).toBeGreaterThan(40);
    expect(words.y).toBeGreaterThan(40);
    expect(words.text.replaceAll("\n", " ")).toBe("queue of jobs");
  });

  it("returns a picture and the words on it", () => {
    const seen = call("look", {}, [hang("a")], artist([{ kind: "text", id: "t", by: "ann", x: 10, y: 10, ink: "blue", size: "small", text: "hello" }]));
    expect(seen).toMatchObject({ ok: true, data: { boardId: "a", drawnBy: ["ann"], words: [{ by: "ann", text: "hello" }] } });
    expect(seen.ok && seen.image!.subarray(1, 4).toString()).toBe("PNG");
  });

  it("shows and names nothing of a board in a private room, and does not draw in a locked one", () => {
    const boards = [hang("open"), hang("secret", { refusesSight: "Access denied: private.", refusesInk: "Access denied: private." }), hang("locked", { refusesInk: "Access denied: locked." })];
    expect(JSON.stringify(call("look", {}, boards))).not.toContain("secret");
    expect(call("look", { boardId: "secret" }, boards)).toEqual({ ok: false, errorMessage: "Access denied: private." });
    expect(JSON.stringify(call("draw", { boardId: "secret", shapes: [{ shape: "text", x: 1, y: 1, text: "x" }] }, boards))).not.toContain("room of secret");
    expect(call("draw", { boardId: "locked", shapes: [{ shape: "text", x: 1, y: 1, text: "x" }] }, boards)).toEqual({ ok: false, errorMessage: "Access denied: locked." });
  });

  it("says what is wrong instead of drawing half", () => {
    const wrong = call("draw", { shapes: [{ shape: "box", x: 10, y: 10, w: 100 }] }, [hang("a")]);
    expect(wrong.ok ? "" : wrong.errorMessage).toContain("shapes.0.h");
    expect(call("draw", { shapes: [{ shape: "text", x: 1, y: 1, text: "x" }] }, [])).toMatchObject({ ok: false });
  });
});
