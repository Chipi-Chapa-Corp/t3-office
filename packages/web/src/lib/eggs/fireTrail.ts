import * as THREE from "three";
import { markPassable } from "../physics/passable.ts";
import type { Spot } from "./egg.ts";

const TRACKS = 0.75;
const LONG = 15;
const STARTS = 1;
const FLAMES = 34;
const HEIGHT = { least: 0.22, more: 0.42 } as const;
const HALF = 0.11;
const BURNS = 9;
const CATCHES = 0.35;
const FLICKER = 23;
const [HOT, COOL] = [new THREE.Color(0xfff0a0), new THREE.Color(0xff5a14)];

function kindle(): THREE.BufferGeometry {
  const [position, color]: [number[], number[]] = [[], []];
  for (const side of [-TRACKS, TRACKS]) {
    for (let i = 0; i < FLAMES; i += 1) {
      const z = -STARTS - (LONG * (i + (side > 0 ? 0.5 : 0))) / FLAMES;
      const tall = HEIGHT.least + HEIGHT.more * Math.abs(Math.sin(i * 12.9898 + side * 4.1));
      const lean = Math.sin(i * 7.3 + side) * 0.09;
      for (const [dx, dz] of [[HALF, 0], [0, HALF]] as const) {
        position.push(side - dx, 0, z - dz, side + dx, 0, z + dz, side + lean, tall, z - 0.06);
        color.push(...HOT.toArray(), ...HOT.toArray(), ...COOL.toArray());
      }
    }
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(position, 3)).setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
}

export class FireTrail {
  readonly mesh = markPassable(new THREE.Mesh(kindle(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false })), "hologram");

  constructor() {
    this.mesh.visible = false;
  }

  burn(from: (Spot & { readonly rotY: number }) | null, since: number): void {
    this.mesh.visible = from !== null && since >= 0 && since < BURNS;
    if (!from || !this.mesh.visible) return;
    const left = 1 - since / BURNS;
    this.mesh.position.set(from.x, from.y, from.z);
    this.mesh.rotation.y = from.rotY;
    this.mesh.scale.set(1, Math.min(1, since / CATCHES) * left * (1 + Math.sin(since * FLICKER) * 0.18), 1);
    this.mesh.material.opacity = Math.min(1, left * 2);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
