import * as THREE from "three";
import type { FurnitureKind } from "@t3-office/protocol";
import { cloneModel, disposeObjectSafe, preloadOfficeModels } from "./modelLoader.ts";

export type FurnitureCategory = "seat" | "light" | "play" | "studio";

export interface FurnitureCatalogItem {
  readonly kind: FurnitureKind;
  readonly label: string;
  readonly category: FurnitureCategory;
  readonly seats?: number;
  readonly lightSource?: boolean;
  readonly interactive?: boolean;
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogItem[] = [
  { kind: "sofa", label: "Sofa · 3", category: "seat", seats: 3 },
  { kind: "lounge_bench", label: "Bench · 2", category: "seat", seats: 2 },
  { kind: "meeting_table", label: "Table · 3", category: "seat", seats: 3, interactive: true },
  { kind: "chess_table", label: "Chess · 2", category: "play", seats: 2, interactive: true },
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

const LIGHT_CONFIG: Partial<
  Record<
    FurnitureKind,
    {
      readonly color: number;
      readonly y: number;
      readonly distance: number;
      readonly decay: number;
      readonly maxIntensity: number;
    }
  >
> = {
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

export function createFurnitureMesh(kind: FurnitureKind, withLight = true): THREE.Group {
  const loaded = cloneModel(`furniture/${kind}`, { cloneMaterials: true });
  let group: THREE.Group;
  if (loaded) {
    group = loaded;
  } else {
    group = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.6, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.7 }),
    );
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

  const lightCfg = withLight ? LIGHT_CONFIG[kind] : undefined;
  if (lightCfg) {
    const pt = new THREE.PointLight(lightCfg.color, 0, lightCfg.distance, lightCfg.decay);
    pt.position.set(0, lightCfg.y, 0.22);
    group.add(pt);
    group.userData.propLight = pt;
    group.userData.propLightMax = lightCfg.maxIntensity;
  }

  return group;
}

export function applyFurnitureLightState(
  group: THREE.Group,
  lit: boolean,
  nightFactor: number,
  pulseBoost = 0,
): void {
  const glowMats = group.userData.glowMats as THREE.MeshStandardMaterial[] | undefined;
  if (glowMats) {
    const emissive = lit ? 0.34 + nightFactor * 0.56 + Math.min(0.45, pulseBoost * 0.25) : 0.03;
    for (const mat of glowMats) {
      mat.emissiveIntensity = emissive;
    }
  }
  const pt = group.userData.propLight as THREE.PointLight | undefined;
  const maxInt = (group.userData.propLightMax as number | undefined) ?? 3.6;
  if (pt) {
    pt.intensity = lit ? (0.12 + nightFactor * 0.96) * maxInt + pulseBoost * 1.1 : 0;
  }
}

let cachedThumbnails: Record<FurnitureKind, string> | null = null;

export async function getFurnitureThumbnailsAsync(): Promise<Record<FurnitureKind, string>> {
  if (cachedThumbnails) return cachedThumbnails;
  await preloadOfficeModels();

  const size = 128;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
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

  for (const item of FURNITURE_CATALOG) {
    const mesh = createFurnitureMesh(item.kind, false);
    scene.add(mesh);

    const box = new THREE.Box3().setFromObject(mesh);
    const center = new THREE.Vector3();
    const dim = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(dim);
    const radius = Math.max(0.6, Math.max(dim.x, dim.y, dim.z) * 0.72);
    const dist = radius / Math.sin((camera.fov * Math.PI) / 360);

    camera.position.set(center.x + dist * 0.58, center.y + dist * 0.48, center.z + dist * 0.74);
    camera.lookAt(center);
    renderer.render(scene, camera);
    result[item.kind] = renderer.domElement.toDataURL("image/png");

    scene.remove(mesh);
    disposeObjectSafe(mesh);
  }

  renderer.dispose();
  cachedThumbnails = result;
  return result;
}
