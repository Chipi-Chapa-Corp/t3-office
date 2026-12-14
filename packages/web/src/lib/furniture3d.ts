import * as THREE from "three";
import { SPRAY_PAINT_COLORS, type FurnitureKind, type PlacedFurniture } from "@t3-office/protocol";
import { cloneModel, disposeObjectSafe, preloadOfficeModels } from "./modelLoader.ts";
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
  ride_rack: { color: 0x38bdf8, y: 1.4, distance: 11, decay: 1.2, maxIntensity: 2.2 },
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

function buildRideRackMesh(): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x181c26, roughness: 0.34, metalness: 0.78 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.42, metalness: 0.55 });
  const glowMat = new THREE.MeshStandardMaterial({
    name: "vendingglowmat",
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.7,
    roughness: 0.2,
  });
  const wheelCyan = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  const wheelRed = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 0.28,
    roughness: 0.28,
  });
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.88 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.58), frameMat);
  base.position.y = 0.035;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  for (const sx of [-0.68, 0.68]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.48, 12), frameMat);
    post.position.set(sx, 0.77, -0.18);
    post.castShadow = true;
    group.add(post);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.14, 0.12), frameMat);
  topBar.position.set(0, 1.5, -0.16);
  group.add(topBar);
  const neon = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 0.04), glowMat);
  neon.position.set(0, 1.5, -0.09);
  group.add(neon);

  const skateShelf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.38), deckMat);
  skateShelf.position.set(-0.46, 0.44, -0.04);
  group.add(skateShelf);

  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.2 });
  for (const offset of [-0.1, 0.1]) {
    const boot = new THREE.Group();
    boot.position.set(-0.46 + offset, 0.46, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.24), bootMat);
    upper.position.set(0, 0.15, -0.01);
    boot.add(upper);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.28), alloyMat);
    rail.position.set(0, 0.04, 0);
    boot.add(rail);
    for (const wz of [-0.1, -0.03, 0.04, 0.11]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10), wheelCyan);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.028, wz);
      boot.add(w);
    }
    group.add(boot);
  }

  const boardGroup = new THREE.Group();
  boardGroup.position.set(0.02, 0.56, -0.02);
  boardGroup.rotation.x = -0.14;
  const boardDeck = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.92, 0.036),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.1 }),
  );
  boardDeck.castShadow = true;
  boardGroup.add(boardDeck);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.282, 0.16, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 }),
  );
  boardGroup.add(stripe);
  for (const ty of [-0.26, 0.26]) {
    const truck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), alloyMat);
    truck.rotation.z = Math.PI / 2;
    truck.position.set(0, ty, 0.05);
    boardGroup.add(truck);
    for (const wx of [-0.11, 0.11]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.038, 12), wheelRed);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, ty, 0.05);
      boardGroup.add(wheel);
    }
  }
  group.add(boardGroup);

  const scooterGroup = new THREE.Group();
  scooterGroup.position.set(0.46, 0.08, 0.02);
  scooterGroup.rotation.y = -0.35;
  const scDeck = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.036, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.28, metalness: 0.5 }),
  );
  scDeck.position.set(0, 0.08, 0);
  scooterGroup.add(scDeck);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.02, 10), alloyMat);
  stem.position.set(0, 0.58, 0.22);
  stem.rotation.x = -0.14;
  scooterGroup.add(stem);
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 10), frameMat);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, 1.08, 0.15);
  scooterGroup.add(handleBar);
  for (const wz of [-0.24, 0.26]) {
    const scWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.032, 12), wheelCyan);
    scWheel.rotation.z = Math.PI / 2;
    scWheel.position.set(0, 0.065, wz);
    scooterGroup.add(scWheel);
  }
  group.add(scooterGroup);

  return group;
}

