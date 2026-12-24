import { BOARD, type PlacedFurniture, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { Offering } from "../offers/offer.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { type ArmPose, poseArm } from "../people/armPose.ts";
import { smooth } from "../people/form.ts";
import { settleHips } from "../people/hips.ts";
import type { BoardStore } from "./boardStore.ts";
import { InkSheet } from "./inkSheet.ts";
import { Marker } from "./markers.ts";

const METRES = 0.001;
const FACE = { y: 1.274, z: 0.0495 } as const;
const SEEN_WITHIN = 30;
const LOOKS_EVERY = 0.4;
const SHARPNESS = { near: 1.5, far: 0.5 } as const;
const STANDS_BEFORE = 0.52;
const RIGHT_OF_THE_BODY = 0.27;
const STEPS_AFTER = 0.2;
const KEEPS_FROM_THE_SIDE = 0.25;
const PEN_LEANS = new THREE.Vector3(0.3, 0.75, 0.75).normalize();
const RESTING_PEN = new THREE.Vector3(0, 0.3, -1).normalize();
const IN_THE_FIST = new THREE.Vector3(0.028, -0.082, 0);
const FIST_ABOVE_THE_NIB = 0.05;
const GRASPS = 5;
const CLOSED = 1.25;
const GRASP: Omit<ArmPose, "at"> = { on: "spine", elbowOut: 0.35, palm: [1, -0.35, 0], fold: 0, thumb: 0 };
const LIFTED = 0.035;
const RESTS_AFTER = 2.2;
const REACHES_DOWN = 0.3;
const DEEPEST_SQUAT = 0.42;
const LEANS_IN = 0.5;
const EASE = 9;
const NEAR_ENOUGH = { across: 1.15, before: 1.7 } as const;
const HINT_HEIGHT = 2.02;
const FRAME = { height: 1.56, width: 1.75, below: 0.07 } as const;
const NIGHT_DIMS = 0.38;

interface Mounted {
  readonly item: PlacedFurniture;
  readonly ground: number;
  readonly frame: THREE.Matrix4;
  readonly intoFrame: THREE.Matrix4;
  readonly outwards: THREE.Vector3;
  page: Page | null;
}

interface Page {
  readonly ink: InkSheet;
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

interface Drawer {
  readonly marker: Marker;
  readonly tip: THREE.Vector3;
  reach: number;
  drop: number;
  restedFor: number;
}

export interface BoardView {
  readonly position: THREE.Vector3;
  readonly look: THREE.Vector3;
}

const [local, hand, towards, shoulder] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [hold, wrist, fist] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const ray = new THREE.Raycaster();
const plane = new THREE.Plane();
const pointer = new THREE.Vector2();

export class Whiteboards {
  readonly root = new THREE.Group();
  readonly #store: BoardStore;
  readonly #mounted = new Map<string, Mounted>();
  readonly #drawers = new Map<string, Drawer>();
  #sinceLook = LOOKS_EVERY;
  #stand = { board: "", across: 0 };

  constructor(store: BoardStore, camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
    this.#store = store;
    store.aim = (id, clientX, clientY) => {
      const board = this.#mounted.get(id);
      if (!board) return null;
      const { left, top, width, height } = canvas.getBoundingClientRect();
      ray.setFromCamera(pointer.set(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2), camera);
      const { frame, intoFrame, outwards } = board;
      if (!ray.ray.intersectPlane(plane.setFromNormalAndCoplanarPoint(outwards, local.set(0, FACE.y, FACE.z).applyMatrix4(frame)), hand)) return null;
      const { x, y } = hand.applyMatrix4(intoFrame);
      return { x: Math.round(x / METRES + BOARD.width / 2), y: Math.round(BOARD.height / 2 - (y - FACE.y) / METRES) };
    };
  }

  hang(furniture: readonly PlacedFurniture[], groundAt: (item: PlacedFurniture) => number): void {
    const boards = new Map(furniture.filter(({ kind }) => kind === "whiteboard").map((item) => [item.id, item]));
    for (const [id, { item, ground }] of this.#mounted) if (boards.get(id) !== item || groundAt(item) !== ground) this.#takeDown(id);
    for (const item of boards.values()) {
      if (this.#mounted.has(item.id)) continue;
      const ground = groundAt(item);
      const frame = new THREE.Matrix4().makeRotationY(item.rotation).setPosition(item.x * WORLD_SCALE, ground, item.y * WORLD_SCALE);
      this.#mounted.set(item.id, { item, ground, frame, intoFrame: frame.clone().invert(), outwards: new THREE.Vector3(Math.sin(item.rotation), 0, Math.cos(item.rotation)), page: null });
    }
    this.#sinceLook = LOOKS_EVERY;
  }

  has(id: string): boolean {
    return this.#mounted.has(id);
  }

  facing(id: string): number | null {
    const board = this.#mounted.get(id);
    return board ? board.item.rotation + Math.PI : null;
  }

  near(x: number, z: number): PlacedFurniture | null {
    for (const { item, intoFrame } of this.#mounted.values()) {
      const { x: across, z: before } = local.set(x, 0, z).applyMatrix4(intoFrame);
      if (Math.abs(across) < NEAR_ENOUGH.across && before > 0 && before < NEAR_ENOUGH.before) return item;
    }
    return null;
  }

  placeFor(id: string, author: string): { readonly x: number; readonly y: number } {
    const { frame } = this.#mounted.get(id)!;
    const pen = this.#store.board(id)?.penOf(author) ?? this.#store.ownPen;
    const widest = (BOARD.width / 2) * METRES - KEEPS_FROM_THE_SIDE;
    const across = pen ? THREE.MathUtils.clamp((pen.x - BOARD.width / 2) * METRES - RIGHT_OF_THE_BODY, -widest - RIGHT_OF_THE_BODY, widest) : 0;
    if (this.#stand.board !== id || Math.abs(across - this.#stand.across) > STEPS_AFTER) this.#stand = { board: id, across };
    local.set(this.#stand.across, 0, STANDS_BEFORE).applyMatrix4(frame);
    return { x: local.x / WORLD_SCALE, y: local.z / WORLD_SCALE };
  }

  viewOf(id: string, camera: THREE.PerspectiveCamera, fov: number): BoardView {
    const { frame } = this.#mounted.get(id)!;
    const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const distance = Math.max(FRAME.height, FRAME.width / camera.aspect) / 2 / half;
    const height = FACE.y - FRAME.below;
    return { position: new THREE.Vector3(0, height, FACE.z + distance).applyMatrix4(frame), look: new THREE.Vector3(0, height, FACE.z).applyMatrix4(frame) };
  }

  live({ x, z }: { readonly x: number; readonly z: number }, open: string | null, night: number, dt: number): void {
    this.#sinceLook += dt;
    if (this.#sinceLook > LOOKS_EVERY) {
      this.#sinceLook = 0;
      const seen = [...this.#mounted.values()].filter(({ item }) => Math.hypot(item.x * WORLD_SCALE - x, item.y * WORLD_SCALE - z) < SEEN_WITHIN).map(({ item }) => item.id);
      this.#store.watch(seen.toSorted());
    }
    for (const [id, mounted] of this.#mounted) {
      const board = this.#store.board(id);
      board?.advance(dt);
      if (!board || (board.entries.length === 0 && !mounted.page)) {
        this.#clean(mounted);
        continue;
      }
      const scale = id === open ? SHARPNESS.near : SHARPNESS.far;
      if (mounted.page?.ink.scale !== scale) {
        this.#clean(mounted);
        mounted.page = this.#openPage(mounted, scale);
      }
      const { ink, mesh } = mounted.page!;
      if (ink.follow(board)) mesh.material.map!.needsUpdate = true;
      mesh.material.color.setScalar(1 - night * NIGHT_DIMS);
    }
  }

  pose(author: string, id: string | null, body: BearerBody, isOwnView: boolean, dt: number): void {
    const mounted = id === null ? undefined : this.#mounted.get(id);
    const known = this.#drawers.get(author);
    if (!mounted || !id) {
      if (known) this.#letGo(author, known);
      return;
    }
    const drawer = known ?? this.#pickUp(author);
    const pen = isOwnView ? this.#store.ownPen : (this.#store.board(id)?.penOf(author) ?? null);
    drawer.restedFor = pen?.isDown ? 0 : drawer.restedFor + dt;
    drawer.marker.root.visible = !isOwnView || pen !== null;
    drawer.marker.take(pen?.ink ?? "black");
    towards.copy(PEN_LEANS).transformDirection(mounted.frame);
    if (pen) local.set((pen.x - BOARD.width / 2) * METRES, FACE.y + (BOARD.height / 2 - pen.y) * METRES, FACE.z + (pen.isDown ? 0 : LIFTED)).applyMatrix4(mounted.frame);
    if (isOwnView) {
      if (pen) drawer.marker.place(local, towards);
      return;
    }
    const isWriting = pen !== null && drawer.restedFor < RESTS_AFTER;
    if (pen) drawer.tip.lerp(local, drawer.reach === 0 || pen.isDown ? 1 : 1 - Math.exp(-EASE * dt));
    drawer.reach = THREE.MathUtils.clamp(drawer.reach + (isWriting ? dt : -dt) * 3.5, 0, 1);
    const [right] = body.arms;
    right.shoulder.getWorldPosition(shoulder);
    const wanted = isWriting ? THREE.MathUtils.clamp(shoulder.y - REACHES_DOWN - drawer.tip.y, 0, DEEPEST_SQUAT) : 0;
    drawer.drop += (wanted - drawer.drop) * (1 - Math.exp(-EASE * dt));
    if (drawer.drop > 0.004) settleHips(body, { drop: drawer.drop / body.scale, twist: 0, lean: (LEANS_IN * drawer.drop) / DEEPEST_SQUAT, tucked: 0, lifts: [0, 0] });
    const share = smooth(0, 1, drawer.reach);
    if (share > 0) {
      hold.copy(drawer.tip).addScaledVector(towards, FIST_ABOVE_THE_NIB);
      wrist.copy(hold);
      for (let pass = 0; pass < GRASPS; pass += 1) {
        body.gait.spine.updateWorldMatrix(true, false);
        poseArm(body, -1, { ...GRASP, at: body.gait.spine.worldToLocal(fist.copy(wrist)).toArray() }, share, null);
        right.hand.updateWorldMatrix(true, false);
        wrist.add(hold).sub(right.hand.localToWorld(shoulder.copy(IN_THE_FIST)));
      }
    }
    right.fingers.rotation.z = CLOSED;
    right.hand.updateWorldMatrix(true, false);
    right.hand.localToWorld(fist.copy(IN_THE_FIST));
    shoulder.copy(RESTING_PEN).transformDirection(right.hand.matrixWorld).lerp(towards, share).normalize();
    drawer.marker.place(fist.addScaledVector(shoulder, -FIST_ABOVE_THE_NIB), shoulder);
  }

  leave(isPresent: (author: string) => boolean): void {
    for (const [author, drawer] of this.#drawers) if (!isPresent(author)) this.#letGo(author, drawer);
  }

  dispose(): void {
    this.#store.aim = null;
    for (const id of [...this.#mounted.keys()]) this.#takeDown(id);
    for (const [author, drawer] of this.#drawers) this.#letGo(author, drawer);
  }

  #pickUp(author: string): Drawer {
    const drawer = { marker: new Marker(), tip: new THREE.Vector3(), reach: 0, drop: 0, restedFor: RESTS_AFTER };
    this.#drawers.set(author, drawer);
    this.root.add(drawer.marker.root);
    return drawer;
  }

  #letGo(author: string, { marker }: Drawer): void {
    this.root.remove(marker.root);
    marker.dispose();
    this.#drawers.delete(author);
  }

  #openPage({ frame }: Mounted, scale: number): Page {
    const ink = new InkSheet(scale);
    const map = new THREE.CanvasTexture(ink.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD.width * METRES, BOARD.height * METRES),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    mesh.applyMatrix4(new THREE.Matrix4().makeTranslation(0, FACE.y, FACE.z).premultiply(frame));
    mesh.updateMatrixWorld();
    this.root.add(mesh);
    return { ink, mesh };
  }

  #clean(mounted: Mounted): void {
    if (!mounted.page) return;
    const { mesh } = mounted.page;
    this.root.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.map!.dispose();
    mesh.material.dispose();
    mounted.page = null;
  }

  #takeDown(id: string): void {
    this.#clean(this.#mounted.get(id)!);
    this.#mounted.delete(id);
  }
}

export function hintToDraw({ x, y }: PlacedFurniture): ThingHint {
  return { at: [x * WORLD_SCALE, HINT_HEIGHT, y * WORLD_SCALE], keys: [["E", "Draw on the board"]] };
}

export const offerWhiteboard: Offering = ({ self, at, whiteboards, props }) => {
  const board = !self.sittingOnId && props.openBoard === null ? whiteboards.near(...at) : null;
  return board && { label: hintToDraw(board), press: () => props.onInteractFurniture(board.id) };
};
