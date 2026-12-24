import { randomUUID } from "node:crypto";
import { type BoardElement, type BoardFile, type BoardNews, type BoardPicture, type BoardRequest, type ClientMessage, MOST_BOARD_ELEMENTS, type PlacedFurniture, type ServerMessage, type Sketch, type SketchResult, isNewer } from "@t3-office/protocol";
import { BoardFolder, type Wish } from "./boardFolder.ts";
import { DRAW_EVERY_MS, type Sketched } from "./mcpBoards.ts";
import type { OfficeState } from "./officeState.ts";

const SAVE_AFTER_MS = 800;
const MOST_LETTERS = 6_000_000;
const MOST_FILE_LETTERS = 30_000_000;
const STEP_UP_WITHIN = 130;
const SKETCH_WITHIN_MS = 15_000;
const HANDS_ASKED = 3;
const PICTURE_IS_LATE_MS = 4_000;
const MOST_WISHES = 10;
const WISH_TRIES = 3;
const FULL = "The whiteboard is full. Take something away first.";
const ABOUT_BOARDS: ReadonlySet<ClientMessage["type"]> = new Set<BoardRequest["type"]>(["watch_boards", "step_to_board", "change_board", "add_board_file", "point_on_board", "picture_board", "finish_sketch"]);

interface Drawn {
  readonly by: string;
  readonly element: BoardElement;
  readonly letters: number;
}

interface Board {
  readonly drawn: Map<string, Drawn>;
  readonly files: Map<string, BoardFile>;
  picture: BoardPicture | null;
  isPictured: boolean;
  picturing: ReturnType<typeof setTimeout> | null;
  letters: number;
  saving: ReturnType<typeof setTimeout> | null;
  wishes: readonly Wish[];
  isGranting: boolean;
}

export interface BoardSurroundings {
  readonly office: OfficeState;
  readonly boardAt: (id: string) => PlacedFurniture | null;
  readonly canSee: (avatarId: string, board: PlacedFurniture) => boolean;
  readonly canDraw: (avatarId: string, board: PlacedFurniture) => boolean;
  readonly present: () => Iterable<readonly [socketId: string, avatarId: string]>;
  readonly send: (socketId: string, message: ServerMessage) => void;
  readonly broadcast: (message: ServerMessage) => void;
}

interface Watcher {
  readonly avatarId: string;
  readonly wanted: readonly string[];
  readonly shown: Set<string>;
}

interface Opened {
  readonly avatarId: string;
  readonly board: string;
}

interface Asked {
  readonly socketId: string;
  readonly answer: (result: SketchResult | null) => void;
}

export interface Drawer {
  readonly socketId: string;
  readonly avatarId: string;
}

const drawnBy = (by: string, element: BoardElement): Drawn => ({ by, element, letters: JSON.stringify(element).length });

export class Boards {
  readonly #folder: BoardFolder | null;
  readonly #around: BoardSurroundings;
  readonly #boards = new Map<string, Board>();
  readonly #watchers = new Map<string, Watcher>();
  readonly #openBy = new Map<string, Opened>();
  readonly #asked = new Map<string, Asked>();
  readonly #sketchedAt = new Map<string, number>();

