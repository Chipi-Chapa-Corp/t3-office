import type { BoardElement, BoardPicture, PlacedFurniture, Sketch } from "@t3-office/protocol";
import { z } from "zod";

const MOST_SHAPES = 200;
const MOST_LISTED = 400;
const LONGEST_MERMAID = 20_000;
export const DRAW_EVERY_MS = 10_000;

const SHAPES = ["rectangle", "ellipse", "diamond", "arrow", "line", "text", "frame"] as const;
const LookSchema = z.object({ boardId: z.string().optional() }).strict();
const DrawSchema = z
  .object({
    boardId: z.string().optional(),
    elements: z.array(z.object({ type: z.enum(SHAPES) }).passthrough()).min(1).max(MOST_SHAPES).optional(),
    mermaid: z.string().trim().min(1).max(LONGEST_MERMAID).optional(),
    replaceMine: z.boolean().default(false),
  })
  .strict()
  .refine(({ elements, mermaid }) => (elements === undefined) !== (mermaid === undefined), "give either elements or mermaid");

const boardId = { type: "string", description: "Which whiteboard, from the list that office_whiteboard_look returns. Leave out if the office has only one." };

export const LOOK_AT_BOARD = {
  name: "office_whiteboard_look",
  description:
    "See a whiteboard of the office: a picture of it and its Excalidraw elements with who drew them. Use it when somebody says \"like on the board\". Without boardId it lists the boards you may see, and shows the board if there is only one.",
  inputSchema: { type: "object", properties: { boardId }, additionalProperties: false },
};

