import { type OpenPage, PAGE_WIDTHS, type PageThread, type PagesNews, type PagesRequest } from "@t3-office/protocol";

type Size = keyof typeof PAGE_WIDTHS;

export interface OpenedPage extends PageThread {
  readonly pageId: string;
}

export interface PagesShown {
  readonly count: number;
  readonly pages: readonly OpenPage[] | null;
  readonly isShared: boolean;
  readonly isOwn: boolean;
}

export interface PagePictures {
  readonly small: ImageBitmap | null;
  readonly large: ImageBitmap | null;
}

interface Known {
  shown: PagesShown;
  version: number;
  readonly pictures: Map<string, PagePictures>;
}

const NOTHING: PagePictures = { small: null, large: null };
export const pagesKey = ({ hostId, threadId }: PageThread): string => `${hostId}:${threadId}`;
const threadOf = ({ hostId, threadId }: PageThread): PageThread => ({ hostId, threadId });
const decode = (jpeg: string): Promise<ImageBitmap> => createImageBitmap(new Blob([Uint8Array.from(atob(jpeg), (letter) => letter.charCodeAt(0))], { type: "image/jpeg" }));

export class PageStore {
  readonly #send: (request: PagesRequest) => void;
  readonly #known = new Map<string, Known>();
  readonly #listeners = new Set<() => void>();
  #boards: readonly PageThread[] = [];
  #told = "";
  #versions = 0;
  #opened: OpenedPage | null = null;

  constructor(send: (request: PagesRequest) => void) {
    this.#send = send;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  get opened(): OpenedPage | null {
    return this.#opened;
  }

  shown(thread: PageThread): PagesShown | null {
    return this.#known.get(pagesKey(thread))?.shown ?? null;
  }

  version(thread: PageThread): number {
    return this.#known.get(pagesKey(thread))?.version ?? 0;
  }

  picturesOf(thread: PageThread, pageId: string): PagePictures {
    return this.#known.get(pagesKey(thread))?.pictures.get(pageId) ?? NOTHING;
  }

  join(): void {
    this.#told = "";
    this.watch(this.#boards);
  }

  watch(boards: readonly PageThread[]): void {
    this.#boards = boards;
    const request: PagesRequest = { type: "watch_pages", boards: boards.map(threadOf), large: this.#opened };
    const text = JSON.stringify(request);
    if (text === this.#told) return;
    this.#told = text;
    const wanted = new Set(boards.map(pagesKey));
    for (const [key, { pictures }] of this.#known) {
      if (wanted.has(key)) continue;
      for (const each of pictures.values()) this.#drop(each);
      this.#known.delete(key);
    }
    this.#send(request);
    this.#notify();
  }

  open(opened: OpenedPage | null): void {
    const changed = [this.#opened, opened].flatMap((page) => (page ? [this.#known.get(pagesKey(page))] : []));
    this.#opened = opened && { ...threadOf(opened), pageId: opened.pageId };
    for (const known of changed) if (known) this.#touch(known);
    this.watch(this.#boards);
    this.#notify();
  }

  share(thread: PageThread, isShared: boolean): void {
    this.#send({ type: "share_pages", ...threadOf(thread), isShared });
  }

  hear(news: PagesNews): void {
    if (news.type === "page_pictured") {
      void decode(news.jpeg).then((picture) => this.#hang(news, news.pageId, news.size, picture));
      return;
    }
    const { count, pages, isShared, isOwn } = news;
    const known = this.#known.get(pagesKey(news)) ?? { shown: { count, pages, isShared, isOwn }, version: 0, pictures: new Map<string, PagePictures>() };
    this.#known.set(pagesKey(news), known);
    known.shown = { count, pages, isShared, isOwn };
    for (const [id, pictures] of known.pictures) {
      if (pages?.some((page) => page.id === id)) continue;
      this.#drop(pictures);
      known.pictures.delete(id);
    }
    this.#touch(known);
    this.#notify();
  }

  #touch(known: Known): void {
    this.#versions += 1;
    known.version = this.#versions;
  }

  #hang(thread: PageThread, pageId: string, size: Size, picture: ImageBitmap): void {
    const known = this.#known.get(pagesKey(thread));
    if (!known?.shown.pages?.some(({ id }) => id === pageId)) {
      picture.close();
      return;
    }
    const before = known.pictures.get(pageId) ?? NOTHING;
    before[size]?.close();
    known.pictures.set(pageId, { ...before, [size]: picture });
    this.#touch(known);
  }

  #drop({ small, large }: PagePictures): void {
    small?.close();
    large?.close();
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }
}