function buildMopBucketMesh(): THREE.Group {
  const group = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.42,
    metalness: 0.14,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.72,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.75,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xd6a15c,
    roughness: 0.62,
  });
  const handleCapMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.4,
  });

  // 4 casters
  const casterGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.032, 10);
  for (const [cx, cz] of [
    [-0.22, -0.18],
    [0.22, -0.18],
    [-0.22, 0.18],
    [0.22, 0.18],
  ] as const) {
    const wheel = new THREE.Mesh(casterGeo, darkMetalMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(cx, 0.045, cz);
    wheel.castShadow = true;
    group.add(wheel);
  }

  // Rolling bucket tub
  const tubBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.44), darkMetalMat);
  tubBase.position.set(0, 0.095, 0);
  group.add(tubBase);

  const bucketBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.42), yellowMat);
  bucketBody.position.set(0, 0.34, 0);
  bucketBody.castShadow = true;
  bucketBody.receiveShadow = true;
  group.add(bucketBody);

  // Soapy water surface + floating bubbles
  const water = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.34), waterMat);
  water.position.set(0, 0.545, 0);
  group.add(water);
  for (const [bx, bz, br] of [
    [-0.12, 0.06, 0.04],
    [0.08, -0.07, 0.05],
    [-0.02, -0.09, 0.032],
    [0.14, 0.08, 0.036],
  ] as const) {
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(br, 8, 8), foamMat);
    bubble.position.set(bx, 0.56, bz);
    group.add(bubble);
  }

  // Side wringer housing + press handle
  const wringer = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.38), yellowMat);
  wringer.position.set(-0.18, 0.64, 0);
  wringer.castShadow = true;
  group.add(wringer);
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8), darkMetalMat);
  lever.position.set(-0.34, 0.78, 0.14);
  lever.rotation.z = 0.45;
  group.add(lever);

  // Leaning wooden mop inside the bucket
  const mopGroup = new THREE.Group();
  mopGroup.position.set(0.08, 0.48, 0.02);
  mopGroup.rotation.z = -0.22;
  mopGroup.rotation.x = 0.08;
  const mopHead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.12, 12), foamMat);
  mopHead.position.y = 0.02;
  mopGroup.add(mopHead);
  const mopPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.38, 10), woodMat);
  mopPole.position.y = 0.72;
  mopPole.castShadow = true;
  mopGroup.add(mopPole);
  const mopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.1, 10), handleCapMat);
  mopCap.position.y = 1.42;
  mopGroup.add(mopCap);
  group.add(mopGroup);

  return group;
}

export function createFurnitureMesh(kind: FurnitureKind, withLight = true): THREE.Group {
  const loaded =
    kind === "spray_rack"
      ? buildSprayRackMesh()
      : kind === "ride_rack"
        ? buildRideRackMesh()
        : kind === "mop_bucket"
          ? buildMopBucketMesh()
          : cloneModel(`furniture/${kind}`, { cloneMaterials: true });
  let group: THREE.Group;
  if (loaded) {
    group = loaded;
  } else {
    group = new THREE.Group();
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

let cachedThumbnails: Record<FurnitureKind, string> | null = null;
let thumbnailsInFlight: Promise<Record<FurnitureKind, string>> | null = null;
const thumbnailProgressListeners = new Set<(partial: Partial<Record<FurnitureKind, string>>) => void>();

function encodeCanvasThumb(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(canvas.toDataURL("image/png"));
        }
      },
      "image/webp",
      0.86,
    );
  });
}

function nextFrameYield(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

export async function getFurnitureThumbnailsAsync(
  onProgress?: (partial: Partial<Record<FurnitureKind, string>>) => void,
): Promise<Record<FurnitureKind, string>> {
  if (cachedThumbnails) return cachedThumbnails;
  if (onProgress) thumbnailProgressListeners.add(onProgress);
  if (thumbnailsInFlight) {
    try {
      return await thumbnailsInFlight;
    } finally {
      if (onProgress) thumbnailProgressListeners.delete(onProgress);
    }
  }

  thumbnailsInFlight = (async () => {
    await preloadOfficeModels();

    const size = 96;
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.debug.checkShaderErrors = false;
    renderer.setSize(size, size);
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3b3530, 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff5e6, 1.75);
    key.position.set(4, 7, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rim.position.set(-4, 4, -5);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    const result = {} as Record<FurnitureKind, string>;
    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    const dim = new THREE.Vector3();

    await nextFrameYield();

    for (let i = 0; i < FURNITURE_CATALOG.length; i += 1) {
      const item = FURNITURE_CATALOG[i]!;
      const mesh = createFurnitureMesh(item.kind, false);
      scene.add(mesh);

      box.setFromObject(mesh);
      box.getCenter(center);
      box.getSize(dim);
      const radius = Math.max(0.6, Math.max(dim.x, dim.y, dim.z) * 0.72);
      const dist = radius / Math.sin((camera.fov * Math.PI) / 360);

      camera.position.set(center.x + dist * 0.58, center.y + dist * 0.48, center.z + dist * 0.74);
      camera.lookAt(center);
      renderer.render(scene, camera);
      result[item.kind] = await encodeCanvasThumb(renderer.domElement);

      scene.remove(mesh);
      disposeObjectSafe(mesh);

      if ((i + 1) % 2 === 0 || i === FURNITURE_CATALOG.length - 1) {
        if (thumbnailProgressListeners.size > 0) {
          const snapshot = { ...result };
          for (const listener of thumbnailProgressListeners) {
            listener(snapshot);
          }
        }
        if (i < FURNITURE_CATALOG.length - 1) {
          await nextFrameYield();
        }
      }
    }

    renderer.dispose();
    cachedThumbnails = result;
    thumbnailsInFlight = null;
    return result;
  })();

  try {
    return await thumbnailsInFlight;
  } finally {
    if (onProgress) thumbnailProgressListeners.delete(onProgress);
  }
}