export const DRAW_ON_BOARD = {
  name: "office_whiteboard_draw",
  description: [
    "Draw on a whiteboard in the office; people there see it at once and can go on with it in Excalidraw. Good for a small diagram while you explain something. Look at the board first and draw where it is free.",
    "Give either mermaid (placed to the right of what is there) or elements in Excalidraw's skeleton format, x to the right and y down, in the same coordinates office_whiteboard_look returns. The empty board shows 0,0 to 1480,1040.",
    'Example: [{"type":"rectangle","id":"a","x":0,"y":0,"width":200,"height":90,"label":{"text":"queue"}},{"type":"ellipse","id":"b","x":400,"y":0,"width":200,"height":90,"backgroundColor":"#a5d8ff","label":{"text":"worker"}},{"type":"arrow","x":205,"y":45,"width":190,"height":0,"start":{"id":"a"},"end":{"id":"b"},"label":{"text":"job"}},{"type":"text","x":0,"y":140,"text":"twice at most","fontSize":28}]',
    `At most ${MOST_SHAPES} elements per call and one call per ${DRAW_EVERY_MS / 1000} seconds. The drawing is laid out in the browser of a person in the office. When nobody is there it is kept, and hangs on the board when somebody arrives. You cannot erase what others drew; replaceMine takes away what agents of your host drew there before.`,
  ].join("\n"),
  inputSchema: {
    type: "object",
    properties: {
      boardId,
      elements: {
        type: "array",
        minItems: 1,
        maxItems: MOST_SHAPES,
        items: { type: "object", properties: { type: { type: "string", enum: SHAPES } }, required: ["type"], additionalProperties: true },
      },
      mermaid: { type: "string", description: "A mermaid diagram instead of elements." },
      replaceMine: { type: "boolean", description: "Take away your earlier drawing on this board first (default false)." },
    },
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

export type Sketched = { readonly drawn: number } | { readonly isWaiting: true } | { readonly refusal: string };

export interface BoardArtist {
  drawnOn(id: string): readonly { readonly by: string; readonly element: BoardElement }[];
  waitingFor(id: string): number;
  pictureOf(id: string): BoardPicture | null;
  sketch(id: string, by: string, drawing: Sketch, replacesOwn: boolean): Promise<Sketched>;
}

export interface ToolImage {
  readonly data: string;
  readonly mimeType: string;
}

type Outcome = { readonly ok: true; readonly data: unknown; readonly image?: ToolImage } | { readonly ok: false; readonly errorMessage: string };

const refuse = (errorMessage: string): Outcome => ({ ok: false, errorMessage });
const explain = ({ issues }: z.ZodError): string => issues.slice(0, 3).map(({ path, message }) => `${path.join(".") || "arguments"}: ${message}`).join("; ");
const DESCRIBES = ["text", "containerId", "name", "link", "strokeColor", "backgroundColor", "startBinding", "endBinding", "frameId", "points"] as const;

function describe({ by, element }: { readonly by: string; readonly element: BoardElement }, nameOf: (author: string) => string): Record<string, unknown> {
  const { id, type, x, y, width, height } = element;
  const told = DESCRIBES.filter((key) => element[key] && !(key === "points" && type === "freedraw") && element[key] !== "transparent").map((key) => [key, element[key]] as const);
  return { id, type, by: nameOf(by), x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height), ...Object.fromEntries(told) };
}

function openPicture({ image }: BoardPicture): ToolImage {
  const [head, data] = image.split(",") as [string, string];
  return { data, mimeType: head.slice("data:".length, head.indexOf(";")) };
}

function pick(boards: readonly McpBoard[], id: string | undefined): McpBoard | string {
  if (boards.length === 0) return "There is no whiteboard in the office. office_place_furniture can put one up (kind whiteboard).";
  if (id !== undefined) return boards.find(({ item }) => item.id === id) ?? `There is no whiteboard "${id}". Call office_whiteboard_look without boardId for the list.`;
  return boards.length === 1 ? boards[0]! : `Say which whiteboard with boardId: ${boards.map(({ item, room }) => `${item.id} (${room})`).join(", ")}.`;
}

export async function useBoards(tool: string, args: unknown, all: readonly McpBoard[], artist: BoardArtist, by: string, nameOf: (author: string) => string): Promise<Outcome> {
  const boards = all.filter(({ refusesSight }) => refusesSight === null);
  if (tool === LOOK_AT_BOARD.name) {
    const parsed = LookSchema.safeParse(args);
    if (!parsed.success) return refuse(explain(parsed.error));
    const { boardId } = parsed.data;
    const hidden = all.find(({ item, refusesSight }) => item.id === boardId && refusesSight !== null);
    if (hidden) return refuse(hidden.refusesSight!);
    if (boardId === undefined && boards.length !== 1) return { ok: true, data: { boards: boards.map(({ item, room }) => ({ boardId: item.id, room, isBlank: artist.drawnOn(item.id).length === 0 })) } };
    const board = pick(boards, boardId);
    if (typeof board === "string") return refuse(board);
    const drawn = artist.drawnOn(board.item.id);
    const picture = artist.pictureOf(board.item.id);
    const elements = drawn.slice(0, MOST_LISTED).map((each) => describe(each, nameOf));
    return { ok: true, data: { boardId: board.item.id, room: board.room, elements, notListed: drawn.length - elements.length, waitingForSomebodyToArrive: artist.waitingFor(board.item.id) }, ...(picture && { image: openPicture(picture) }) };
  }
  const parsed = DrawSchema.safeParse(args);
  if (!parsed.success) return refuse(explain(parsed.error));
  const { boardId, elements, mermaid, replaceMine } = parsed.data;
  const board = pick(boards, boardId);
  if (typeof board === "string") return refuse(board);
  if (board.refusesInk) return refuse(board.refusesInk);
  const sketched = await artist.sketch(board.item.id, by, elements ? { elements } : { mermaid: mermaid! }, replaceMine);
  if ("refusal" in sketched) return refuse(sketched.refusal);
  if ("isWaiting" in sketched) return { ok: true, data: { boardId: board.item.id, room: board.room, isWaiting: true, note: "There is no browser here now that could lay it out. Your drawing is kept and will be on the board when somebody arrives." } };
  return { ok: true, data: { boardId: board.item.id, room: board.room, drawn: sketched.drawn, note: "It hangs on the board now. Look at the board to check it." } };
}
