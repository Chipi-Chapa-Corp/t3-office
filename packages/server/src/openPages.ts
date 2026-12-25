import fs from "node:fs";
import { type ClientMessage, MOST_PAGES, type OpenPage, PAGE_WIDTHS, type PageThread, type PagesNews, type PagesRequest } from "@t3-office/protocol";
import type { PageWatch } from "@t3-office/t3-bridge";
import { z } from "zod";

export const LIST_EVERY_MS = 4_000;
export const PICTURE_EVERY_MS = { small: 3_000, large: 1_000 } as const;

type Size = keyof typeof PAGE_WIDTHS;

export interface PagesSource {
  readonly ownsHost: (socketId: string, hostId: string) => boolean;
  readonly mayRead: (socketId: string, hostId: string, threadId: string) => boolean;
  readonly list: (hostId: string, threadId: string) => Promise<readonly OpenPage[]>;
  readonly watch: (hostId: string, threadId: string, pageId: string, width: number, onPicture: (jpeg: Uint8Array) => void, onGone: () => void) => Promise<PageWatch>;
  readonly send: (socketId: string, news: PagesNews) => void;
}

interface Stream {
  readonly pageId: string;
  readonly size: Size;
  watch: PageWatch | null;
  picture: string | null;
  timer: ReturnType<typeof setTimeout> | null;
  isStopped: boolean;
}

interface Board extends PageThread {
  readonly told: Map<string, string>;
  readonly streams: Map<string, Stream>;
  pages: readonly OpenPage[] | null;
  timer: ReturnType<typeof setTimeout> | null;
}

const keyOf = ({ hostId, threadId }: PageThread): string => JSON.stringify([hostId, threadId]);
const streamKey = (pageId: string, size: Size): string => `${size}:${pageId}`;

export class OpenPages {
  readonly #file: string | null;
  readonly #source: PagesSource;
  readonly #shared: Set<string>;
  readonly #boards = new Map<string, Board>();
  readonly #large = new Map<string, { readonly board: string; readonly pageId: string }>();

  constructor(file: string | null, source: PagesSource) {
    this.#file = file;
    this.#source = source;
    this.#shared = new Set(file && fs.existsSync(file) ? z.array(z.string()).parse(JSON.parse(fs.readFileSync(file, "utf8"))) : []);
  }

  isAbout(message: ClientMessage): message is PagesRequest {
    return message.type === "watch_pages" || message.type === "share_pages";
  }

