import fs from "node:fs";
import path from "node:path";
import {
  type BoardMark,
  BoardMarkSchema,
  type BoardNews,
  type BoardRequest,
  type ClientMessage,
  type LineMark,
  type PlacedFurniture,
  type ServerMessage,
  WRITING_PACE,
  drawMark,
  inkLength,
} from "@t3-office/protocol";
import { z } from "zod";
import { DRAW_EVERY_MS } from "./mcpBoards.ts";
import type { OfficeState } from "./officeState.ts";

const SAVE_AFTER_MS = 800;
const LOST_FOR_MS = 30 * 24 * 60 * 60 * 1000;
const MOST_MARKS = 1500;
const MOST_NUMBERS = 90_000;
const PEN_LIFT = 0.12;
const STEP_UP_WITHIN = 130;
const ABOUT_BOARDS: ReadonlySet<ClientMessage["type"]> = new Set<BoardRequest["type"]>([
  "watch_boards",
  "step_to_board",
  "draw_line",
  "write_on_board",
  "undo_on_board",
  "wipe_board",
]);

interface Board {
  marks: BoardMark[];
  wiped: BoardMark[];
  saving: ReturnType<typeof setTimeout> | null;
}

export interface BoardSurroundings {
  readonly office: OfficeState;
  readonly boardAt: (id: string) => PlacedFurniture | null;
  readonly canSee: (avatarId: string, board: PlacedFurniture) => boolean;
  readonly canDraw: (avatarId: string, board: PlacedFurniture) => boolean;
  readonly send: (socketId: string, message: ServerMessage) => void;
  readonly broadcast: (message: ServerMessage) => void;
}

interface Performance {
  readonly board: string;
  readonly rest: BoardMark[];
  readonly nextAt: number;
  timer: ReturnType<typeof setTimeout> | null;
}

type Performed = { readonly seconds: number } | { readonly refusal: string };

interface Watcher {
  readonly avatarId: string;
  readonly wanted: readonly string[];
  readonly shown: Set<string>;
}

export interface Drawer {
  readonly socketId: string;
  readonly avatarId: string;
}

const secondsFor = (mark: BoardMark): number => PEN_LIFT + inkLength(drawMark(mark)) / WRITING_PACE;
const numbersOn = (marks: readonly BoardMark[]): number => marks.reduce((sum, mark) => sum + (mark.kind === "line" ? mark.points.length : mark.text.length), 0);

export class Boards {
  readonly #folder: string | null;
  readonly #around: BoardSurroundings;
  readonly #boards = new Map<string, Board>();
  readonly #performances = new Map<string, Performance>();
  readonly #watchers = new Map<string, Watcher>();

  constructor(folder: string | null, around: BoardSurroundings) {
    this.#folder = folder;
    this.#around = around;
    if (folder && fs.existsSync(folder)) this.#clearLost(folder);
  }

  isAbout(message: ClientMessage): message is BoardRequest {
    return ABOUT_BOARDS.has(message.type);
  }

  marksOn(id: string): readonly BoardMark[] {
    return this.#open(id).marks;
  }

