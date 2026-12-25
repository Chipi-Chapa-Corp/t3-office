import * as THREE from "three";
import { SPRAY_PAINT_COLORS, type FurnitureKind, type PlacedFurniture } from "@t3-office/protocol";
import { publicAssetUrl } from "./appUrl.ts";
import { type GroundWorld, sampleGroundHeight } from "./physics/groundHeight.ts";
import { cloneModel } from "./modelLoader.ts";
import { FRONT, REAR, WHEEL } from "./things/kinds/scooter.ts";
import { CAN } from "./things/kinds/sprayCans.ts";
import { CANS, RACK, RAIL } from "./things/racks.ts";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";
import { putBellOn } from "./tableBell.ts";
import { buildGong } from "./gong/gongModel.ts";

export const ANIMATED_FURNITURE_KINDS: ReadonlySet<FurnitureKind> = new Set([
  "plant",
  "coffee_table",
  "meeting_table",
  "slot_machine",
  "ping_pong",
  "chess_table",
  "fireplace",
  "aquarium",
  "jukebox",
  "gong",
]);

export function freezeStaticFurniture(mesh: THREE.Object3D, kind: FurnitureKind): void {
  if (ANIMATED_FURNITURE_KINDS.has(kind)) return;
  mesh.updateMatrix();
  mesh.updateMatrixWorld(true);
  mesh.traverse((obj) => {
    obj.matrixAutoUpdate = false;
  });
}

export function getFurnitureBaseY(x: number, y: number, world: GroundWorld): number {
  return sampleGroundHeight(world, toWorldX(x), toWorldZ(y));
}

export function syncFurnitureMeshTransform(
  mesh: THREE.Object3D,
  item: Pick<PlacedFurniture, "x" | "y" | "rotation">,
  baseY?: number,
): boolean {
  const nextX = toWorldX(item.x);
  const nextZ = toWorldZ(item.y);
  const nextY = baseY ?? mesh.position.y;
  if (
    mesh.position.x === nextX &&
    mesh.position.y === nextY &&
    mesh.position.z === nextZ &&
    mesh.rotation.y === item.rotation
  ) {
    return false;
  }
  mesh.position.set(nextX, nextY, nextZ);
  mesh.rotation.y = item.rotation;
  mesh.updateMatrix();
  mesh.updateMatrixWorld(true);
  return true;
}

export type FurnitureCategory = "seat" | "light" | "play" | "studio";

export interface FurnitureCatalogItem {
  readonly kind: FurnitureKind;
  readonly label: string;
  readonly category: FurnitureCategory;
  readonly seats?: number;
  readonly lightSource?: boolean;
  readonly interactive?: boolean;
}

export interface FurnitureLightSpec {
  readonly color: number;
  readonly y: number;
  readonly distance: number;
  readonly decay: number;
  readonly maxIntensity: number;
}

