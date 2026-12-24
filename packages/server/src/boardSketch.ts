import { BOARD, type BoardMark, type Ink, InkSchema, LONGEST_BOARD_TEXT, LONGEST_STICKY_NOTE, PaperSchema, PEN_WIDTHS, STICKY_NOTE, TEXT_SIZES, TextSizeSchema, writeByHand } from "@t3-office/protocol";
import { z } from "zod";

const SPACING = 24;
const UNSTEADY = 3.2;
const ARROW_HEAD = { length: 34, angle: 0.5 } as const;

const x = z.number().min(0).max(BOARD.width);
const y = z.number().min(0).max(BOARD.height);
const ink = InkSchema.default("black");
const text = (longest: number) => z.string().trim().min(1).max(longest);
const frame = { x, y, w: z.number().min(20).max(BOARD.width), h: z.number().min(20).max(BOARD.height), text: text(LONGEST_BOARD_TEXT).optional(), ink };
const points = z.array(z.tuple([x, y])).min(2).max(60);

export const ShapeSchema = z.discriminatedUnion("shape", [
  z.object({ shape: z.literal("box"), ...frame }).strict(),
  z.object({ shape: z.literal("ellipse"), ...frame }).strict(),
  z.object({ shape: z.literal("line"), points, ink }).strict(),
  z.object({ shape: z.literal("arrow"), points, ink }).strict(),
  z.object({ shape: z.literal("text"), x, y, text: text(LONGEST_BOARD_TEXT), size: TextSizeSchema.default("medium"), ink }).strict(),
  z.object({ shape: z.literal("note"), x, y, text: text(LONGEST_STICKY_NOTE), paper: PaperSchema.default("yellow") }).strict(),
]);
export type Shape = z.infer<typeof ShapeSchema>;
type Spot = readonly [number, number];

const within = (value: number, size: number): number => Math.round(Math.max(0, Math.min(size, value)));

function byHand(corners: readonly Spot[], seed: number): number[] {
  const path: number[] = [];
  let walked = seed * 40;
  const put = ([atX, atY]: Spot) => path.push(within(atX + Math.sin(walked / 61) * UNSTEADY, BOARD.width), within(atY + Math.cos(walked / 47) * UNSTEADY, BOARD.height));
  corners.forEach((corner, i) => {
    const before = corners[i - 1];
    if (before) {
      const length = Math.hypot(corner[0] - before[0], corner[1] - before[1]);
      const steps = Math.max(1, Math.round(length / SPACING));
      for (let step = 1; step < steps; step += 1) {
        put([before[0] + ((corner[0] - before[0]) * step) / steps, before[1] + ((corner[1] - before[1]) * step) / steps]);
        walked += length / steps;
      }
    }
    put(corner);
    if (i > 0 && i < corners.length - 1) path.push(...path.slice(-2));
  });
  return path;
}

function headOf(corners: readonly Spot[]): readonly Spot[] {
  const [tip, before] = [corners.at(-1)!, corners.at(-2)!];
  const heading = Math.atan2(before[1] - tip[1], before[0] - tip[0]);
  const side = (turn: number): Spot => [tip[0] + Math.cos(heading + turn) * ARROW_HEAD.length, tip[1] + Math.sin(heading + turn) * ARROW_HEAD.length];
  return [side(ARROW_HEAD.angle), tip, side(-ARROW_HEAD.angle)];
}

function ring({ x: left, y: top, w, h }: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): readonly Spot[] {
  const steps = Math.max(16, Math.round((w + h) / 30));
  return Array.from({ length: steps + 2 }, (_, i) => {
    const angle = -Math.PI / 2 + (i / steps) * Math.PI * 2;
    return [left + w / 2 + (Math.cos(angle) * w) / 2, top + h / 2 + (Math.sin(angle) * h) / 2];
  });
}

export function sketch(shapes: readonly Shape[], by: string, name: string): BoardMark[] {
  let count = 0;
  const nextId = () => `${name}-${(count += 1)}`;
  const line = (path: number[], colour: Ink): BoardMark => ({ kind: "line", id: nextId(), by, ink: colour, width: PEN_WIDTHS.medium, points: path });
  return shapes.flatMap((shape): BoardMark[] => {
    if (shape.shape === "note") return [{ kind: "note", id: nextId(), by, x: within(shape.x, BOARD.width - STICKY_NOTE), y: within(shape.y, BOARD.height - STICKY_NOTE), paper: shape.paper, text: shape.text }];
    if (shape.shape === "text") return [{ kind: "text", id: nextId(), by, x: within(shape.x, BOARD.width), y: within(shape.y, BOARD.height), ink: shape.ink, size: shape.size, text: shape.text }];
    if (shape.shape === "line") return [line(byHand(shape.points, count), shape.ink)];
    if (shape.shape === "arrow") return [line(byHand(shape.points, count), shape.ink), line(byHand(headOf(shape.points), count), shape.ink)];
    const { x: left, y: top, w, h } = shape;
    const outline = shape.shape === "ellipse" ? ring(shape).flatMap(([atX, atY]) => [within(atX, BOARD.width), within(atY, BOARD.height)]) : byHand([[left, top], [left + w, top], [left + w, top + h], [left, top + h], [left, top]], count);
    return [line(outline, shape.ink), ...(shape.text ? [label(shape.text, shape, shape.ink, by, nextId())] : [])];
  });
}

function label(words: string, { x: left, y: top, w, h }: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }, colour: Ink, by: string, id: string): BoardMark {
  const sizes = ["medium", "small"] as const;
  const measured = sizes.map((size) => ({ size, ...writeByHand(words, 0, 0, TEXT_SIZES[size], w * 0.86) }));
  const { size, width, height, lines } = measured.find((each) => each.height < h * 0.84 && each.width <= w * 0.9) ?? measured.at(-1)!;
  return { kind: "text", id, by, ink: colour, size, x: within(left + (w - width) / 2, BOARD.width), y: within(top + (h - height) / 2, BOARD.height), text: lines.join("\n") };
}
