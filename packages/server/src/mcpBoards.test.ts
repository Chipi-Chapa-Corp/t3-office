import type { BoardElement, BoardPicture, PlacedFurniture, Sketch } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { type McpBoard, type Sketched, useBoards } from "./mcpBoards.ts";

const hang = (id: string, rules: Partial<McpBoard> = {}): McpBoard => ({ item: { id, kind: "whiteboard", x: 0, y: 0, rotation: 0, lit: true } satisfies PlacedFurniture, room: `room of ${id}`, refusesSight: null, refusesInk: null, ...rules });
const element = (id: string, type: string, more: Partial<BoardElement> = {}): BoardElement => ({ id, type, version: 1, versionNonce: 1, index: null, isDeleted: false, x: 10.4, y: 20, width: 100, height: 50, ...more });
const PICTURE: BoardPicture = { x: 0, y: 0, width: 1480, image: "data:image/webp;base64,AAAA" };
const BOX = { type: "rectangle", x: 0, y: 0, label: { text: "queue" } };

function artist(drawn: readonly { by: string; element: BoardElement }[] = []) {
  const sketched: Sketch[] = [];
  const sketch = async (_: string, __: string, drawing: Sketch): Promise<Sketched> => {
    sketched.push(drawing);
    return { drawn: 2 };
  };
  return { sketched, drawnOn: () => drawn, waitingFor: () => 0, pictureOf: () => (drawn.length > 0 ? PICTURE : null), sketch };
}

const call = (tool: string, args: unknown, boards: readonly McpBoard[], at = artist()) => useBoards(`office_whiteboard_${tool}`, args, boards, at, "agent:h", (author) => author);

describe("whiteboard tools for agents", () => {
  it("return the picture together with the scene", async () => {
    const seen = await call("look", {}, [hang("a")], artist([{ by: "ann", element: element("t", "text", { text: "hello", seed: 5 }) }, { by: "bob", element: element("f", "freedraw", { points: [[0, 0]] }) }]));
    expect(seen).toEqual({
      ok: true,
      data: {
        boardId: "a",
        room: "room of a",
        elements: [
          { id: "t", type: "text", by: "ann", x: 10, y: 20, width: 100, height: 50, text: "hello" },
          { id: "f", type: "freedraw", by: "bob", x: 10, y: 20, width: 100, height: 50 },
        ],
        notListed: 0,
        waitingForSomebodyToArrive: 0,
      },
      image: { data: "AAAA", mimeType: "image/webp" },
    });
  });

  it("hand elements or a mermaid diagram on as they are", async () => {
    const at = artist();
    expect(await call("draw", { elements: [BOX] }, [hang("a")], at)).toMatchObject({ ok: true, data: { drawn: 2 } });
    await call("draw", { mermaid: "graph TD; a-->b" }, [hang("a")], at);
    expect(at.sketched).toEqual([{ elements: [BOX] }, { mermaid: "graph TD; a-->b" }]);
  });

  it("say that a drawing waits when no browser is there to lay it out", async () => {
    const seen = await call("draw", { elements: [BOX] }, [hang("a")], { ...artist(), sketch: async () => ({ isWaiting: true }) });
    expect(seen).toMatchObject({ ok: true, data: { isWaiting: true, note: expect.stringMatching(/when somebody arrives/) } });
  });

  it("show and name nothing of a board in a private room, and do not draw in a locked one", async () => {
    const boards = [hang("open"), hang("secret", { refusesSight: "Access denied: private.", refusesInk: "Access denied: private." }), hang("locked", { refusesInk: "Access denied: locked." })];
    expect(JSON.stringify(await call("look", {}, boards))).not.toContain("secret");
    expect(await call("look", { boardId: "secret" }, boards)).toEqual({ ok: false, errorMessage: "Access denied: private." });
    expect(JSON.stringify(await call("draw", { boardId: "secret", elements: [BOX] }, boards))).not.toContain("room of secret");
    expect(await call("draw", { boardId: "locked", elements: [BOX] }, boards)).toEqual({ ok: false, errorMessage: "Access denied: locked." });
  });

  it.each([{}, { elements: [BOX], mermaid: "graph TD" }, { elements: [{ type: "iframe" }] }])("say what is wrong with %j", async (args) => {
    expect(await call("draw", args, [hang("a")])).toMatchObject({ ok: false });
  });
});
