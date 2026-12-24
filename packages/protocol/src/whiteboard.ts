import { z } from "zod";
import { writeByHand } from "./handwriting.ts";

export const BOARD = { width: 1480, height: 1040 } as const;
export const MOST_BOARDS_WATCHED = 40;
export const MOST_POINTS_AT_ONCE = 400;
export const LONGEST_BOARD_TEXT = 400;
export const LONGEST_STICKY_NOTE = 120;
export const STICKY_NOTE = 210;
export const TEXT_SIZES = { small: 26, medium: 42, large: 72 } as const;
export const PEN_WIDTHS = { thin: 6, medium: 11, thick: 22 } as const;
export const ERASER_WIDTH = 70;

const NOTE_MARGIN = 18;
const NOTE_TEXT = 46;
const TEXT_PEN = 0.15;
const CURVE_STEP = 9;
export const WRITING_PACE = 1500;

export const INKS = { black: "#101115", blue: "#0a3a9c", red: "#bd1414", green: "#057a33" } as const;
export const PAPERS = { yellow: "#ffe27a", pink: "#ffb3c1", blue: "#a9d8f5", green: "#bfe8a8" } as const;

const keysOf = <T extends string>(table: Readonly<Record<T, unknown>>) => z.enum(Object.keys(table) as [T, ...T[]]);
export const InkSchema = keysOf(INKS);
export type Ink = z.infer<typeof InkSchema>;
export const PaperSchema = keysOf(PAPERS);
export type Paper = z.infer<typeof PaperSchema>;
export const TextSizeSchema = keysOf(TEXT_SIZES);

const across = z.number().int().min(0).max(BOARD.width);
const down = z.number().int().min(0).max(BOARD.height);
const pointsSchema = z.array(z.number().int().min(0).max(BOARD.width)).max(MOST_POINTS_AT_ONCE * 2).refine((points) => points.length % 2 === 0, "points are pairs of x and y");
const markId = z.string().min(1).max(40);
const boardId = z.string().min(1).max(120);

const LineShape = { id: markId, ink: InkSchema.or(z.literal("eraser")), width: z.number().int().min(3).max(120) };
const TextShape = { id: markId, x: across, y: down };

export const LineMarkSchema = z.object({ kind: z.literal("line"), by: z.string(), ...LineShape, points: z.array(z.number()) });
export type LineMark = z.infer<typeof LineMarkSchema>;
const NewTextSchema = z.object({ kind: z.literal("text"), ...TextShape, ink: InkSchema, size: TextSizeSchema, text: z.string().trim().min(1).max(LONGEST_BOARD_TEXT) });
const NewNoteSchema = z.object({ kind: z.literal("note"), ...TextShape, paper: PaperSchema, text: z.string().trim().min(1).max(LONGEST_STICKY_NOTE) });
export const NewWritingSchema = z.discriminatedUnion("kind", [NewTextSchema, NewNoteSchema]);
export type NewWriting = z.infer<typeof NewWritingSchema>;
const by = { by: z.string() };
export const BoardMarkSchema = z.discriminatedUnion("kind", [LineMarkSchema, NewTextSchema.extend(by), NewNoteSchema.extend(by)]);
export type BoardMark = z.infer<typeof BoardMarkSchema>;

export const WatchBoardsSchema = z.object({ type: z.literal("watch_boards"), boards: z.array(boardId).max(MOST_BOARDS_WATCHED) });
export const StepToBoardSchema = z.object({ type: z.literal("step_to_board"), board: boardId.nullable() });
export const DrawLineSchema = z.object({ type: z.literal("draw_line"), board: boardId, ...LineShape, points: pointsSchema, isDone: z.boolean() });
export const WriteOnBoardSchema = z.object({ type: z.literal("write_on_board"), board: boardId, mark: NewWritingSchema });
export const UndoOnBoardSchema = z.object({ type: z.literal("undo_on_board"), board: boardId });
export const WipeBoardSchema = z.object({ type: z.literal("wipe_board"), board: boardId });
export type BoardRequest =
  | z.infer<typeof WatchBoardsSchema>
  | z.infer<typeof StepToBoardSchema>
  | z.infer<typeof DrawLineSchema>
  | z.infer<typeof WriteOnBoardSchema>
  | z.infer<typeof UndoOnBoardSchema>
  | z.infer<typeof WipeBoardSchema>;