export interface FurnitureAnimNodes {
  readonly flames: readonly THREE.Object3D[];
  readonly fish: readonly THREE.Object3D[];
  readonly vinylDisc: THREE.Object3D | null;
  readonly lever: THREE.Object3D | null;
  readonly reels: readonly (THREE.Object3D | null)[];
  readonly pingPongBall: THREE.Object3D | null;
  readonly chessPiece: THREE.Object3D | null;
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogItem[] = [
  { kind: "sofa", label: "Sofa · 3", category: "seat", seats: 3 },
  { kind: "lounge_bench", label: "Bench · 2", category: "seat", seats: 2 },
  { kind: "meeting_table", label: "Table · 3", category: "seat", seats: 3, interactive: true },
  { kind: "chess_table", label: "Chess", category: "play", interactive: true },
  { kind: "armchair", label: "Chair", category: "seat", seats: 1 },
  { kind: "beanbag", label: "Pouf", category: "seat", seats: 1 },
  { kind: "slot_machine", label: "Casino", category: "play", lightSource: true, interactive: true },
  { kind: "ping_pong", label: "Ping Pong", category: "play", interactive: true },
  { kind: "synth_station", label: "Synth", category: "play", lightSource: true, interactive: true },
  { kind: "arcade", label: "Arcade", category: "play", lightSource: true, interactive: true },
  { kind: "jukebox", label: "Vinyl", category: "play", lightSource: true, interactive: true },
  { kind: "vending_machine", label: "Vending", category: "play", lightSource: true, interactive: true },
  { kind: "spray_rack", label: "Spray Art", category: "play", lightSource: true, interactive: true },
  { kind: "ride_rack", label: "Rides", category: "play", lightSource: true, interactive: true },
  { kind: "mop_bucket", label: "Mop & Bucket", category: "play", interactive: true },
  { kind: "fireplace", label: "Fireplace", category: "light", lightSource: true, interactive: true },
  { kind: "aquarium", label: "Aquarium", category: "light", lightSource: true, interactive: true },
  { kind: "floor_lamp", label: "Arc Lamp", category: "light", lightSource: true, interactive: true },
  { kind: "table_lamp", label: "Lamp", category: "light", lightSource: true, interactive: true },
  { kind: "neon_sign", label: "Neon", category: "light", lightSource: true, interactive: true },
  { kind: "espresso_bar", label: "Espresso", category: "studio", interactive: true },
  { kind: "coffee_table", label: "Coffee", category: "studio", interactive: true },
  { kind: "plant", label: "Plant", category: "studio", interactive: true },
  { kind: "bookshelf", label: "Shelf", category: "studio", interactive: true },
  { kind: "whiteboard", label: "Board", category: "studio", interactive: true },
  { kind: "gong", label: "Gong", category: "studio", interactive: true },
];

const LIGHT_CONFIG: Partial<Record<FurnitureKind, FurnitureLightSpec>> = {
  floor_lamp: { color: 0xffd596, y: 2.15, distance: 22, decay: 1.05, maxIntensity: 6.2 },
  table_lamp: { color: 0xffce85, y: 1.45, distance: 18, decay: 1.1, maxIntensity: 4.8 },
  neon_sign: { color: 0x38bdf8, y: 1.45, distance: 18, decay: 1.15, maxIntensity: 4.4 },
  slot_machine: { color: 0xfbbf24, y: 1.5, distance: 13, decay: 1.2, maxIntensity: 2.8 },
  arcade: { color: 0x818cf8, y: 1.45, distance: 13, decay: 1.2, maxIntensity: 2.6 },
  jukebox: { color: 0xf59e0b, y: 1.15, distance: 14, decay: 1.2, maxIntensity: 3.1 },
  fireplace: { color: 0xff8c3b, y: 1.1, distance: 24, decay: 1.05, maxIntensity: 6.8 },
  aquarium: { color: 0x38d9f5, y: 1.35, distance: 19, decay: 1.12, maxIntensity: 4.6 },
  vending_machine: { color: 0xe0f2fe, y: 1.5, distance: 15, decay: 1.15, maxIntensity: 3.4 },
  synth_station: { color: 0xa855f7, y: 1.15, distance: 13, decay: 1.2, maxIntensity: 2.6 },
  spray_rack: { color: 0xffc878, y: 1.4, distance: 11, decay: 1.2, maxIntensity: 2.2 },
  ride_rack: { color: 0xffc878, y: 1.4, distance: 11, decay: 1.2, maxIntensity: 2.2 },
};

const GLOW_MAT_NAMES = [
  "lampshadeglowmat",
  "neonglowmat",
  "marqueemat",
  "jukeboxglowmat",
  "arcadescreenmat",
  "aquariumglowmat",
  "fireplaceglowmat",
  "vendingglowmat",
  "synthglowmat",
];

const FALLBACK_FURNITURE_BOX_GEO = new THREE.BoxGeometry(0.9, 0.6, 0.9);

function openRack() {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x2b3448, roughness: 0.5, metalness: 0.35 });
  const wood = new THREE.MeshStandardMaterial({ color: 0xb98652, roughness: 0.62 });
  const board = new THREE.MeshStandardMaterial({ color: 0xd9c4a0, roughness: 0.74 });
  const glow = new THREE.MeshStandardMaterial({ name: "vendingglowmat", color: 0xffe2b0, emissive: 0xffc878, emissiveIntensity: 0.6, roughness: 0.3 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const addFrame = (width: number) => {
    const { sill } = RACK;
    add(new THREE.BoxGeometry(width, sill - 0.02, 0.6), wood, 0, sill / 2 - 0.01, 0);
    add(new THREE.BoxGeometry(width - 0.04, 0.02, 0.56), steel, 0, sill - 0.01, 0);
    add(new THREE.BoxGeometry(width - 0.1, 1.4, 0.03), board, 0, sill + 0.7, -0.25);
    for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.05, 1.42, 0.07), steel, side * (width / 2 - 0.03), sill + 0.71, -0.24);
    add(new THREE.BoxGeometry(width, 0.06, 0.16), wood, 0, sill + 1.44, -0.2);
    add(new THREE.BoxGeometry(width - 0.2, 0.016, 0.03), glow, 0, sill + 1.402, -0.16);
  };
  return { group, add, addFrame, steel, wood };
}

