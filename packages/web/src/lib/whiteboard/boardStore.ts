import { type BoardElement, type BoardFile, type BoardNews, type BoardPicture, type BoardPointed, type BoardRequest, type SketchWanted, isNewer } from "@t3-office/protocol";

const POINT_EVERY_MS = 50;

export interface Pen {
  readonly x: number;
  readonly y: number;
  readonly isDown: boolean;
}

export interface HungPicture extends BoardPicture {
  readonly bitmap: ImageBitmap;
}

export interface Scene {
  readonly elements: readonly BoardElement[];
  readonly files: readonly BoardFile[];
}

export interface SceneNews extends Scene {
  readonly kind: "opened" | "refused" | "changed";
}

export type Hand = Omit<BoardPointed, "type" | "board" | "by">;

interface Known {
  picture: HungPicture | null;
  arrivals: number;
  readonly hands: Map<string, Hand>;
}

interface OpenScene {
  readonly board: string;
  readonly elements: Map<string, BoardElement>;
  readonly files: Map<string, BoardFile>;
}

export async function openImage(dataURL: string): Promise<ImageBitmap> {
  const [head, data] = dataURL.split(",") as [string, string];
  return createImageBitmap(new Blob([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], { type: head.slice("data:".length, head.indexOf(";")) }));
}

export class BoardStore {
  readonly #known = new Map<string, Known>();
  readonly #send: (request: BoardRequest) => void;
  readonly #sketch: (wanted: SketchWanted) => void;
  readonly #listeners = new Set<() => void>();
  readonly #sceneListeners = new Set<(news: SceneNews) => void>();
  readonly #handListeners = new Set<() => void>();
  #watched: string | null = null;
  #wantedLater: SketchWanted[] | null = [];
  #scene: OpenScene | null = null;
  #pointedAt = -Infinity;
  selfId = "";
  isCoveringWorld = false;

  constructor(send: (request: BoardRequest) => void, sketch: (wanted: SketchWanted) => void) {
    this.#send = send;
    this.#sketch = sketch;
  }

  readonly subscribe = (listener: () => void): (() => void) => this.#follow(this.#listeners, listener);
  readonly subscribeHands = (listener: () => void): (() => void) => this.#follow(this.#handListeners, listener);
  readonly subscribeScene = (listener: (news: SceneNews) => void): (() => void) => this.#follow(this.#sceneListeners, listener);

  join(selfId: string): void {
    this.selfId = selfId;
    this.#watched = null;
  }

  watch(boards: readonly string[]): void {
    const wanted = boards.join();
    if (wanted === this.#watched || !this.selfId) return;
    this.#watched = wanted;
    for (const [id, { picture }] of this.#known) {
      if (boards.includes(id)) continue;
      picture?.bitmap.close();
      this.#known.delete(id);
    }
    this.#send({ type: "watch_boards", boards: [...boards] });
    this.#notify();
  }

  startSketching(): void {
    for (const wanted of this.#wantedLater ?? []) this.#sketch(wanted);
    this.#wantedLater = null;
  }

  hear(news: BoardNews): void {
    if (news.type === "sketch_wanted") return this.#wantedLater ? void this.#wantedLater.push(news) : this.#sketch(news);
    if (news.type === "board_pictured") return void this.#hang(news.board, news.picture);
    if (news.type === "board_pointed") {
      this.#open(news.board).hands.set(news.by, news);
      for (const listener of this.#handListeners) listener();
      return;
    }
    if (news.type === "board_opened") {
      this.#scene = { board: news.board, elements: new Map(news.elements.map((element) => [element.id, element])), files: new Map(news.files.map((file) => [file.id, file])) };
      this.#tellScene({ ...news, kind: news.isRefusal ? "refused" : "opened" });
      return this.#notify();
    }
    if (this.#scene?.board !== news.board) return;
    if (news.type === "board_file_added") {
      this.#scene.files.set(news.file.id, news.file);
      return this.#tellScene({ kind: "changed", elements: [], files: [news.file] });
    }
    for (const element of news.elements) if (isNewer(element, this.#scene.elements.get(element.id))) this.#scene.elements.set(element.id, element);
    this.#tellScene({ kind: "changed", elements: news.elements, files: [] });
  }

  isOpened = (board: string): boolean => this.#scene?.board === board;

  sceneOn(board: string): Scene {
    const scene = this.#scene?.board === board ? this.#scene : null;
    return { elements: [...(scene?.elements.values() ?? [])], files: [...(scene?.files.values() ?? [])] };
  }

  pictureOn(board: string): HungPicture | null {
    return this.#known.get(board)?.picture ?? null;
  }

  isBlank = (board: string): boolean => this.pictureOn(board) === null;

  handOf(board: string, avatarId: string): Hand | null {
    return this.#known.get(board)?.hands.get(avatarId) ?? null;
  }

  step(board: string): void {
    this.#send({ type: "step_to_board", board });
  }

  leave(): void {
    this.#scene = null;
    this.#send({ type: "step_to_board", board: null });
  }

  change(board: string, elements: BoardElement[]): void {
    if (this.#scene?.board === board) for (const element of elements) this.#scene.elements.set(element.id, element);
    this.#send({ type: "change_board", board, elements });
  }

  addFile(board: string, file: BoardFile): void {
    this.#send({ type: "add_board_file", board, file });
  }

  point(board: string, hand: Hand): void {
    const before = this.handOf(board, this.selfId);
    this.#open(board).hands.set(this.selfId, hand);
    if (before?.isDown === hand.isDown && performance.now() - this.#pointedAt < POINT_EVERY_MS) return;
    this.#pointedAt = performance.now();
    this.#send({ type: "point_on_board", board, ...hand });
  }

  hang(board: string, picture: BoardPicture | null): void {
    void this.#hang(board, picture);
    this.#send({ type: "picture_board", board, picture });
  }

  async #hang(board: string, picture: BoardPicture | null): Promise<void> {
    const known = this.#open(board);
    const arrival = (known.arrivals += 1);
    const bitmap = picture && (await openImage(picture.image));
    if (known.arrivals !== arrival || this.#known.get(board) !== known) return bitmap?.close();
    known.picture?.bitmap.close();
    known.picture = picture && { ...picture, bitmap: bitmap! };
    this.#notify();
  }

  #open(id: string): Known {
    const known = this.#known.get(id) ?? { picture: null, arrivals: 0, hands: new Map() };
    this.#known.set(id, known);
    return known;
  }

  #follow<T>(listeners: Set<T>, listener: T): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  #tellScene(news: SceneNews): void {
    for (const listener of this.#sceneListeners) listener(news);
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }
}