  handle(request: BoardRequest, by: Drawer): void {
    if (request.type === "watch_boards") return this.#watch(request.boards, by);
    if (request.type === "step_to_board") return this.#step(request.board, by.avatarId);
    const item = this.#around.boardAt(request.board);
    if (!item) return;
    if (!this.#around.canDraw(by.avatarId, item)) return this.#refuse(by.socketId, request.board, "This room is locked or offline. You can look at its whiteboard but not draw on it.");
    const board = this.#open(request.board);
    if (request.type === "undo_on_board") return this.#undo(request.board, by.avatarId);
    if (request.type === "wipe_board") {
      if (board.marks.length === 0) return;
      [board.wiped, board.marks] = [board.marks, []];
      this.#keep(request.board);
      return this.#tell({ type: "board_shown", board: request.board, marks: [] });
    }
    if (request.type === "write_on_board") {
      this.write(request.board, { ...request.mark, by: by.avatarId }, by.socketId);
      return;
    }
    const { ink, width, points, isDone, id } = request;
    const drawn = board.marks.findLast((mark): mark is LineMark => mark.id === id && mark.by === by.avatarId && mark.kind === "line");
    if (!drawn && points.length === 0) return;
    if (this.#isFull(board, points.length)) return this.#refuse(by.socketId, request.board, "The whiteboard is full. Wipe it or undo something first.");
    if (drawn) drawn.points.push(...points);
    else board.marks.push({ kind: "line", id, by: by.avatarId, ink, width, points });
    this.#keep(request.board);
    this.#tell({ ...request, type: "line_drawn", by: by.avatarId }, by.socketId);
  }

  write(id: string, mark: BoardMark, from?: string): boolean {
    const board = this.#open(id);
    if (this.#isFull(board, 1)) {
      if (from) this.#refuse(from, id, "The whiteboard is full. Wipe it or undo something first.");
      return false;
    }
    board.marks.push(mark);
    this.#keep(id);
    this.#tell({ type: "board_written", board: id, mark }, from);
    return true;
  }

  perform(id: string, by: string, marks: readonly BoardMark[], replacesOwn: boolean): Performed {
    const last = this.#performances.get(by);
    const wait = Math.ceil(((last?.nextAt ?? 0) - Date.now()) / 1000);
    if (wait > 0) return { refusal: `Your last drawing is still fresh. Draw again in ${wait} seconds.` };
    if (this.#isFull(this.#open(id), numbersOn(marks))) return { refusal: "The whiteboard is full. Ask the people there to wipe it." };
    if (replacesOwn) this.#eraseAllBy(id, by);
    const seconds = marks.reduce((sum, mark) => sum + secondsFor(mark), 0);
    const performance: Performance = { board: id, rest: [...marks], timer: null, nextAt: Date.now() + Math.max(DRAW_EVERY_MS, seconds * 1000) };
    this.#performances.set(by, performance);
    this.#continue(performance);
    return { seconds: Math.ceil(seconds) };
  }

  #continue(performance: Performance): void {
    const mark = performance.rest.shift();
    performance.timer = null;
    if (!mark || !this.#around.boardAt(performance.board) || !this.write(performance.board, mark)) return;
    performance.timer = setTimeout(() => this.#continue(performance), secondsFor(mark) * 1000);
  }

  #eraseAllBy(id: string, author: string): void {
    const board = this.#open(id);
    board.marks = board.marks.filter(({ by }) => by !== author);
    this.#keep(id);
    this.#tell({ type: "board_shown", board: id, marks: board.marks });
  }

  carry(from: string, to: string): void {
    const board = this.#open(from);
    this.#boards.delete(from);
    if (board.saving) clearTimeout(board.saving);
    if (this.#folder) fs.rmSync(this.#fileOf(this.#folder, from), { force: true });
    if (board.marks.length === 0) return;
    this.#boards.set(to, { ...board, saving: null });
    this.#keep(to);
    this.#tell({ type: "board_shown", board: to, marks: board.marks });
  }

  forget(id: string): void {
    const board = this.#boards.get(id);
    if (board?.saving) clearTimeout(board.saving);
    this.#boards.delete(id);
    if (this.#folder) fs.rmSync(this.#fileOf(this.#folder, id), { force: true });
  }

  leave(socketId: string): void {
    this.#watchers.delete(socketId);
  }

  showAllowed(): void {
    for (const [socketId, { avatarId, wanted, shown }] of this.#watchers) {
      for (const board of wanted) {
        const isSeen = this.#isSeenBy(avatarId, board);
        if (isSeen === shown.has(board)) continue;
        if (isSeen) shown.add(board);
        else shown.delete(board);
        this.#around.send(socketId, { type: "board_shown", board, marks: isSeen ? this.#open(board).marks : [] });
      }
    }
  }

  flush(): void {
    for (const performance of this.#performances.values()) {
      if (performance.timer) clearTimeout(performance.timer);
      for (const mark of performance.rest.splice(0)) this.write(performance.board, mark);
    }
    for (const [id, { saving }] of this.#boards) if (saving) this.#save(id);
  }

  #watch(ids: readonly string[], { socketId, avatarId }: Drawer): void {
    const before = this.#watchers.get(socketId)?.shown;
    this.#watchers.set(socketId, { avatarId, wanted: ids, shown: new Set(ids.filter((id) => before?.has(id))) });
    this.showAllowed();
  }

  #step(id: string | null, avatarId: string): void {
    const { office, boardAt, canSee, broadcast } = this.#around;
    const actor = office.getAvatar(avatarId);
    const item = id === null ? null : boardAt(id);
    if (!actor || (id !== null && (!item || !canSee(avatarId, item) || Math.hypot(actor.x - item.x, actor.y - item.y) > STEP_UP_WITHIN))) return;
    const avatar = office.stepToBoard(avatarId, id);
    if (avatar) broadcast({ type: "avatar_updated", avatar });
  }

  #undo(id: string, avatarId: string): void {
    const board = this.#open(id);
    if (board.marks.length === 0) {
      [board.marks, board.wiped] = [board.wiped, []];
      this.#keep(id);
      return this.#tell({ type: "board_shown", board: id, marks: board.marks });
    }
    const last = board.marks.findLastIndex(({ by }) => by === avatarId);
    if (last < 0) return;
    const [undone] = board.marks.splice(last, 1);
    this.#keep(id);
    this.#tell({ type: "mark_undone", board: id, id: undone!.id });
  }

  #refuse(socketId: string, board: string, message: string): void {
    const { send } = this.#around;
    send(socketId, { type: "error", message });
    send(socketId, { type: "board_shown", board, marks: this.#open(board).marks });
  }

  #tell(news: BoardNews, except?: string): void {
    this.showAllowed();
    for (const [socketId, { shown }] of this.#watchers) if (socketId !== except && shown.has(news.board)) this.#around.send(socketId, news);
  }

  #isSeenBy(avatarId: string, id: string): boolean {
    const item = this.#around.boardAt(id);
    return item !== null && this.#around.canSee(avatarId, item);
  }

  #isFull({ marks }: Board, more: number): boolean {
    return marks.length >= MOST_MARKS || numbersOn(marks) + more > MOST_NUMBERS;
  }

  #open(id: string): Board {
    const known = this.#boards.get(id);
    if (known) return known;
    const file = this.#folder && this.#fileOf(this.#folder, id);
    const marks = file && fs.existsSync(file) ? z.array(BoardMarkSchema).parse(JSON.parse(fs.readFileSync(file, "utf8"))) : [];
    const board: Board = { marks, wiped: [], saving: null };
    this.#boards.set(id, board);
    return board;
  }

  #keep(id: string): void {
    this.#boards.get(id)!.saving ??= setTimeout(() => this.#save(id), SAVE_AFTER_MS);
  }

  #save(id: string): void {
    const board = this.#boards.get(id)!;
    if (board.saving) clearTimeout(board.saving);
    board.saving = null;
    if (!this.#folder) return;
    fs.mkdirSync(this.#folder, { recursive: true, mode: 0o700 });
    const file = this.#fileOf(this.#folder, id);
    fs.writeFileSync(`${file}.next`, JSON.stringify(board.marks), { mode: 0o600 });
    fs.renameSync(`${file}.next`, file);
  }

  #fileOf(folder: string, id: string): string {
    return path.join(folder, `${encodeURIComponent(id)}.json`);
  }

  #clearLost(folder: string): void {
    for (const name of fs.readdirSync(folder)) {
      const file = path.join(folder, name);
      const id = decodeURIComponent(name.slice(0, name.indexOf(".json")));
      if (!this.#around.boardAt(id) && Date.now() - fs.statSync(file).mtimeMs > LOST_FOR_MS) fs.rmSync(file);
    }
  }
}
