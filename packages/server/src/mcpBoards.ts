import type { BoardMark, PlacedFurniture } from "@t3-office/protocol";
import { z } from "zod";
import { pictureOf } from "./boardImage.ts";
import { ShapeSchema, sketch } from "./boardSketch.ts";

const MOST_SHAPES = 60;
export const DRAW_EVERY_MS = 10_000;

const LookSchema = z.object({ boardId: z.string().optional() }).strict();
const DrawSchema = z
  .object({ boardId: z.string().optional(), shapes: z.array(ShapeSchema).min(1).max(MOST_SHAPES), replaceMine: z.boolean().default(false) })
  .strict();

const frame = { x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" } };
const boardId = { type: "string", description: "Which whiteboard, from the list that office_whiteboard_look returns. Leave out if the office has only one." };

export const LOOK_AT_BOARD = {
  name: "office_whiteboard_look",
  description:
    "See a whiteboard of the office as a picture, together with the words written on it and who wrote them. Use it when somebody says \"like on the board\". Without boardId it lists the boards you may see, and shows the picture if there is only one.",
  inputSchema: { type: "object", properties: { boardId }, additionalProperties: false },
};

export const DRAW_ON_BOARD = {
  name: "office_whiteboard_draw",
  description: [
    "Draw on a whiteboard in the office: people there watch the lines appear one after another, as if by a pen. Good for a small diagram while you explain something. Look at the board first and draw where it is free.",
    "The board is 1480 wide and 1040 high, 0,0 is the top left corner. A box or ellipse may carry a text, which is centred and wrapped inside; a medium letter is about 35 wide and 42 high, so 160 by 110 holds one short word. Points of lines and arrows are [x, y]; an arrow points at its last point. A sticky note is 210 square. Text is a pen, not a page: a few words, no emoji.",
    `At most ${MOST_SHAPES} shapes per call and one call per ${DRAW_EVERY_MS / 1000} seconds. You cannot erase what others drew; replaceMine takes away what you drew there before.`,
  ].join("\n"),
  inputSchema: {
    type: "object",
    properties: {
      boardId,
      shapes: {
        type: "array",
        minItems: 1,
        maxItems: MOST_SHAPES,
        description: "Drawn in this order. box, ellipse: x, y, w, h and maybe text. line, arrow: points. text: x, y, text, size. note: x, y, text, paper.",
        items: {
          type: "object",
          properties: {
            shape: { type: "string", enum: ["box", "ellipse", "line", "arrow", "text", "note"] },
            ...frame,
            points: { type: "array", items: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } },
            text: { type: "string" },
            size: { type: "string", enum: ["small", "medium", "large"] },
            ink: { type: "string", enum: ["black", "blue", "red", "green"] },
            paper: { type: "string", enum: ["yellow", "pink", "blue", "green"] },
          },
          required: ["shape"],
        },
      },
      replaceMine: { type: "boolean", description: "Take away your earlier drawing on this board first (default false)." },
    },
    required: ["shapes"],
    additionalProperties: false,
  },
};

export const BOARD_TOOLS = [LOOK_AT_BOARD, DRAW_ON_BOARD];

export interface McpBoard {
  readonly item: PlacedFurniture;
  readonly room: string;
  readonly refusesSight: string | null;
  readonly refusesInk: string | null;
}

export interface BoardArtist {
  marksOn(id: string): readonly BoardMark[];
  perform(id: string, by: string, marks: readonly BoardMark[], replacesOwn: boolean): { readonly seconds: number } | { readonly refusal: string };
}

type Outcome = { readonly ok: true; readonly data: unknown; readonly image?: Buffer } | { readonly ok: false; readonly errorMessage: string };

const refuse = (errorMessage: string): Outcome => ({ ok: false, errorMessage });
const explain = ({ issues }: z.ZodError): string => issues.slice(0, 3).map(({ path, message }) => `${path.join(".") || "arguments"}: ${message}`).join("; ");

function pick(boards: readonly McpBoard[], id: string | undefined): McpBoard | string {
  if (boards.length === 0) return "There is no whiteboard in the office. office_place_furniture can put one up (kind whiteboard).";
  if (id !== undefined) return boards.find(({ item }) => item.id === id) ?? `There is no whiteboard "${id}". Call office_whiteboard_look without boardId for the list.`;
  return boards.length === 1 ? boards[0]! : `Say which whiteboard with boardId: ${boards.map(({ item, room }) => `${item.id} (${room})`).join(", ")}.`;
}

export function useBoards(tool: string, args: unknown, all: readonly McpBoard[], artist: BoardArtist, by: string, nameOf: (author: string) => string): Outcome {
  const boards = all.filter(({ refusesSight }) => refusesSight === null);
  if (tool === LOOK_AT_BOARD.name) {
    const parsed = LookSchema.safeParse(args);
    if (!parsed.success) return refuse(explain(parsed.error));
    const { boardId } = parsed.data;
    const hidden = all.find(({ item, refusesSight }) => item.id === boardId && refusesSight !== null);
    if (hidden) return refuse(hidden.refusesSight!);
    const list = boards.map(({ item, room }) => ({ boardId: item.id, room, isBlank: artist.marksOn(item.id).length === 0 }));
    if (boardId === undefined && boards.length !== 1) return { ok: true, data: { boards: list } };
    const board = pick(boards, boardId);
    if (typeof board === "string") return refuse(board);
    const marks = artist.marksOn(board.item.id);
    const words = marks.flatMap((mark) => (mark.kind === "line" ? [] : [{ by: nameOf(mark.by), kind: mark.kind, x: mark.x, y: mark.y, text: mark.text }]));
    return { ok: true, data: { boardId: board.item.id, room: board.room, drawnBy: [...new Set(marks.map((mark) => nameOf(mark.by)))], words }, image: pictureOf(marks) };
  }
  const parsed = DrawSchema.safeParse(args);
  if (!parsed.success) return refuse(explain(parsed.error));
  const board = pick(boards, parsed.data.boardId);
  if (typeof board === "string") return refuse(board);
  if (board.refusesInk) return refuse(board.refusesInk);
  const marks = sketch(parsed.data.shapes, by, Date.now().toString(36));
  const performed = artist.perform(board.item.id, by, marks, parsed.data.replaceMine);
  if ("refusal" in performed) return refuse(performed.refusal);
  return { ok: true, data: { boardId: board.item.id, room: board.room, drawn: marks.length, takesSeconds: performed.seconds, note: "The lines appear one after another. Look at the board afterwards to check it." } };
}
