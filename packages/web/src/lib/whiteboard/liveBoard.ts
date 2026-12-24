import { type BoardMark, type DrawnMark, type Ink, type LineMark, type LineDrawn, WRITING_PACE, drawMark, inkLength } from "@t3-office/protocol";

const PEN_PACE = 700;
const CATCHES_UP = 5;

export interface Pen {
  readonly x: number;
  readonly y: number;
  readonly ink: Ink | "eraser";
  readonly isDown: boolean;
}

export interface Entry {
  mark: BoardMark;
  drawn: DrawnMark;
  length: number;
  shown: number;
  readonly isWritten: boolean;
}

function settledPart(mark: LineMark): LineMark {
  const { points } = mark;
  if (points.length < 6) return { ...mark, points: points.slice(0, 2) };
  const [x0, y0, x1, y1] = points.slice(-4) as [number, number, number, number];
  return { ...mark, points: [...points.slice(0, -2), (x0 + x1) / 2, (y0 + y1) / 2] };
}

function reach({ strokes }: DrawnMark, shown: number): Pen | null {
  let left = shown;
  let last: Pen | null = null;
  for (const { ink, path } of strokes) {
    for (let i = 2; i < path.length; i += 2) {
      const step = Math.hypot(path[i]! - path[i - 2]!, path[i + 1]! - path[i - 1]!);
      if (step >= left) {
        const share = step === 0 ? 0 : left / step;
        return { x: path[i - 2]! + (path[i]! - path[i - 2]!) * share, y: path[i - 1]! + (path[i + 1]! - path[i - 1]!) * share, ink, isDown: true };
      }
      left -= step;
    }
    last = { x: path.at(-2)!, y: path.at(-1)!, ink, isDown: true };
  }
  return last;
}

export class LiveBoard {
  readonly entries: Entry[] = [];
  readonly #pens = new Map<string, Pen>();
  edition = 0;

  get marks(): readonly BoardMark[] {
    return this.entries.map(({ mark }) => mark);
  }

  show(marks: readonly BoardMark[]): void {
    this.entries.splice(0, Infinity, ...marks.map((mark) => this.#enter(mark, true, true)));
    this.edition += 1;
  }

  draw({ id, by, ink, width, points, isDone }: Omit<LineDrawn, "type" | "board">, isOwn: boolean): void {
    let entry = this.entries.findLast(({ mark }) => mark.id === id && mark.by === by);
    if (!entry) {
      if (points.length === 0) return;
      entry = this.#enter({ kind: "line", id, by, ink, width, points: [] }, false, false);
      this.entries.push(entry);
    }
    if (entry.mark.kind !== "line") return;
    entry.mark = { ...entry.mark, points: [...entry.mark.points, ...points] };
    entry.drawn = drawMark(isDone ? entry.mark : settledPart(entry.mark));
    entry.length = inkLength(entry.drawn);
    if (isOwn) entry.shown = entry.length;
  }

  write(mark: BoardMark, isOwn: boolean): void {
    this.entries.push(this.#enter(mark, true, isOwn));
  }

  undo(id: string): void {
    const at = this.entries.findLastIndex(({ mark }) => mark.id === id);
    if (at < 0) return;
    this.entries.splice(at, 1);
    this.edition += 1;
  }

  penOf(author: string): Pen | null {
    return this.#pens.get(author) ?? null;
  }

  advance(dt: number): void {
    const behind = new Map<string, number>();
    for (const { mark, length, shown, isWritten } of this.entries) if (shown < length && !isWritten) behind.set(mark.by, (behind.get(mark.by) ?? 0) + length - shown);
    for (const [author, pen] of this.#pens) if (pen.isDown) this.#pens.set(author, { ...pen, isDown: false });
    const busy = new Set<string>();
    for (const entry of this.entries) {
      const { mark, length, drawn } = entry;
      if (entry.shown >= length || busy.has(mark.by)) continue;
      busy.add(mark.by);
      const pace = entry.isWritten ? WRITING_PACE : Math.max(PEN_PACE, behind.get(mark.by)! * CATCHES_UP);
      entry.shown = Math.min(length, entry.shown + pace * dt);
      const pen = reach(drawn, entry.shown);
      if (pen) this.#pens.set(mark.by, pen);
    }
  }

  #enter(mark: BoardMark, isWritten: boolean, isShown: boolean): Entry {
    const drawn: DrawnMark = mark.kind === "line" && mark.points.length === 0 ? { sheet: null, strokes: [] } : drawMark(mark);
    const length = inkLength(drawn);
    return { mark, drawn, length, shown: isShown ? length : 0, isWritten };
  }
}
