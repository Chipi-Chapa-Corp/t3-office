import * as THREE from "three";
import type { FurnitureKind, PlacedFurniture } from "@t3-office/protocol";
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
): boolean {
  const nextX = toWorldX(item.x);
  const nextZ = toWorldZ(item.y);
  if (
    mesh.position.x === nextX &&
    mesh.position.z === nextZ &&
    mesh.rotation.y === item.rotation
  ) {
    return false;
  }
  mesh.position.set(nextX, mesh.position.y, nextZ);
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

export function createFurnitureMesh(kind: FurnitureKind, withLight = true): THREE.Group {
  const loaded = cloneModel(`furniture/${kind}`, { cloneMaterials: true });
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
