import * as THREE from "three";

export interface LampSpot {
  readonly zoneId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const UNLIT = new THREE.Color(0x2a1c0c);
const LIT = new THREE.Color(0xffa21f);
const SIZE = 1.5;
const MIDDLE = 0.07;
const TOUCH = 0.13;
const FOOT = [
  [0, 0],
  [0.06, 0],
  [0.062, 0.006],
  [0.058, 0.018],
  [0.047, 0.022],
  [0.045, 0.03],
  [0, 0.03],
] as const;
const GLASS = [
  [0.041, 0.028],
  [0.043, 0.04],
  [0.039, 0.044],
  [0.043, 0.049],
  [0.042, 0.064],
  [0.036, 0.08],
  [0.024, 0.091],
  [0.01, 0.096],
  [0, 0.097],
] as const;

function turnOnLathe(outline: readonly (readonly [number, number])[]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(outline.map(([radius, y]) => new THREE.Vector2(radius * SIZE, y * SIZE)), 14);
}

const FOOT_GEOMETRY = turnOnLathe(FOOT);
const GLASS_GEOMETRY = turnOnLathe(GLASS);
const place = new THREE.Matrix4();
const middle = new THREE.Vector3();

function setOut(geometry: THREE.BufferGeometry, material: THREE.Material, spots: readonly LampSpot[]): THREE.InstancedMesh {
  const lamps = new THREE.InstancedMesh(geometry, material, spots.length);
  lamps.userData.sharedGeometry = true;
  lamps.userData.sharedMaterial = true;
  lamps.matrixAutoUpdate = false;
  for (const [i, { x, y, z }] of spots.entries()) lamps.setMatrixAt(i, place.makeTranslation(x, y, z));
  lamps.computeBoundingSphere();
  return lamps;
}

export class DeskLamps {
  readonly root = new THREE.Group();
  readonly spots: readonly LampSpot[];
  readonly #glass: THREE.InstancedMesh | null = null;
  #lit = "";

  constructor(spots: readonly LampSpot[], footMaterial: THREE.Material, glassMaterial: THREE.Material) {
    this.spots = spots;
    if (spots.length === 0) return;
    this.#glass = setOut(GLASS_GEOMETRY, glassMaterial, spots);
    for (let i = 0; i < spots.length; i += 1) this.#glass.setColorAt(i, UNLIT);
    this.root.add(setOut(FOOT_GEOMETRY, footMaterial, spots), this.#glass);
  }

  findOn(ray: THREE.Ray): string | null {
    const spot = this.spots.find(({ x, y, z }) => ray.distanceSqToPoint(middle.set(x, y + MIDDLE, z)) < TOUCH ** 2);
    return spot?.zoneId ?? null;
  }

  light(zoneIds: ReadonlySet<string>): void {
    const lit = [...zoneIds].join();
    if (lit === this.#lit || !this.#glass) return;
    this.#lit = lit;
    for (const [i, { zoneId }] of this.spots.entries()) this.#glass.setColorAt(i, zoneIds.has(zoneId) ? LIT : UNLIT);
    this.#glass.instanceColor!.needsUpdate = true;
  }
}
