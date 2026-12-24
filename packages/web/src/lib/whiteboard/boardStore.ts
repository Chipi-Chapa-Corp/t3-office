import type { BoardMark, BoardNews, BoardRequest, Ink, NewWriting } from "@t3-office/protocol";
import { LiveBoard, type Pen } from "./liveBoard.ts";

const TELL_EVERY_MS = 70;
const POINT_EVERY = 7;

export interface Nib {
  readonly ink: Ink | "eraser";
  readonly width: number;
}

export interface Spot {
  readonly x: number;
  readonly y: number;
}

interface Drawing extends Nib {
  readonly board: string;
  readonly id: string;
  untold: number[];
  last: Spot;
  toldAt: number;
}

export class BoardStore {
  readonly #boards = new Map<string, LiveBoard>();
  readonly #send: (request: BoardRequest) => void;
  readonly #listeners = new Set<() => void>();
  #watched = "";
  #drawing: Drawing | null = null;
  selfId = "";
  ownPen: Pen | null = null;
  aim: ((board: string, clientX: number, clientY: number) => Spot | null) | null = null;

  constructor(send: (request: BoardRequest) => void) {
    this.#send = send;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  join(selfId: string): void {
    this.selfId = selfId;
    this.#watched = "";
    this.#drawing = null;
  }

  watch(boards: readonly string[]): void {
    const wanted = boards.join();
    if (wanted === this.#watched || !this.selfId) return;
    this.#watched = wanted;
    for (const id of this.#boards.keys()) if (!boards.includes(id)) this.#boards.delete(id);
    this.#send({ type: "watch_boards", boards: [...boards] });
    this.#notify();
  }

  hear(news: BoardNews): void {
    const board = this.#open(news.board);
    if (news.type === "board_shown") board.show(news.marks);
    else if (news.type === "line_drawn") board.draw(news, false);
    else if (news.type === "board_written") board.write(news.mark, false);
    else board.undo(news.id);
    this.#notify();
  }

  board(id: string): LiveBoard | null {
    return this.#boards.get(id) ?? null;
  }

  marksOn(id: string): readonly BoardMark[] {
    return this.#boards.get(id)?.marks ?? [];
  }

  isBlank = (id: string): boolean => (this.#boards.get(id)?.entries.length ?? 0) === 0;

  step(board: string | null): void {
    this.lift();
    this.ownPen = null;
    this.#send({ type: "step_to_board", board });
  }

  press(board: string, nib: Nib, { x, y }: Spot): void {
    this.lift();
    this.#drawing = { board, ...nib, id: crypto.randomUUID().slice(0, 13), untold: [x, y], last: { x, y }, toldAt: performance.now() };
    this.#show(this.#drawing, [x, y], false);
  }

  drag(spot: Spot): void {
    const drawing = this.#drawing;
    if (!drawing || Math.hypot(spot.x - drawing.last.x, spot.y - drawing.last.y) < POINT_EVERY) return;
    drawing.last = spot;
    drawing.untold.push(spot.x, spot.y);
    this.#show(drawing, [spot.x, spot.y], false);
    if (performance.now() - drawing.toldAt > TELL_EVERY_MS) this.#tell(drawing, false);
  }

  lift(): void {
    const drawing = this.#drawing;
    if (!drawing) return;
    this.#drawing = null;
    this.#show(drawing, [], true);
    this.#tell(drawing, true);
    this.#notify();
  }

  write(board: string, mark: NewWriting): void {
    this.#open(board).write({ ...mark, by: this.selfId }, true);
    this.#send({ type: "write_on_board", board, mark });
    this.#notify();
  }

  undo(board: string): void {
    this.#send({ type: "undo_on_board", board });
  }

  wipe(board: string): void {
    this.#send({ type: "wipe_board", board });
  }

  #show({ board, id, ink, width }: Drawing, points: number[], isDone: boolean): void {
    this.#open(board).draw({ id, by: this.selfId, ink, width, points, isDone }, true);
  }

  #tell(drawing: Drawing, isDone: boolean): void {
    const { board, id, ink, width, untold } = drawing;
    this.#send({ type: "draw_line", board, id, ink, width, points: untold, isDone });
    drawing.untold = [];
    drawing.toldAt = performance.now();
  }

  #open(id: string): LiveBoard {
    const known = this.#boards.get(id);
    if (known) return known;
    const board = new LiveBoard();
    this.#boards.set(id, board);
    return board;
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }
}
