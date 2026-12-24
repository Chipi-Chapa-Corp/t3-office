import { z } from "zod";

export const BOARD = { width: 1480, height: 1040 } as const;
export const MOST_BOARDS_WATCHED = 40;
export const MOST_BOARD_ELEMENTS = 5000;
const LONGEST_BOARD_FILE = 6_000_000;
const LONGEST_BOARD_PICTURE = 2_000_000;

const boardId = z.string().min(1).max(120);
const elementId = z.string().min(1).max(80);
const place = z.number().finite();

export const BoardElementSchema = z
  .object({
    id: elementId,
    type: z.string().min(1).max(20),
    version: z.number().int().nonnegative(),
    versionNonce: z.number().int(),
    index: z.string().max(200).nullable(),
    isDeleted: z.boolean(),
    x: place,
    y: place,
    width: place,
    height: place,
  })
  .passthrough();
export type BoardElement = z.infer<typeof BoardElementSchema>;

export const BoardFileSchema = z.object({
  id: z.string().regex(/^[\w-]{1,80}$/),
  mimeType: z.string().regex(/^image\/[\w.+-]{1,40}$/),
  dataURL: z.string().startsWith("data:image/").max(LONGEST_BOARD_FILE),
  created: z.number(),
});
export type BoardFile = z.infer<typeof BoardFileSchema>;

export const BoardPictureSchema = z.object({
  x: place,
  y: place,
  width: z.number().positive().finite(),
  image: z.string().regex(/^data:image\/(webp|png);base64,/).max(LONGEST_BOARD_PICTURE),
});
export type BoardPicture = z.infer<typeof BoardPictureSchema>;

const elements = z.array(BoardElementSchema).max(MOST_BOARD_ELEMENTS);
const files = z.array(BoardFileSchema).max(100);
const Hand = { x: place, y: place, isDown: z.boolean(), tool: z.enum(["pointer", "laser"]), selected: z.array(elementId).max(200) };

export const WatchBoardsSchema = z.object({ type: z.literal("watch_boards"), boards: z.array(boardId).max(MOST_BOARDS_WATCHED) });
export const StepToBoardSchema = z.object({ type: z.literal("step_to_board"), board: boardId.nullable() });
export const ChangeBoardSchema = z.object({ type: z.literal("change_board"), board: boardId, elements });
export const AddBoardFileSchema = z.object({ type: z.literal("add_board_file"), board: boardId, file: BoardFileSchema });
export const PointOnBoardSchema = z.object({ type: z.literal("point_on_board"), board: boardId, ...Hand });
export const PictureBoardSchema = z.object({ type: z.literal("picture_board"), board: boardId, picture: BoardPictureSchema.nullable() });
export const FinishSketchSchema = z.object({
  type: z.literal("finish_sketch"),
  sketch: z.string().uuid(),
  result: z.union([z.object({ elements, files, picture: BoardPictureSchema.nullable() }), z.object({ failure: z.string().max(400) })]),
});
export type SketchResult = z.infer<typeof FinishSketchSchema>["result"];
export type BoardRequest =
  | z.infer<typeof WatchBoardsSchema>
  | z.infer<typeof StepToBoardSchema>
  | z.infer<typeof ChangeBoardSchema>
  | z.infer<typeof AddBoardFileSchema>
  | z.infer<typeof PointOnBoardSchema>
  | z.infer<typeof PictureBoardSchema>
  | z.infer<typeof FinishSketchSchema>;

export const SketchSchema = z.union([z.object({ elements: z.array(z.object({ type: z.string() }).passthrough()) }), z.object({ mermaid: z.string() })]);
export type Sketch = z.infer<typeof SketchSchema>;

export const BoardOpenedSchema = z.object({ type: z.literal("board_opened"), board: boardId, elements, files, isRefusal: z.boolean() });
export const BoardChangedSchema = z.object({ type: z.literal("board_changed"), board: boardId, elements });
export const BoardFileAddedSchema = AddBoardFileSchema.extend({ type: z.literal("board_file_added") });
export const BoardPointedSchema = PointOnBoardSchema.extend({ type: z.literal("board_pointed"), by: z.string() });
export const BoardPicturedSchema = PictureBoardSchema.extend({ type: z.literal("board_pictured") });
export const SketchWantedSchema = z.object({ type: z.literal("sketch_wanted"), id: z.string(), drawing: SketchSchema, elements, files });
export type BoardPointed = z.infer<typeof BoardPointedSchema>;
export type SketchWanted = z.infer<typeof SketchWantedSchema>;
export type BoardNews =
  | z.infer<typeof BoardOpenedSchema>
  | z.infer<typeof BoardChangedSchema>
  | z.infer<typeof BoardFileAddedSchema>
  | BoardPointed
  | z.infer<typeof BoardPicturedSchema>
  | SketchWanted;

type Edition = Pick<BoardElement, "version" | "versionNonce">;

export function isNewer(element: Edition, known: Edition | undefined): boolean {
  return !known || element.version > known.version || (element.version === known.version && element.versionNonce < known.versionNonce);
}
