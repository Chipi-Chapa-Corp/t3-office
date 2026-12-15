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
  floor_lamp: { color: 0xffb44c, y: 2.15, distance: 22, decay: 1.05, maxIntensity: 6.2 },
  table_lamp: { color: 0xffac49, y: 1.45, distance: 18, decay: 1.1, maxIntensity: 4.8 },
  neon_sign: { color: 0x38bdf8, y: 1.45, distance: 18, decay: 1.15, maxIntensity: 4.4 },
  slot_machine: { color: 0xfbbf24, y: 1.5, distance: 13, decay: 1.2, maxIntensity: 2.8 },
  arcade: { color: 0x818cf8, y: 1.45, distance: 13, decay: 1.2, maxIntensity: 2.6 },
  jukebox: { color: 0xf59e0b, y: 1.15, distance: 14, decay: 1.2, maxIntensity: 3.1 },
  fireplace: { color: 0xff7e29, y: 0.64, distance: 12, decay: 1.35, maxIntensity: 5.2 },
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

export function buildMopBucketMesh(): THREE.Group {
  const group = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.36,
    metalness: 0.08,
  });
  const yellowDarkMat = new THREE.MeshStandardMaterial({
    color: 0xca8a04,
    roughness: 0.44,
    metalness: 0.1,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.68,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.85,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.1,
    metalness: 0.12,
    transparent: true,
    opacity: 0.76,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.78,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xd9a45b,
    roughness: 0.58,
  });
  const gripBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.4,
    metalness: 0.12,
  });
  const padBlueMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.88,
  });

  const casterWheelGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.028, 12);
  casterWheelGeo.rotateZ(Math.PI / 2);
  const casterForkGeo = new THREE.BoxGeometry(0.042, 0.045, 0.042);
  for (const [cx, cz] of [
    [-0.22, -0.17],
    [0.22, -0.17],
    [-0.22, 0.17],
    [0.22, 0.17],
  ] as const) {
    const wheel = new THREE.Mesh(casterWheelGeo, darkMetalMat);
    wheel.position.set(cx, 0.042, cz);
    wheel.castShadow = true;
    group.add(wheel);
    const fork = new THREE.Mesh(casterForkGeo, chromeMat);
    fork.position.set(cx, 0.075, cz);
    group.add(fork);
  }

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.036, 0.44), darkMetalMat);
  chassis.position.set(0, 0.105, 0);
  chassis.castShadow = true;
  group.add(chassis);

  const innerW = 0.48;
  const innerD = 0.36;
  const wallT = 0.032;
  const wallH = 0.38;
  const tubBottomY = 0.125;

  const bottomFloor = new THREE.Mesh(
    new THREE.BoxGeometry(innerW + wallT * 2, 0.03, innerD + wallT * 2),
    yellowDarkMat,
  );
  bottomFloor.position.set(0, tubBottomY + 0.015, 0);
  group.add(bottomFloor);

  const frontWall = new THREE.Mesh(
    new THREE.BoxGeometry(innerW + wallT * 2, wallH, wallT),
    yellowMat,
  );
  frontWall.position.set(0, tubBottomY + wallH / 2, innerD / 2 + wallT / 2);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  group.add(frontWall);

  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(innerW + wallT * 2, wallH, wallT),
    yellowMat,
  );
  backWall.position.set(0, tubBottomY + wallH / 2, -(innerD / 2 + wallT / 2));
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, innerD), yellowMat);
  leftWall.position.set(-(innerW / 2 + wallT / 2), tubBottomY + wallH / 2, 0);
  leftWall.castShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, innerD), yellowMat);
  rightWall.position.set(innerW / 2 + wallT / 2, tubBottomY + wallH / 2, 0);
  rightWall.castShadow = true;
  group.add(rightWall);

  const rimY = tubBottomY + wallH + 0.012;
  for (const [rx, rz, rw, rd] of [
    [0, innerD / 2 + wallT / 2, innerW + wallT * 2 + 0.03, wallT + 0.024],
    [0, -(innerD / 2 + wallT / 2), innerW + wallT * 2 + 0.03, wallT + 0.024],
    [-(innerW / 2 + wallT / 2), 0, wallT + 0.024, innerD],
    [innerW / 2 + wallT / 2, 0, wallT + 0.024, innerD],
  ] as const) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.026, rd), yellowDarkMat);
    rim.position.set(rx, rimY, rz);
    group.add(rim);
  }

  const cautionTri = new THREE.Mesh(
    new THREE.ConeGeometry(0.068, 0.115, 3),
    darkMetalMat,
  );
  cautionTri.scale.set(1, 1, 0.15);
  cautionTri.position.set(0.04, tubBottomY + 0.19, innerD / 2 + wallT + 0.008);
  group.add(cautionTri);

  const waterSurfaceY = tubBottomY + wallH - 0.095;
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(innerW - 0.01, innerD - 0.01),
    waterMat,
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, waterSurfaceY, 0);
  group.add(water);

  for (const [bx, bz, br] of [
    [0.08, 0.06, 0.022],
    [0.14, -0.05, 0.028],
    [0.02, -0.08, 0.019],
    [0.18, 0.04, 0.018],
    [-0.02, 0.09, 0.021],
  ] as const) {
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(br, 8, 6), foamMat);
    bubble.scale.set(1, 0.45, 1);
    bubble.position.set(bx, waterSurfaceY + 0.006, bz);
    group.add(bubble);
  }

  const wringerGroup = new THREE.Group();
  wringerGroup.position.set(-0.16, rimY + 0.01, 0);
  const wW = 0.21;
  const wD = 0.34;
  const wH = 0.19;
  for (const [wx, wz, bw, bd] of [
    [0, wD / 2 - 0.014, wW, 0.028],
    [0, -(wD / 2 - 0.014), wW, 0.028],
    [-(wW / 2 - 0.014), 0, 0.028, wD - 0.056],
    [wW / 2 - 0.014, 0, 0.028, wD - 0.056],
  ] as const) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, wH, bd), yellowDarkMat);
    wall.position.set(wx, wH / 2, wz);
    wall.castShadow = true;
    wringerGroup.add(wall);
  }
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, wD - 0.06, 10), darkMetalMat);
  roller.rotation.x = Math.PI / 2;
  roller.position.set(0, wH * 0.56, 0);
  wringerGroup.add(roller);

  const leverShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.38, 8), chromeMat);
  leverShaft.position.set(-0.16, wH + 0.11, wD / 2 - 0.02);
  leverShaft.rotation.z = 0.46;
  leverShaft.castShadow = true;
  wringerGroup.add(leverShaft);

  const leverGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.1, 10), darkMetalMat);
  leverGrip.position.set(-0.24, wH + 0.27, wD / 2 - 0.02);
  leverGrip.rotation.z = 0.46;
  wringerGroup.add(leverGrip);
  group.add(wringerGroup);

  const mopGroup = new THREE.Group();
  mopGroup.name = "BucketMop";
  mopGroup.position.set(0.1, waterSurfaceY - 0.02, 0.01);
  mopGroup.rotation.z = -0.18;
  mopGroup.rotation.x = 0.07;

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.034, 0.13), padBlueMat);
  pad.position.y = 0.02;
  mopGroup.add(pad);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.095), darkMetalMat);
  plate.position.y = 0.044;
  mopGroup.add(plate);
  const mopPole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.34, 10), woodMat);
  mopPole.position.y = 0.72;
  mopPole.castShadow = true;
  mopGroup.add(mopPole);
  const mopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.019, 0.11, 10), gripBlueMat);
  mopCap.position.y = 1.38;
  mopGroup.add(mopCap);
  group.add(mopGroup);

  return group;
}

