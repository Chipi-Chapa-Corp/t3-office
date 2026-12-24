import * as THREE from "three";

const STREAKS = 900;
const AROUND = 34;
const HEIGHT = 13;
const FALLS = 22;
const DRIFTS = { x: -3, z: 1.2 } as const;
const STREAK = [0.08, 0.68, -0.04] as const;
const DRIPS = 160;
const DRIPS_A_CANOPY = 16;
const DRIP_EVERY = 0.9;
const DRIP_LENGTH = 0.13;
const DRIPS_WITHIN = 26;
const GRAVITY = 9.8;
const FAINTEST = 0.02;
const OPACITY = 0.5;

export interface Canopy {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly rim: number;
  readonly floor: number;
}

export interface Shower {
  readonly rain: number;
  readonly seconds: number;
  readonly dt: number;
  readonly center: { readonly x: number; readonly z: number };
  readonly canopies: readonly Canopy[];
  readonly isCovered: (x: number, y: number, z: number) => boolean;
}

export const isUnder = ({ x, z, radius, rim }: Canopy, px: number, py: number, pz: number): boolean => py < rim && Math.hypot(px - x, pz - z) < radius;

export class Rainfall {
  readonly root: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  readonly #ends = new THREE.BufferAttribute(new Float32Array((STREAKS + DRIPS) * 6), 3).setUsage(THREE.DynamicDrawUsage);
  readonly #drops = Array.from({ length: STREAKS }, () => ({ x: (Math.random() - 0.5) * AROUND, y: Math.random() * HEIGHT, z: (Math.random() - 0.5) * AROUND }));

  constructor() {
    this.root = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", this.#ends), new THREE.LineBasicMaterial({ color: 0xd8e6f5, transparent: true, depthWrite: false }));
    this.root.frustumCulled = false;
    this.root.visible = false;
  }

  fall(shower: Shower): void {
    this.root.visible = shower.rain > FAINTEST;
    if (!this.root.visible) return;
    this.root.material.opacity = shower.rain * OPACITY;
    const shown = this.#drip(shower, this.#streak(shower));
    this.root.geometry.setDrawRange(0, shown * 2);
    this.#ends.needsUpdate = true;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.root.material.dispose();
  }

  #streak({ dt, center, canopies, isCovered }: Shower): number {
    let shown = 0;
    for (const drop of this.#drops) {
      drop.x += DRIFTS.x * dt;
      drop.y -= FALLS * dt;
      drop.z += DRIFTS.z * dt;
      if (drop.y < 0) {
        drop.x = (Math.random() - 0.5) * AROUND;
        drop.y += HEIGHT;
        drop.z = (Math.random() - 0.5) * AROUND;
      }
      const [x, z] = [center.x + drop.x, center.z + drop.z];
      if (isCovered(x, drop.y, z) || canopies.some((canopy) => isUnder(canopy, x, drop.y, z))) continue;
      this.#draw(shown, x, drop.y, z, STREAK);
      shown += 1;
    }
    return shown;
  }

  #drip({ rain, seconds, center, canopies }: Shower, from: number): number {
    let shown = from;
    for (const { x, z, radius, rim, floor } of canopies) {
      if (Math.hypot(x - center.x, z - center.z) > DRIPS_WITHIN) continue;
      for (let i = 0; i < DRIPS_A_CANOPY * rain && shown < from + DRIPS; i += 1) {
        const fallen = (((seconds / DRIP_EVERY + i * 0.618) % 1) * DRIP_EVERY) ** 2 * (GRAVITY / 2);
        if (rim - fallen < floor) continue;
        const angle = (i / DRIPS_A_CANOPY) * Math.PI * 2;
        this.#draw(shown, x + Math.cos(angle) * radius, rim - fallen, z + Math.sin(angle) * radius, [0, DRIP_LENGTH, 0]);
        shown += 1;
      }
    }
    return shown;
  }

  #draw(index: number, x: number, y: number, z: number, [dx, dy, dz]: readonly [number, number, number]): void {
    this.#ends.setXYZ(index * 2, x, y, z);
    this.#ends.setXYZ(index * 2 + 1, x + dx, y + dy, z + dz);
  }
}