function buildSprayRackMesh(): THREE.Group {
  const { group, add, addFrame, steel, wood } = openRack();
  const { shelf, z, apart, bucket } = CANS;
  addFrame(1.24);
  for (const [height, width] of [[shelf, 1.1], [bucket.shelf, 1.1]] as const) {
    add(new THREE.BoxGeometry(width, 0.03, 0.38), wood, 0, height - 0.015, -0.045);
    for (const side of [-0.4, 0.4]) add(new THREE.BoxGeometry(0.02, 0.09, 0.28), steel, side, height - 0.075, -0.09);
  }
  SPRAY_PAINT_COLORS.forEach(({ hex }, i) => {
    const paint = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6 });
    const x = (i - 2) * apart;
    const drip = 0.1 + ((i * 7) % 5) * 0.035;
    add(new THREE.TorusGeometry(CAN.radius + 0.012, 0.006, 4, 24).rotateX(Math.PI / 2).scale(1, 0.3, 1), paint, x, shelf + 0.001, z);
    add(new THREE.CapsuleGeometry(0.075, 0.02, 2, 16).rotateZ(Math.PI / 2).scale(1, 1, 0.01), paint, x, 1.4, -0.233);
    add(new THREE.CapsuleGeometry(0.014, drip, 2, 8).scale(1, 1, 0.01), paint, x + ((i % 3) - 1) * 0.03, 1.36 - drip / 2, -0.232);
  });
  return group;
}

function buildRecordRail(): THREE.Group {
  const { group, add, steel, wood } = openRack();
  const { rows, z, half } = RAIL;
  const [low, high] = [0.93, 1.67];
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.025, high - low, 0.025), steel, side * half, (low + high) / 2, z - 0.025);
  for (const row of rows) {
    add(new THREE.BoxGeometry(half * 2, 0.016, 0.05), wood, 0, row - 0.008, z);
    add(new THREE.BoxGeometry(half * 2, 0.016, 0.006), wood, 0, row + 0.008, z + 0.025);
    add(new THREE.BoxGeometry(half * 2, 0.012, 0.012), steel, 0, row + 0.17, z - 0.028);
  }
  return group;
}

const SCOOTER_OUTLINE = [
  [0, 0.08, 0.5, Math.PI / 2],
  [0.31, 0.13, 0.12, 0.9],
  [0.275, 0.58, 0.72, 0.16],
  [0.21, 0.96, 0.07, Math.PI / 2],
] as const;

function buildRideRackMesh(): THREE.Group {
  const { group, add, addFrame, steel, wood } = openRack();
  const shade = new THREE.MeshStandardMaterial({ color: 0xa98f68, roughness: 0.8 });
  addFrame(1.5);
  const { board: { x, y }, shelf, scooter, sill } = RACK;
  add(new THREE.BoxGeometry(0.48, 0.03, 0.36), wood, shelf.x, shelf.y - 0.015, shelf.z);
  for (const side of [-0.16, 0.16]) add(new THREE.BoxGeometry(0.02, 0.09, 0.26), steel, shelf.x + side, shelf.y - 0.075, -0.11);
  const [flat, wall] = [0.01, -0.233];
  add(new THREE.CapsuleGeometry(0.115, 0.66, 2, 16).scale(1, 1, flat), shade, x, y, wall);
  for (const side of [-0.085, 0.085]) {
    const sole = new THREE.CapsuleGeometry(0.045, 0.19, 2, 12).rotateX(Math.PI / 2).scale(1, flat, 1).translate(side, 0, 0.01).rotateY(shelf.turn);
    add(sole, shade, shelf.x, shelf.y + 0.001, shelf.z);
  }
  for (const [forward, height, length, tilt] of SCOOTER_OUTLINE) {
    add(new THREE.CapsuleGeometry(0.016, length, 2, 8).rotateZ(tilt).scale(1, 1, flat), shade, scooter.x + forward, sill + height, wall);
  }
  for (const forward of [REAR, FRONT]) add(new THREE.TorusGeometry(WHEEL - 0.012, 0.014, 4, 28).scale(1, 1, flat), shade, scooter.x + forward, sill + WHEEL, wall);
  return group;
}