export function createFurnitureMesh(kind: FurnitureKind, withLight = true): THREE.Group {
  const loaded =
    cloneModel(`furniture/${kind}`, { cloneMaterials: true }) ??
    (kind === "spray_rack"
      ? buildSprayRackMesh()
      : kind === "ride_rack"
        ? buildRideRackMesh()
        : kind === "mop_bucket"
          ? buildMopBucketMesh()
          : null);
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
          (mat.emissive.getHex() !== 0 && mat.emissiveIntensity > 0.25)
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
      if (f) {
        f.traverse((part) => {
          part.castShadow = false;
        });
        flames.push(f);
      }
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

export function animateFireplace(flames: readonly THREE.Object3D[], lit: boolean, t: number): number {
  const heat = 0.5 + 0.26 * Math.sin(t * 7) + 0.16 * Math.sin(t * 13.7) + 0.08 * Math.sin(t * 27.1);
  for (let i = 0; i < flames.length; i += 1) {
    const flame = flames[i]!;
    flame.visible = lit;
    if (!lit) continue;
    const phase = t * (5.4 + i * 0.7) + i * 2.1;
    const sway = Math.sin(phase) + 0.35 * Math.sin(phase * 2.3);
    const height = 0.84 + 0.16 * heat + 0.1 * Math.sin(phase * 1.7) + 0.055 * Math.cos(phase * 3.2);
    const width = 1.35 - height * 0.4;
    flame.scale.set(width, height, width);
    flame.rotation.set(0.08 * Math.cos(phase), 0.24 * Math.sin(phase * 0.73), sway * 0.13);
    flame.updateMatrixWorld();
  }
  return lit ? heat : 0;
}

export function applyFurnitureLightState(
  group: THREE.Group,
  lit: boolean,
  nightFactor: number,
  pulseBoost = 0,
): number {
  const spec = group.userData.lightSpec as FurnitureLightSpec | undefined;
  const hearth = spec === LIGHT_CONFIG.fireplace;
  const glowMats = group.userData.glowMats as THREE.MeshStandardMaterial[] | undefined;
  if (glowMats && glowMats.length > 0) {
    const glow = hearth
      ? 1.25 + pulseBoost * 0.65
      : 0.34 + nightFactor * 0.56 + Math.min(0.45, pulseBoost * 0.25);
    const emissive = lit ? glow : hearth ? 0 : 0.03;
    for (let i = 0; i < glowMats.length; i += 1) {
      glowMats[i]!.emissiveIntensity = emissive;
    }
  }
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
