import "./excalidrawAssets.ts";
import { CaptureUpdateAction, isInvisiblySmallElement, reconcileElements } from "@excalidraw/excalidraw";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type { BinaryFiles, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { takePicture } from "./boardPicture.ts";
import type { BoardStore, Scene, SceneNews } from "./boardStore.ts";
import { readElements, readFiles, tellElements, tellFile } from "./scene.ts";

const TELL_EVERY_MS = 60;
const PAUSE_MS = 200;
const LATEST_PICTURE_MS = 400;
const SHARE_FOR_PICTURES = 8;

const editionOf = ({ version, versionNonce }: Pick<OrderedExcalidrawElement, "version" | "versionNonce">): string => `${version}:${versionNonce}`;

export class BoardLink {
  readonly #store: BoardStore;
  readonly #board: string;
  readonly #api: ExcalidrawImperativeAPI;
  readonly #told = new Map<string, string>();
  readonly #toldFiles = new Set<string>();
  readonly #unfollow: () => void;
  #elements: readonly OrderedExcalidrawElement[] = [];
  #files: BinaryFiles = {};
  #telling: ReturnType<typeof setTimeout> | null = null;
  #picturing: ReturnType<typeof setTimeout> | null = null;
  #picturesTake = 0;
  #unpicturedSince = Infinity;

  constructor(store: BoardStore, board: string, api: ExcalidrawImperativeAPI) {
    this.#store = store;
    this.#board = board;
    this.#api = api;
    this.#unfollow = store.subscribeScene((news) => this.#hear(news));
    this.#hear({ ...store.sceneOn(board), kind: "opened" });
  }

  change(elements: readonly OrderedExcalidrawElement[], files: BinaryFiles): void {
    this.#elements = elements;
    this.#files = files;
    this.#telling ??= setTimeout(() => this.#tell(), TELL_EVERY_MS);
  }

  stop(): void {
    this.#unfollow();
    this.#tell();
    if (this.#picturing) void this.#takePicture();
  }

  #hear(news: SceneNews): void {
    if (news.kind !== "changed") this.#told.clear();
    this.#note(news);
    this.#api.addFiles(readFiles(news.files));
    if (news.kind === "refused") return this.#api.updateScene({ elements: readElements(news.elements), captureUpdate: CaptureUpdateAction.NEVER });
    if (news.elements.length === 0) return;
    const elements = reconcileElements(this.#api.getSceneElementsIncludingDeleted(), readElements(news.elements) as RemoteExcalidrawElement[], this.#api.getAppState());
    this.#api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
  }

  #note({ elements, files }: Scene): void {
    for (const element of elements) this.#told.set(element.id, editionOf(element));
    for (const { id } of files) this.#toldFiles.add(id);
  }

  #tell(): void {
    if (this.#telling) clearTimeout(this.#telling);
    this.#telling = null;
    const changed = this.#elements.filter((element) => this.#told.get(element.id) !== editionOf(element) && (this.#told.has(element.id) || !(element.isDeleted || isInvisiblySmallElement(element))));
    if (changed.length === 0) return;
    for (const element of changed) {
      const file = element.type === "image" && element.fileId ? this.#files[element.fileId] : undefined;
      if (!file || this.#toldFiles.has(file.id)) continue;
      this.#toldFiles.add(file.id);
      this.#store.addFile(this.#board, tellFile(file));
    }
    this.#store.change(this.#board, tellElements(changed));
    for (const element of changed) this.#told.set(element.id, editionOf(element));
    const now = performance.now();
    this.#unpicturedSince = Math.min(this.#unpicturedSince, now);
    const latest = this.#unpicturedSince + Math.max(LATEST_PICTURE_MS, this.#picturesTake * SHARE_FOR_PICTURES);
    if (this.#picturing) clearTimeout(this.#picturing);
    this.#picturing = setTimeout(() => void this.#takePicture(), Math.max(0, Math.min(PAUSE_MS, latest - now)));
  }

  async #takePicture(): Promise<void> {
    if (this.#picturing) clearTimeout(this.#picturing);
    this.#picturing = null;
    this.#unpicturedSince = Infinity;
    const began = performance.now();
    const picture = await takePicture(this.#elements, this.#files);
    this.#picturesTake = performance.now() - began;
    this.#store.hang(this.#board, picture);
  }
}