  handle(request: PagesRequest, socketId: string): void {
    if (request.type === "share_pages") {
      if (!this.#source.ownsHost(socketId, request.hostId)) return;
      if (request.isShared) this.#shared.add(keyOf(request));
      else this.#shared.delete(keyOf(request));
      if (this.#file) {
        fs.writeFileSync(`${this.#file}.next`, JSON.stringify([...this.#shared]), { mode: 0o600 });
        fs.renameSync(`${this.#file}.next`, this.#file);
      }
      this.recheck();
      return;
    }
    const wanted = new Set(request.boards.map(keyOf));
    if (request.large) this.#large.set(socketId, { board: keyOf(request.large), pageId: request.large.pageId });
    else this.#large.delete(socketId);
    for (const [key, board] of this.#boards) if (!wanted.has(key)) this.#stepAway(key, board, socketId);
    for (const { hostId, threadId } of request.boards) this.#stepUp({ hostId, threadId }, socketId);
  }

  leave(socketId: string): void {
    this.#large.delete(socketId);
    for (const [key, board] of this.#boards) this.#stepAway(key, board, socketId);
  }

  recheck(): void {
    for (const board of this.#boards.values()) this.#show(board);
  }

  close(): void {
    for (const [key, board] of this.#boards) this.#takeDown(key, board);
  }

  #stepUp(thread: PageThread, socketId: string): void {
    const key = keyOf(thread);
    const known = this.#boards.get(key);
    const board: Board = known ?? { ...thread, told: new Map(), streams: new Map(), pages: null, timer: null };
    this.#boards.set(key, board);
    const isNew = !board.told.has(socketId);
    if (isNew) board.told.set(socketId, "");
    if (!known) void this.#refresh(key, board);
    else this.#show(board);
    if (!isNew || !this.#maySee(board, socketId)) return;
    for (const stream of board.streams.values()) if (stream.size === "small") this.#deliver(board, stream, [socketId]);
  }

  #stepAway(key: string, board: Board, socketId: string): void {
    if (!board.told.delete(socketId)) return;
    if (board.told.size === 0) this.#takeDown(key, board);
    else this.#tune(board);
  }

  #takeDown(key: string, board: Board): void {
    this.#boards.delete(key);
    if (board.timer) clearTimeout(board.timer);
    for (const stream of board.streams.values()) this.#stop(board, stream);
  }

  async #refresh(key: string, board: Board): Promise<void> {
    const pages = await this.#source.list(board.hostId, board.threadId).catch(() => board.pages);
    if (this.#boards.get(key) !== board) return;
    board.pages = pages;
    this.#show(board);
    board.timer = setTimeout(() => void this.#refresh(key, board), LIST_EVERY_MS);
  }

  #maySee({ hostId, threadId }: Board, socketId: string): boolean {
    return this.#source.ownsHost(socketId, hostId) || (this.#shared.has(keyOf({ hostId, threadId })) && this.#source.mayRead(socketId, hostId, threadId));
  }

  #show(board: Board): void {
    if (!board.pages) return;
    const { hostId, threadId, pages, told } = board;
    for (const [socketId, before] of told) {
      const news: PagesNews = {
        type: "pages_shown",
        hostId,
        threadId,
        count: pages.length,
        pages: this.#maySee(board, socketId) ? pages.slice(0, MOST_PAGES) : null,
        isShared: this.#shared.has(keyOf(board)),
        isOwn: this.#source.ownsHost(socketId, hostId),
      };
      const text = JSON.stringify(news);
      if (text === before) continue;
      told.set(socketId, text);
      this.#source.send(socketId, news);
    }
    this.#tune(board);
  }

  #tune(board: Board): void {
    const seers = [...board.told.keys()].filter((socketId) => this.#maySee(board, socketId));
    const live = new Set((board.pages ?? []).filter(({ hasStream }) => hasStream).map(({ id }) => id));
    const wanted = new Map<string, { readonly pageId: string; readonly size: Size }>();
    if (seers.length > 0) for (const pageId of [...live].slice(0, MOST_PAGES)) wanted.set(streamKey(pageId, "small"), { pageId, size: "small" });
    for (const socketId of seers) {
      const large = this.#large.get(socketId);
      if (large?.board === keyOf(board) && live.has(large.pageId)) wanted.set(streamKey(large.pageId, "large"), { pageId: large.pageId, size: "large" });
    }
    for (const [key, stream] of board.streams) if (!wanted.has(key)) this.#stop(board, stream);
    for (const [key, { pageId, size }] of wanted) if (!board.streams.has(key)) this.#start(board, pageId, size);
  }

  #start(board: Board, pageId: string, size: Size): void {
    const stream: Stream = { pageId, size, watch: null, picture: null, timer: null, isStopped: false };
    board.streams.set(streamKey(pageId, size), stream);
    const onPicture = (jpeg: Uint8Array) => {
      if (stream.isStopped) return;
      stream.picture = Buffer.from(jpeg).toString("base64");
      this.#deliver(board, stream, [...board.told.keys()].filter((socketId) => this.#maySee(board, socketId)));
      stream.timer ??= setTimeout(() => {
        stream.timer = null;
        stream.watch?.next();
      }, PICTURE_EVERY_MS[size]);
    };
    const onGone = () => this.#stop(board, stream);
    this.#source.watch(board.hostId, board.threadId, pageId, PAGE_WIDTHS[size], onPicture, onGone).then((watch) => {
      if (stream.isStopped) watch.stop();
      else stream.watch = watch;
    }, onGone);
  }

  #stop(board: Board, stream: Stream): void {
    if (stream.isStopped) return;
    stream.isStopped = true;
    if (stream.timer) clearTimeout(stream.timer);
    stream.watch?.stop();
    board.streams.delete(streamKey(stream.pageId, stream.size));
  }

  #deliver(board: Board, { pageId, size, picture }: Stream, to: readonly string[]): void {
    if (!picture) return;
    const { hostId, threadId } = board;
    for (const socketId of to) {
      const large = this.#large.get(socketId);
      if (size === "large" && (large?.pageId !== pageId || large.board !== keyOf(board))) continue;
      this.#source.send(socketId, { type: "page_pictured", hostId, threadId, pageId, size, jpeg: picture });
    }
  }
}
