import * as THREE from "three";
import type { FurnitureKind } from "@t3-office/protocol";
import { cloneModel, disposeObjectSafe, preloadOfficeModels } from "./modelLoader.ts";

export interface FurnitureCatalogItem {
  readonly kind: FurnitureKind;
  readonly label: string;
  readonly sittable?: boolean;
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogItem[] = [
  { kind: "sofa", label: "Sofa", sittable: true },
  { kind: "armchair", label: "Chair", sittable: true },
  { kind: "beanbag", label: "Beanbag", sittable: true },
  { kind: "coffee_table", label: "Table" },
  { kind: "plant", label: "Monstera" },
  { kind: "bookshelf", label: "Shelf" },
  { kind: "espresso_bar", label: "Espresso" },
  { kind: "arcade", label: "Arcade" },
  { kind: "floor_lamp", label: "Arc Lamp" },
  { kind: "whiteboard", label: "Board" },
];

export function createFurnitureMesh(kind: FurnitureKind): THREE.Group {
  const loaded = cloneModel(`furniture/${kind}`, { cloneMaterials: true });
  if (loaded) {
    return loaded;
  }
  const placeholder = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.6, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.7 }),
  );
  box.position.y = 0.3;
  box.castShadow = true;
  box.receiveShadow = true;
  placeholder.add(box);
  return placeholder;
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
    const mesh = createFurnitureMesh(item.kind);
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
