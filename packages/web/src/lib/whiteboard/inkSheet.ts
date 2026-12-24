import { BOARD, type BoardMark, INKS, PAPERS, type PenStroke, STICKY_NOTE, type Sheet, drawMark } from "@t3-office/protocol";
import type { Entry, LiveBoard } from "./liveBoard.ts";

const BOARD_WHITE = "#fafaf7";
const SHADOW = "rgb(40 40 50 / 22%)";

type Ctx = CanvasRenderingContext2D;

function stick(ctx: Ctx, { paper, x, y, turn }: Sheet): void {
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = SHADOW;
  ctx.fillRect(-STICKY_NOTE / 2 + 4, -STICKY_NOTE / 2 + 6, STICKY_NOTE, STICKY_NOTE);
  ctx.fillStyle = PAPERS[paper];
  ctx.fillRect(-STICKY_NOTE / 2, -STICKY_NOTE / 2, STICKY_NOTE, STICKY_NOTE);
  ctx.restore();
}

function trace(ctx: Ctx, { ink, width, path }: PenStroke, from: number, to: number): number {
  let walked = 0;
  ctx.globalCompositeOperation = ink === "eraser" ? "destination-out" : "source-over";
  ctx.strokeStyle = ink === "eraser" ? "#000" : INKS[ink];
  ctx.lineWidth = width;
  ctx.beginPath();
  for (let i = 2; i < path.length; i += 2) {
    const [ax, ay, bx, by] = [path[i - 2]!, path[i - 1]!, path[i]!, path[i + 1]!];
    const step = Math.hypot(bx - ax, by - ay);
    const [start, end] = [Math.max(0, from - walked), Math.min(step, to - walked)];
    walked += step;
    if (end < start) continue;
    const at = (along: number) => [ax + ((bx - ax) * along) / (step || 1), ay + ((by - ay) * along) / (step || 1)] as const;
    ctx.moveTo(...at(start));
    ctx.lineTo(...at(end));
  }
  ctx.stroke();
  return walked;
}

function drawPart(ctx: Ctx, { drawn: { sheet, strokes } }: Pick<Entry, "drawn">, from: number, to: number): void {
  if (sheet && from === 0) stick(ctx, sheet);
  let before = 0;
  for (const stroke of strokes) {
    if (before > to) return;
    before += trace(ctx, stroke, from - before, to - before);
  }
}

function openPage(scale: number): Ctx {
  const canvas = Object.assign(document.createElement("canvas"), { width: BOARD.width * scale, height: BOARD.height * scale });
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  return ctx;
}

export class InkSheet {
  readonly scale: number;
  readonly #ctx: Ctx;
  readonly #drawn = new WeakMap<Entry, number>();
  #edition = -1;

  constructor(scale: number) {
    this.scale = scale;
    this.#ctx = openPage(scale);
  }

  get canvas(): HTMLCanvasElement {
    return this.#ctx.canvas;
  }

  follow(board: LiveBoard): boolean {
    let isChanged = false;
    const isNew = board.edition !== this.#edition;
    if (isNew) {
      this.#ctx.clearRect(0, 0, BOARD.width, BOARD.height);
      this.#edition = board.edition;
      isChanged = true;
    }
    for (const entry of board.entries) {
      const drawn = isNew ? 0 : (this.#drawn.get(entry) ?? 0);
      if (drawn >= entry.shown) continue;
      drawPart(this.#ctx, entry, drawn, entry.shown);
      this.#drawn.set(entry, entry.shown);
      isChanged = true;
    }
    return isChanged;
  }
}

export async function photograph(marks: readonly BoardMark[]): Promise<string> {
  const ink = openPage(1);
  for (const mark of marks) drawPart(ink, { drawn: drawMark(mark) }, 0, Infinity);
  const page = openPage(1);
  page.fillStyle = BOARD_WHITE;
  page.fillRect(0, 0, BOARD.width, BOARD.height);
  page.drawImage(ink.canvas, 0, 0);
  const { promise, resolve } = Promise.withResolvers<string>();
  const reader = new FileReader();
  reader.onload = () => resolve((reader.result as string).split(",")[1]!);
  page.canvas.toBlob((blob) => reader.readAsDataURL(blob!), "image/png");
  return promise;
}
