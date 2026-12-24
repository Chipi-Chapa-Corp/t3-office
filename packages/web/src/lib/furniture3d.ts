import * as THREE from "three";
import { SPRAY_PAINT_COLORS, type FurnitureKind, type PlacedFurniture } from "@t3-office/protocol";
import { publicAssetUrl } from "./appUrl.ts";
import { type GroundWorld, sampleGroundHeight } from "./physics/groundHeight.ts";
import { cloneModel } from "./modelLoader.ts";
import { FRONT, REAR, WHEEL } from "./things/kinds/scooter.ts";
import { RACK } from "./things/racks.ts";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";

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
  spray_rack: { color: 0xf472b6, y: 1.4, distance: 11, decay: 1.2, maxIntensity: 2.2 },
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

function buildSprayRackMesh(): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1c1f29, roughness: 0.36, metalness: 0.72 });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x262b38, roughness: 0.45, metalness: 0.55 });
  const headerMat = new THREE.MeshStandardMaterial({
    name: "vendingglowmat",
    color: 0xf472b6,
    emissive: 0xe879f9,
    emissiveIntensity: 0.65,
    roughness: 0.22,
  });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.85 });
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.56), frameMat);
  base.position.y = 0.04;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  for (const sx of [-0.56, 0.56]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.54, 0.48), frameMat);
    pillar.position.set(sx, 0.81, -0.02);
    pillar.castShadow = true;
    group.add(pillar);
  }

  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.14, 1.48, 0.05), frameMat);
  backPanel.position.set(0, 0.82, -0.23);
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;
  group.add(backPanel);

  for (const sy of [0.54, 1.02]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 0.44), shelfMat);
    shelf.position.set(0, sy, -0.01);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    group.add(shelf);
  }

  const headerBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.12), frameMat);
  headerBar.position.set(0, 1.56, 0.02);
  group.add(headerBar);

  const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.04), headerMat);
  glowStrip.position.set(0, 1.56, 0.09);
  group.add(glowStrip);

  const canGeo = new THREE.CylinderGeometry(0.062, 0.064, 0.24, 14);
  const domeGeo = new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const nozzleGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.032, 8);

  SPRAY_PAINT_COLORS.forEach((c, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: c.hex,
      emissive: c.hex,
      emissiveIntensity: 0.12,
      roughness: 0.28,
      metalness: 0.3,
    });
    const xPos = -0.4 + idx * 0.2;
    for (const rowY of [0.56, 1.04]) {
      const can = new THREE.Group();
      can.position.set(xPos, rowY, 0.04);
      const body = new THREE.Mesh(canGeo, mat);
      body.position.y = 0.12;
      body.castShadow = true;
      can.add(body);
      const dome = new THREE.Mesh(domeGeo, silverMat);
      dome.position.y = 0.24;
      can.add(dome);
      const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
      nozzle.position.y = 0.305;
      can.add(nozzle);
      group.add(can);
    }
  });

  return group;
}

const SCOOTER_OUTLINE = [
  [0, 0.08, 0.5, Math.PI / 2],
  [0.31, 0.13, 0.12, 0.9],
  [0.275, 0.58, 0.72, 0.16],
  [0.21, 0.96, 0.07, Math.PI / 2],
] as const;

function buildRideRackMesh(): THREE.Group {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x2b3448, roughness: 0.5, metalness: 0.35 });
  const wood = new THREE.MeshStandardMaterial({ color: 0xb98652, roughness: 0.62 });
  const board = new THREE.MeshStandardMaterial({ color: 0xd9c4a0, roughness: 0.74 });
  const shade = new THREE.MeshStandardMaterial({ color: 0xa98f68, roughness: 0.8 });
  const glow = new THREE.MeshStandardMaterial({ name: "vendingglowmat", color: 0xffe2b0, emissive: 0xffc878, emissiveIntensity: 0.6, roughness: 0.3 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(new THREE.BoxGeometry(1.5, RACK.sill - 0.02, 0.6), wood, 0, RACK.sill / 2 - 0.01, 0);
  add(new THREE.BoxGeometry(1.46, 0.02, 0.56), steel, 0, RACK.sill - 0.01, 0);
  add(new THREE.BoxGeometry(1.4, 1.4, 0.03), board, 0, RACK.sill + 0.7, -0.25);
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.05, 1.42, 0.07), steel, side * 0.72, RACK.sill + 0.71, -0.24);
  add(new THREE.BoxGeometry(1.5, 0.06, 0.16), wood, 0, 1.54, -0.2);
  add(new THREE.BoxGeometry(1.3, 0.016, 0.03), glow, 0, 1.502, -0.16);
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
        : cloneModel(`furniture/${kind}`, { cloneMaterials });
  let group: THREE.Group;
  if (loaded) {
    group = loaded;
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