  constructor(folder: string | null, around: BoardSurroundings) {
    this.#around = around;
    this.#folder = folder === null ? null : new BoardFolder(folder, (id) => around.boardAt(id) !== null);
    for (const id of this.#folder?.wishedFor() ?? []) this.#board(id);
  }

  isAbout(message: ClientMessage): message is BoardRequest {
    return ABOUT_BOARDS.has(message.type);
  }

  drawnOn(id: string): readonly Pick<Drawn, "by" | "element">[] {
    return [...this.#board(id).drawn.values()].filter(({ element }) => !element.isDeleted);
  }

  pictureOf(id: string): BoardPicture | null {
    return this.#board(id).picture;
  }

  waitingFor(id: string): number {
    return this.#board(id).wishes.length;
  }

  handle(request: BoardRequest, by: Drawer): void {
    if (request.type === "watch_boards") return this.#watch(request.boards, by);
    if (request.type === "step_to_board") return this.#step(request.board, by);
    if (request.type === "finish_sketch") {
      const asked = this.#asked.get(request.sketch);
      if (asked?.socketId === by.socketId) asked.answer(request.result);
      return;
    }
    const { board: id } = request;
    if (!this.#isSeenBy(by.avatarId, id)) return;
    if (request.type === "point_on_board") return this.#tellWatchers({ ...request, type: "board_pointed", by: by.avatarId }, by.socketId);
    if (!this.#around.canDraw(by.avatarId, this.#around.boardAt(id)!)) return this.#refuse(by.socketId, id, "This room is locked or offline. You can look at its whiteboard but not draw on it.");
    if (request.type === "picture_board") return this.#hang(id, request.picture, by.socketId);
    if (request.type === "add_board_file") {
      if (!this.#addFile(id, request.file, by.socketId)) this.#refuse(by.socketId, id, "There is no more room for pictures on this whiteboard. Take one away first.");
      return;
    }
    if (!this.#draw(id, request.elements, by.avatarId, by.socketId)) this.#refuse(by.socketId, id, FULL);
  }

  async sketch(id: string, by: string, drawing: Sketch, replacesOwn: boolean): Promise<Sketched> {
    const wait = Math.ceil(((this.#sketchedAt.get(by) ?? -Infinity) + DRAW_EVERY_MS - Date.now()) / 1000);
    if (wait > 0) return { refusal: `Your last drawing is still fresh. Draw again in ${wait} seconds.` };
    this.#sketchedAt.set(by, Date.now());
    const board = this.#board(id);
    const wish = { id: randomUUID(), by, drawing, replacesOwn, tries: 0 };
    const sketched = board.wishes.length === 0 ? await this.#layOut(id, wish) : null;
    if (sketched) return sketched;
    if (!this.#around.boardAt(id)) return { refusal: "The whiteboard was taken away." };
    const waiting = board.wishes.filter((each) => !replacesOwn || each.by !== by);
    if (waiting.length >= MOST_WISHES) return { refusal: `${MOST_WISHES} drawings already wait for somebody to arrive. Use replaceMine to put this one in place of yours.` };
    this.#keepWishes(id, [...waiting, wish]);
    return { isWaiting: true };
  }

  carry(from: string, to: string): void {
    const board = this.#board(from);
    if (board.saving) this.#save(from);
    if (board.picturing) clearTimeout(board.picturing);
    board.picturing = null;
    this.#boards.delete(from);
    this.#boards.set(to, board);
    this.#folder?.move(from, to);
    this.showAllowed();
  }

  forget(id: string): void {
    const board = this.#boards.get(id);
    if (board?.saving) clearTimeout(board.saving);
    if (board?.picturing) clearTimeout(board.picturing);
    this.#boards.delete(id);
    this.#folder?.drop(id);
  }

  leave(socketId: string): void {
    this.#watchers.delete(socketId);
    this.#close(socketId);
    for (const asked of this.#asked.values()) if (asked.socketId === socketId) asked.answer(null);
  }

  showAllowed(): void {
    for (const [socketId, { avatarId, wanted, shown }] of this.#watchers) {
      for (const board of wanted) {
        const isSeen = this.#isSeenBy(avatarId, board);
        if (isSeen === shown.has(board)) continue;
        if (isSeen) shown.add(board);
        else shown.delete(board);
        this.#around.send(socketId, { type: "board_pictured", board, picture: isSeen ? this.#board(board).picture : null });
        if (isSeen && !this.#board(board).isPictured) this.#board(board).picturing ??= setTimeout(() => void this.#pictureAgain(board), 0);
      }
    }
  }

  flush(): void {
    for (const [id, { saving, picturing }] of this.#boards) {
      if (picturing) clearTimeout(picturing);
      if (saving) this.#save(id);
    }
  }

  #draw(id: string, elements: readonly BoardElement[], by: string, from?: string): boolean {
    const board = this.#board(id);
    const changes = elements.filter((element) => isNewer(element, board.drawn.get(element.id)?.element)).map((element) => drawnBy(by, element));
    const added = changes.filter(({ element }) => !board.drawn.has(element.id)).length;
    const letters = changes.reduce((sum, change) => sum + change.letters - (board.drawn.get(change.element.id)?.letters ?? 0), 0);
    if (letters > 0 && (board.letters + letters > MOST_LETTERS || board.drawn.size + added > MOST_BOARD_ELEMENTS)) return false;
    if (changes.length === 0) return true;
    for (const change of changes) board.drawn.set(change.element.id, { ...change, by: board.drawn.get(change.element.id)?.by ?? by });
    board.letters += letters;
    board.isPictured = false;
    if (board.picturing) clearTimeout(board.picturing);
    board.picturing = setTimeout(() => void this.#pictureAgain(id), PICTURE_IS_LATE_MS);
    this.#keep(id);
    this.#tellOpen({ type: "board_changed", board: id, elements: changes.map(({ element }) => element) }, from);
    return true;
  }

  #addFile(id: string, file: BoardFile, from?: string): boolean {
    const { files } = this.#board(id);
    if (files.has(file.id)) return true;
    if ([...files.values()].reduce((sum, { dataURL }) => sum + dataURL.length, file.dataURL.length) > MOST_FILE_LETTERS) return false;
    files.set(file.id, file);
    this.#folder?.keepFile(id, file);
    this.#tellOpen({ type: "board_file_added", board: id, file }, from);
    return true;
  }

  #hang(id: string, picture: BoardPicture | null, from?: string): void {
    const board = this.#board(id);
    board.picture = picture;
    board.isPictured = true;
    if (board.picturing) clearTimeout(board.picturing);
    board.picturing = null;
    this.#keep(id);
    this.#tellWatchers({ type: "board_pictured", board: id, picture }, from);
  }

  async #layOut(id: string, { by, drawing, replacesOwn }: Wish): Promise<Exclude<Sketched, { isWaiting: true }> | null> {
    const board = this.#board(id);
    for (const socketId of this.#handsFor(id)) {
      const stays = this.drawnOn(id).filter((each) => !replacesOwn || each.by !== by);
      const result = await this.#ask(socketId, drawing, { elements: stays.map(({ element }) => element), files: [...board.files.values()] });
      if (this.#boards.get(id) !== board) return null;
      if (result === null) continue;
      if ("failure" in result) return { refusal: `Excalidraw could not draw this: ${result.failure}` };
      const removed = replacesOwn ? this.drawnOn(id).filter((each) => each.by === by) : [];
      const added = result.elements.filter((element) => !board.drawn.has(element.id));
      for (const file of result.files) this.#addFile(id, file);
      if (!this.#draw(id, [...removed.map(({ element }) => ({ ...element, isDeleted: true, version: element.version + 1 })), ...added], by)) return { refusal: "The whiteboard is full. Ask the people there to clear it." };
      this.#hang(id, result.picture);
      return { drawn: added.length };
    }
    return null;
  }

  async #grantWishes(id: string): Promise<void> {
    const board = this.#board(id);
    if (board.isGranting) return;
    board.isGranting = true;
    while (board.wishes.length > 0 && this.#handsFor(id).length > 0) {
      const [wish, ...later] = board.wishes as [Wish, ...Wish[]];
      const tries = wish.tries + 1;
      this.#keepWishes(id, tries < WISH_TRIES ? [{ ...wish, tries }, ...later] : later);
      if (!(await this.#layOut(id, wish))) break;
      this.#keepWishes(id, board.wishes.filter((each) => each.id !== wish.id));
    }
    board.isGranting = false;
  }

  #keepWishes(id: string, wishes: readonly Wish[]): void {
    this.#board(id).wishes = wishes;
    this.#folder?.keepWishes(id, wishes);
  }

  async #pictureAgain(id: string): Promise<void> {
    const board = this.#board(id);
    board.picturing = null;
    for (const socketId of this.#handsFor(id)) {
      const result = await this.#ask(socketId, { elements: [] }, { elements: this.drawnOn(id).map(({ element }) => element), files: [...board.files.values()] });
      if (board.isPictured || board.picturing || this.#boards.get(id) !== board) return;
      if (result && "picture" in result) return this.#hang(id, result.picture);
    }
  }

  #ask(socketId: string, drawing: Sketch, scene: { readonly elements: BoardElement[]; readonly files: BoardFile[] }): Promise<SketchResult | null> {
    const id = randomUUID();
    return new Promise((resolve) => {
      const answer = (result: SketchResult | null) => {
        clearTimeout(timer);
        this.#asked.delete(id);
        resolve(result);
      };
      const timer = setTimeout(answer, SKETCH_WITHIN_MS, null);
      this.#asked.set(id, { socketId, answer });
      this.#around.send(socketId, { type: "sketch_wanted", id, drawing, ...scene });
    });
  }

  #handsFor(id: string): string[] {
    const distance = (socketId: string) => (this.#openBy.get(socketId)?.board === id ? 0 : this.#watchers.get(socketId)?.shown.has(id) ? 1 : 2);
    return [...this.#around.present()]
      .filter(([, avatarId]) => this.#isSeenBy(avatarId, id))
      .map(([socketId]) => socketId)
      .toSorted((a, b) => distance(a) - distance(b))
      .slice(0, HANDS_ASKED);
  }

  #watch(ids: readonly string[], { socketId, avatarId }: Drawer): void {
    const before = this.#watchers.get(socketId)?.shown;
    this.#watchers.set(socketId, { avatarId, wanted: ids, shown: new Set(ids.filter((id) => before?.has(id))) });
    this.showAllowed();
    for (const [id, { wishes }] of this.#boards) if (wishes.length > 0) void this.#grantWishes(id);
  }

  #step(id: string | null, { socketId, avatarId }: Drawer): void {
    const { office, boardAt, canSee, broadcast } = this.#around;
    this.#close(socketId);
    const actor = office.getAvatar(avatarId);
    const item = id === null ? null : boardAt(id);
    if (!actor || (id !== null && (!item || !canSee(avatarId, item) || Math.hypot(actor.x - item.x, actor.y - item.y) > STEP_UP_WITHIN))) return;
    const avatar = office.stepToBoard(avatarId, id);
    if (avatar) broadcast({ type: "avatar_updated", avatar });
    if (id === null) return;
    this.#openBy.set(socketId, { avatarId, board: id });
    this.#show(socketId, id, false);
  }

  #close(socketId: string): void {
    const left = this.#openBy.get(socketId)?.board;
    this.#openBy.delete(socketId);
    if (left !== undefined && this.#boards.has(left) && ![...this.#openBy.values()].some(({ board }) => board === left)) this.#tidy(left);
  }

  #tidy(id: string): void {
    const board = this.#board(id);
    const used = new Set<unknown>();
    for (const [elementId, { element, letters }] of board.drawn) {
      if (!element.isDeleted) used.add(element.fileId);
      else if (board.drawn.delete(elementId)) board.letters -= letters;
    }
    for (const file of board.files.keys()) {
      if (used.has(file)) continue;
      board.files.delete(file);
      this.#folder?.dropFile(id, file);
    }
    this.#keep(id);
  }

  #show(socketId: string, id: string, isRefusal: boolean): void {
    const { drawn, files } = this.#board(id);
    this.#around.send(socketId, { type: "board_opened", board: id, elements: [...drawn.values()].map(({ element }) => element), files: [...files.values()], isRefusal });
  }

  #refuse(socketId: string, id: string, message: string): void {
    this.#around.send(socketId, { type: "error", message });
    this.#show(socketId, id, true);
  }

  #tellOpen(news: BoardNews & { readonly board: string }, except?: string): void {
    for (const [socketId, { avatarId, board }] of this.#openBy) if (socketId !== except && board === news.board && this.#isSeenBy(avatarId, board)) this.#around.send(socketId, news);
  }

  #tellWatchers(news: BoardNews & { readonly board: string }, except?: string): void {
    this.showAllowed();
    for (const [socketId, { shown }] of this.#watchers) if (socketId !== except && shown.has(news.board)) this.#around.send(socketId, news);
  }

  #isSeenBy(avatarId: string, id: string): boolean {
    const item = this.#around.boardAt(id);
    return item !== null && this.#around.canSee(avatarId, item);
  }

  #board(id: string): Board {
    const known = this.#boards.get(id);
    if (known) return known;
    const kept = this.#folder?.read(id) ?? { elements: [], picture: null, isPictured: true };
    const drawn = new Map(kept.elements.map(({ by, element }) => [element.id, drawnBy(by, element)]));
    const files = new Map((this.#folder?.readFiles(id) ?? []).map((file) => [file.id, file]));
    const board: Board = { drawn, files, picture: kept.picture, isPictured: kept.isPictured, picturing: null, letters: [...drawn.values()].reduce((sum, { letters }) => sum + letters, 0), saving: null, wishes: this.#folder?.readWishes(id) ?? [], isGranting: false };
    this.#boards.set(id, board);
    return board;
  }

  #keep(id: string): void {
    this.#board(id).saving ??= setTimeout(() => this.#save(id), SAVE_AFTER_MS);
  }

  #save(id: string): void {
    const board = this.#board(id);
    if (board.saving) clearTimeout(board.saving);
    board.saving = null;
    this.#folder?.keep(id, { elements: [...board.drawn.values()].map(({ by, element }) => ({ by, element })), picture: board.picture, isPictured: board.isPictured });
  }
}
