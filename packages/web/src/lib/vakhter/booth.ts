import * as THREE from "three";
import { getVakhterBoothRect, type Rect, type VakhterPhase, type VakhterStatus } from "@t3-office/protocol";
import { toWorldX, toWorldZ } from "../office3dBuilder.ts";
import { BEACON, BOOTH, PHONE, SCREEN } from "../world/vakhterPlan.ts";
import { DutyScreen } from "./dutyScreen.ts";
import { buildHandset } from "./handset.ts";

export interface BoothLight {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
  readonly reach: number;
  readonly decay: number;
  readonly strength: number;
}

const PHASES: Readonly<Record<VakhterPhase, { readonly color: number; readonly glow: number; readonly swing: number; readonly pace: number; readonly rings: number }>> = {
  offline: { color: 0x64748b, glow: 0.15, swing: 0, pace: 0, rings: 0 },
  idle: { color: 0x34d399, glow: 0.7, swing: 0.25, pace: 2.2, rings: 0 },
  listening: { color: 0x22d3ee, glow: 1.5, swing: 0.55, pace: 7.5, rings: 0.95 },
  thinking: { color: 0x3b82f6, glow: 1.65, swing: 0.6, pace: 10, rings: 1.15 },
  speaking: { color: 0x10b981, glow: 1.75, swing: 0.5, pace: 12, rings: 1.55 },
  error: { color: 0xef4444, glow: 0.95, swing: 0.95, pace: 18, rings: 0 },
};
const WARM = 0xffdfb2;
const RINGS = 3;

export class VakhterBooth {
  readonly root = new THREE.Group();
  readonly handset = buildHandset();
  readonly cradle = new THREE.Vector3(PHONE.x, BOOTH.desk + PHONE.cradle, -PHONE.y);
  readonly hitMeshes: readonly THREE.Mesh[];
  readonly worldX: number;
  readonly worldZ: number;
  readonly #screen = new DutyScreen();
  readonly #beacon = new THREE.Mesh(new THREE.SphereGeometry(0.068, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.15 }));
  readonly #glass = new THREE.MeshPhysicalMaterial({ color: 0xdcf2ff, transparent: true, opacity: 0.16, roughness: 0.1, metalness: 0.04, depthWrite: false });
  readonly #wave = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
  readonly #rings: readonly THREE.Mesh[];

  constructor(readonly rect: Rect) {
    this.worldX = toWorldX(rect.x + rect.w / 2);
    this.worldZ = toWorldZ(rect.y + rect.h / 2);
    this.root.position.set(this.worldX, 0, this.worldZ);
    const { width, depth, top, rail } = BOOTH;
    const reach = [new THREE.BoxGeometry(width, rail, depth).translate(0, rail / 2, 0), new THREE.BoxGeometry(0.5, 0.5, 0.4).translate(0, 1.7, -0.08)].map((geometry) => new THREE.Mesh(geometry));
    for (const mesh of reach) mesh.visible = false;
    this.#beacon.position.set(BEACON.x, BEACON.up, -BEACON.y);
    this.hitMeshes = [...reach, this.#beacon];
    const pane = new THREE.BoxGeometry(0.012, rail - top - 0.01, depth - 0.34).translate(0, (rail + top) / 2, -0.1);
    const panes = [-1, 1].map((side) => {
      const mesh = new THREE.Mesh(pane, this.#glass);
      mesh.position.x = side * (width / 2 - 0.045);
      return mesh;
    });
    const ring = new THREE.RingGeometry(0.22, 0.265, 32);
    this.#rings = Array.from({ length: RINGS }, () => new THREE.Mesh(ring, this.#wave));
    this.#screen.mesh.position.set(SCREEN.x + Math.sin(SCREEN.turn) * 0.004, SCREEN.up, -SCREEN.y + Math.cos(SCREEN.turn) * 0.004);
    this.#screen.mesh.rotation.y = SCREEN.turn;
    this.handset.position.copy(this.cradle);
    this.root.add(...reach, this.#beacon, ...panes, this.#screen.mesh, this.handset, ...this.#rings);
    this.root.updateMatrixWorld(true);
  }

  update(status: VakhterStatus, seconds: number): void {
    const { color, glow, swing, pace, rings } = PHASES[status.phase];
    const { material } = this.#beacon;
    material.color.setHex(color);
    material.emissive.setHex(color);
    material.emissiveIntensity = glow + Math.sin(seconds * pace) * swing;
    this.#wave.color.setHex(color);
    this.#screen.show(status, color, seconds);
    this.#rings.forEach((ring, i) => {
      ring.visible = rings > 0;
      if (rings > 0) this.#spread(ring, status.phase, (seconds * rings + i / RINGS) % 1);
    });
  }

  lights({ phase }: VakhterStatus, seconds: number): readonly BoothLight[] {
    const isBusy = phase !== "offline" && phase !== "idle";
    const strength = isBusy ? 1.5 + Math.sin(seconds * 8) * 0.3 : phase === "idle" ? 0.95 : 0.8;
    return [
      { x: this.worldX + 0.2, y: 2.05, z: this.worldZ + BOOTH.depth * 0.45, color: isBusy ? PHASES[phase].color : WARM, reach: 6.5, decay: 1.6, strength },
      { x: this.worldX + 0.86, y: BOOTH.top + 0.2, z: this.worldZ + 0.8, color: WARM, reach: 1.5, decay: 1.6, strength: 0.4 },
    ];
  }

  dispose(): void {
    this.#screen.dispose();
    this.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      (object.geometry as THREE.BufferGeometry).dispose();
      (object.material as THREE.Material).dispose();
    });
  }

  #spread(ring: THREE.Mesh, phase: VakhterPhase, cycle: number): void {
    if (phase === "thinking") {
      ring.rotation.set(-Math.PI / 2, 0, 0);
      ring.position.set(BEACON.x, BEACON.up + 0.1 + cycle * 0.85, -BEACON.y);
      ring.scale.setScalar(0.55 + cycle * 2.1);
    } else {
      const out = phase === "speaking" ? cycle : 1 - cycle;
      ring.rotation.set(0, 0, 0);
      ring.position.set(0, BOOTH.top + 0.36, BOOTH.depth / 2 + 0.16 + out * 0.8);
      ring.scale.setScalar(0.42 + out * 2);
    }
    ring.updateMatrixWorld(true);
  }
}

export function buildVakhterBooth(hallwayRect: Rect, previous?: VakhterBooth): VakhterBooth {
  const rect = getVakhterBoothRect(hallwayRect);
  return previous && previous.rect.x === rect.x && previous.rect.y === rect.y ? previous : new VakhterBooth(rect);
}