export function createFurnitureMesh(
  kind: FurnitureKind,
  withLight = true,
  cloneMaterials = true,
): THREE.Group {
  const loaded =
    kind === "spray_rack"
      ? buildSprayRackMesh()
      : kind === "ride_rack"
        ? buildRideRackMesh()
        : kind === "gong"
          ? buildGong()
          : cloneModel(`furniture/${kind}`, { cloneMaterials });
  let group: THREE.Group;
  if (loaded) {
    group = loaded;
    if (kind === "meeting_table") putBellOn(group);
    if (kind === "jukebox") group.add(buildRecordRail());
  } else {
    group = new THREE.Group();
    group.userData.isFallback = true;
    const box = new THREE.Mesh(
      FALLBACK_FURNITURE_BOX_GEO,
      new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.7 }),
    );
    box.userData.sharedGeometry = true;
    box.position.y = 0.3;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
  }

  const glowMats: THREE.MeshStandardMaterial[] = [];
  const seen = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of list) {
      if (mat instanceof THREE.MeshStandardMaterial && !seen.has(mat)) {
        const lower = mat.name.toLowerCase();
        if (
          GLOW_MAT_NAMES.some((n) => lower.includes(n)) ||
          (mat.emissive && mat.emissiveIntensity > 0.25)
        ) {
          seen.add(mat);
          glowMats.push(mat);
        }
      }
    }
  });
  group.userData.glowMats = glowMats;

  const flames: THREE.Object3D[] = [];
  const fish: THREE.Object3D[] = [];
  if (kind === "fireplace") {
    for (let i = 0; i < 3; i += 1) {
      const f = group.getObjectByName(`Flame_${i}`);
      if (f) flames.push(f);
    }
  } else if (kind === "aquarium") {
    for (let i = 0; i < 3; i += 1) {
      const f = group.getObjectByName(`Fish_${i}`);
      if (f) fish.push(f);
    }
  }

  const animNodes: FurnitureAnimNodes = {
    flames,
    fish,
    vinylDisc: kind === "jukebox" ? group.getObjectByName("VinylDisc") ?? null : null,
    lever: kind === "slot_machine" ? group.getObjectByName("LeverPivot") ?? null : null,
    reels:
      kind === "slot_machine"
        ? [
            group.getObjectByName("Reel_0") ?? null,
            group.getObjectByName("Reel_1") ?? null,
            group.getObjectByName("Reel_2") ?? null,
          ]
        : [],
    pingPongBall: kind === "ping_pong" ? group.getObjectByName("PingPongBall") ?? null : null,
    chessPiece: kind === "chess_table" ? group.getObjectByName("ChessPiece") ?? null : null,
  };
  group.userData.animNodes = animNodes;

  const lightCfg = withLight ? LIGHT_CONFIG[kind] : undefined;
  if (lightCfg) {
    group.userData.lightSpec = lightCfg;
    group.userData.currentLightIntensity = 0;
  }

  return group;
}

export function applyFurnitureLightState(
  group: THREE.Group,
  lit: boolean,
  nightFactor: number,
  pulseBoost = 0,
): number {
  const glowMats = group.userData.glowMats as THREE.MeshStandardMaterial[] | undefined;
  if (glowMats && glowMats.length > 0) {
    const emissive = lit ? 0.34 + nightFactor * 0.56 + Math.min(0.45, pulseBoost * 0.25) : 0.03;
    for (let i = 0; i < glowMats.length; i += 1) {
      glowMats[i]!.emissiveIntensity = emissive;
    }
  }
  const spec = group.userData.lightSpec as FurnitureLightSpec | undefined;
  const intensity = spec
    ? lit
      ? (0.12 + nightFactor * 0.96) * spec.maxIntensity + pulseBoost * 1.1
      : 0
    : 0;
  group.userData.currentLightIntensity = intensity;
  return intensity;
}

export const FURNITURE_THUMB_ATLAS_COLS = 5;
export const FURNITURE_THUMB_ATLAS_ROWS = Math.ceil(
  FURNITURE_CATALOG.length / FURNITURE_THUMB_ATLAS_COLS,
);

const FURNITURE_THUMB_INDEX: ReadonlyMap<FurnitureKind, number> = new Map(
  FURNITURE_CATALOG.map((item, idx) => [item.kind, idx]),
);

let thumbAtlasPreloaded = false;

export function getFurnitureThumbAtlasUrl(): string {
  return publicAssetUrl("/textures/furniture-thumbs.webp");
}

export function getFurnitureThumbPosition(kind: FurnitureKind): { readonly xPct: number; readonly yPct: number } {
  const idx = FURNITURE_THUMB_INDEX.get(kind) ?? 0;
  const col = idx % FURNITURE_THUMB_ATLAS_COLS;
  const row = Math.floor(idx / FURNITURE_THUMB_ATLAS_COLS);
  const xPct = FURNITURE_THUMB_ATLAS_COLS > 1 ? (col / (FURNITURE_THUMB_ATLAS_COLS - 1)) * 100 : 0;
  const yPct = FURNITURE_THUMB_ATLAS_ROWS > 1 ? (row / (FURNITURE_THUMB_ATLAS_ROWS - 1)) * 100 : 0;
  return { xPct, yPct };
}

export function preloadFurnitureThumbAtlas(): void {
  if (thumbAtlasPreloaded || typeof Image === "undefined") return;
  thumbAtlasPreloaded = true;
  const img = new Image();
  img.decoding = "async";
  img.src = getFurnitureThumbAtlasUrl();
  if (typeof img.decode === "function") {
    void img.decode().catch(() => {});
  }
}