export const BoardShownSchema = z.object({ type: z.literal("board_shown"), board: boardId, marks: z.array(BoardMarkSchema) });
export const LineDrawnSchema = DrawLineSchema.extend({ type: z.literal("line_drawn"), by: z.string() });
export type LineDrawn = z.infer<typeof LineDrawnSchema>;
export const BoardWrittenSchema = z.object({ type: z.literal("board_written"), board: boardId, mark: BoardMarkSchema });
export const MarkUndoneSchema = z.object({ type: z.literal("mark_undone"), board: boardId, id: markId });
export type BoardNews = z.infer<typeof BoardShownSchema> | LineDrawn | z.infer<typeof BoardWrittenSchema> | z.infer<typeof MarkUndoneSchema>;

export interface PenStroke {
  readonly ink: Ink | "eraser";
  readonly width: number;
  readonly path: readonly number[];
}

export interface Sheet {
  readonly paper: Paper;
  readonly x: number;
  readonly y: number;
  readonly turn: number;
}

export interface DrawnMark {
  readonly sheet: Sheet | null;
  readonly strokes: readonly PenStroke[];
}

export function followPen(points: readonly number[]): number[] {
  const last = points.length / 2 - 1;
  const xAt = (i: number) => points[i * 2]!;
  const yAt = (i: number) => points[i * 2 + 1]!;
  const path = [xAt(0), yAt(0)];
  if (last <= 1) return [...path, xAt(last), yAt(last)];
  let [fromX, fromY] = path as [number, number];
  for (let i = 1; i < last; i += 1) {
    const [bendX, bendY] = [xAt(i), yAt(i)];
    const [toX, toY] = i === last - 1 ? [xAt(last), yAt(last)] : [(bendX + xAt(i + 1)) / 2, (bendY + yAt(i + 1)) / 2];
    const steps = Math.max(1, Math.min(12, Math.ceil((Math.hypot(bendX - fromX, bendY - fromY) + Math.hypot(toX - bendX, toY - bendY)) / CURVE_STEP)));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      path.push(a * fromX + b * bendX + c * toX, a * fromY + b * bendY + c * toY);
    }
    [fromX, fromY] = [toX, toY];
  }
  return path;
}

export function lengthOf(path: readonly number[]): number {
  let length = 0;
  for (let i = 2; i < path.length; i += 2) length += Math.hypot(path[i]! - path[i - 2]!, path[i + 1]! - path[i - 1]!);
  return length;
}

export const inkLength = ({ strokes }: DrawnMark): number => strokes.reduce((sum, { path }) => sum + lengthOf(path), 1);

function tiltOf(id: string): number {
  return ([...id].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) % 997, 7) / 997 - 0.5) * 0.09;
}

function penLines(strokes: readonly (readonly number[])[], ink: Ink, size: number): PenStroke[] {
  return strokes.map((points) => ({ ink, width: Math.max(4, size * TEXT_PEN), path: followPen(points) }));
}

export function drawMark(mark: BoardMark): DrawnMark {
  if (mark.kind === "line") return { sheet: null, strokes: [{ ink: mark.ink, width: mark.width, path: followPen(mark.points) }] };
  if (mark.kind === "text") {
    const size = TEXT_SIZES[mark.size];
    return { sheet: null, strokes: penLines(writeByHand(mark.text, mark.x, mark.y, size, BOARD.width - mark.x).strokes, mark.ink, size) };
  }
  const room = STICKY_NOTE - NOTE_MARGIN * 2;
  let size = NOTE_TEXT;
  let written = writeByHand(mark.text, 0, 0, size, room);
  while (written.height > room || (written.isBroken && size > TEXT_SIZES.small)) written = writeByHand(mark.text, 0, 0, (size *= 0.9), room);
  const turn = tiltOf(mark.id);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const corner = NOTE_MARGIN - STICKY_NOTE / 2;
  const [centerX, centerY] = [mark.x + STICKY_NOTE / 2, mark.y + STICKY_NOTE / 2];
  const onSheet = written.strokes.map((stroke) => {
    const turned: number[] = [];
    for (let i = 0; i < stroke.length; i += 2) {
      const [x, y] = [stroke[i]! + corner, stroke[i + 1]! + corner];
      turned.push(centerX + x * cos - y * sin, centerY + x * sin + y * cos);
    }
    return turned;
  });
  return { sheet: { paper: mark.paper, x: centerX, y: centerY, turn }, strokes: penLines(onSheet, "black", size) };
}
