import { MOST_PAGE_BOARDS } from "@t3-office/protocol";
import * as THREE from "three";
import type { AgentStandHitData, AgentStandMeshHandle, AgentStandPlacement } from "../agentStand3d.ts";
import type { Offering } from "../offers/offer.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { paneAt } from "./layPages.ts";
import { type OpenedPage, type PageStore, pagesKey } from "./pageStore.ts";
import { paintPages } from "./paintPages.ts";

const SEEN_WITHIN = 14;
const LOOKS_EVERY = 0.4;
const REPAINTS_EVERY = { resting: 1.5, opened: 0.5 } as const;
const NEAR_ENOUGH = { across: 1.5, before: 2.6 } as const;
const HINT_HEIGHT = 2.55;
const FRAME = { width: 2.85, height: 1.88 } as const;

interface PageBoard {
  readonly handle: AgentStandMeshHandle;
  readonly placement: AgentStandPlacement;
  readonly hit: AgentStandHitData;
}

const centre = new THREE.Vector2();
const ray = new THREE.Raycaster();

export class PageBoards {
  readonly #store: PageStore;
  readonly #boards: ReadonlyMap<string, PageBoard>;
  readonly #painted = new Map<string, number>();
  #pointed: { readonly board: string; readonly pane: number } | null = null;
  #opened: OpenedPage | null = null;
  #sinceLook = LOOKS_EVERY;
  #sincePaint = 0;

  constructor(store: PageStore, boards: ReadonlyMap<string, PageBoard>) {
    this.#store = store;
    this.#boards = boards;
  }

  paint(canvas: HTMLCanvasElement, hit: AgentStandHitData, countBefore: number): void {
    const shown = this.#store.shown(hit);
    const { opened } = this.#store;
    paintPages(canvas, {
      shown,
      count: shown?.count ?? countBefore,
      pointed: this.#pointed?.board === hit.zoneId ? this.#pointed.pane : null,
      opened: (opened && pagesKey(opened) === pagesKey(hit) && shown?.pages?.find(({ id }) => id === opened.pageId)) || null,
      picturesOf: (pageId) => this.#store.picturesOf(hit, pageId),
    });
  }

  point(hit: AgentStandHitData | null, uv: THREE.Vector2 | null): void {
    const pages = hit && this.#store.shown(hit)?.pages;
    const pane = pages && uv ? paneAt(pages.length, uv.x, uv.y) : null;
    const next = hit && pane !== null ? { board: hit.zoneId, pane } : null;
    const before = this.#pointed;
    if (next?.board === before?.board && next?.pane === before?.pane) return;
    this.#pointed = next;
    for (const { handle, hit: { zoneId } } of this.#all()) if (zoneId === next?.board || zoneId === before?.board) handle.repaint();
  }

  open(hit: AgentStandHitData): boolean {
    const pages = this.#store.shown(hit)?.pages;
    const page = pages?.[this.#pointed?.board === hit.zoneId ? this.#pointed.pane : 0];
    if (!page) return false;
    this.#store.open({ ...hit, pageId: page.id });
    return true;
  }

  near(x: number, z: number): PageBoard | null {
    for (const board of this.#all()) {
      const { placement, hit } = board;
      const [dx, dz] = [x - placement.x, z - placement.z];
      const [sin, cos] = [Math.sin(placement.rotationY), Math.cos(placement.rotationY)];
      const before = dx * sin + dz * cos;
      if (before > 0 && before < NEAR_ENOUGH.before && Math.abs(dx * cos - dz * sin) < NEAR_ENOUGH.across && this.#store.shown(hit)?.pages?.length) return board;
    }
    return null;
  }

  viewOf({ x, z, rotationY, scale, lookAt }: AgentStandPlacement, camera: THREE.PerspectiveCamera, fov: number, position: THREE.Vector3, look: THREE.Vector3): void {
    const distance = (Math.max(FRAME.height, FRAME.width / camera.aspect) * scale) / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    position.set(x + Math.sin(rotationY) * distance, lookAt.y, z + Math.cos(rotationY) * distance);
    look.set(x, lookAt.y, z);
  }

  live({ x, z }: { readonly x: number; readonly z: number }, eye: THREE.Camera | null, dt: number): void {
    this.#sinceLook += dt;
    this.#sincePaint += dt;
    if (this.#sinceLook > LOOKS_EVERY) {
      this.#sinceLook = 0;
      const distance = ({ placement }: PageBoard) => Math.hypot(placement.x - x, placement.z - z);
      const seen = [...this.#all()].filter((board) => distance(board) < SEEN_WITHIN).toSorted((a, b) => distance(a) - distance(b)).slice(0, MOST_PAGE_BOARDS);
      this.#store.watch(seen.map(({ hit }) => hit).toSorted((a, b) => pagesKey(a).localeCompare(pagesKey(b))));
      if (eye) this.#pointAhead(eye, this.near(x, z));
    }
    const { opened } = this.#store;
    if (opened === this.#opened && this.#sincePaint < (opened ? REPAINTS_EVERY.opened : REPAINTS_EVERY.resting)) return;
    this.#opened = opened;
    this.#sincePaint = 0;
    for (const { handle, hit } of this.#all()) {
      const version = this.#store.version(hit);
      if ((this.#painted.get(hit.zoneId) ?? 0) === version) continue;
      this.#painted.set(hit.zoneId, version);
      handle.repaint();
    }
  }

  *#all(): Iterable<PageBoard> {
    for (const board of this.#boards.values()) if (board.hit.kind === "browser") yield board;
  }

  #pointAhead(eye: THREE.Camera, board: PageBoard | null): void {
    ray.setFromCamera(centre, eye);
    const [seen] = board ? ray.intersectObject(board.handle.screenMesh, false) : [];
    this.point(board?.hit ?? null, seen?.uv ?? null);
  }
}

export function hintToOpen({ placement: { x, z, scale } }: PageBoard): ThingHint {
  return { at: [x, HINT_HEIGHT * scale, z], keys: [["E", "Look at the page"]] };
}

export const offerPage: Offering = ({ self, at, pageBoards, props }) => {
  const board = !self.sittingOnId && !props.focusedStand ? pageBoards.near(...at) : null;
  const press = ({ hit }: PageBoard) => () => {
    if (pageBoards.open(hit)) props.onSelectStand?.(hit);
  };
  return board && { label: hintToOpen(board), press: press(board) };
};
