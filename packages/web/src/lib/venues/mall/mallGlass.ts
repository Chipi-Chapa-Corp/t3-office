import * as THREE from "three";
import { shopGlass } from "../../world/glass.ts";
import { HAND, soften } from "./escalator.ts";
import { DECK, ENTRANCE, ESCALATOR, ESCALATOR_RUN, ESCALATORS, LEVELS, LIFT, MALL, RAILING, VAULT, WELL } from "./mallPlan.ts";
import { railsAt } from "./mallTrim.ts";

type Corner = readonly [number, number, number];

export function layGlass(): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const [ab, ad, across] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const pane = (a: Corner, b: Corner, c: Corner, d: Corner) => {
    const first = position.length / 3;
    across.crossVectors(ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), ad.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
    for (const corner of [a, b, c, d]) {
      position.push(...corner);
      normal.push(across.x, across.y, across.z);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const upright = (x0: number, z0: number, x1: number, z1: number, low: number, high: number) => pane([x0, low, z0], [x1, low, z1], [x1, high, z1], [x0, high, z0]);
  for (const level of LEVELS) for (const { from, to } of railsAt(level)) upright(from[0], from[1], to[0], to[1], level * MALL.storey + 0.12, level * MALL.storey + RAILING - 0.05);
  const [half, rise] = [WELL.x1, VAULT.ridge - VAULT.spring];
  const arch = (share: number): readonly [number, number] => [-Math.cos(share * Math.PI) * half, VAULT.spring + Math.sin(share * Math.PI) * rise];
  const bays = Math.round(-WELL.z0 / VAULT.rib);
  for (let i = 0; i < bays; i += 1) {
    const [near, far] = [(WELL.z0 * i) / bays, (WELL.z0 * (i + 1)) / bays];
    for (let k = 0; k < 12; k += 1) {
      const [[ax, ay], [bx, by]] = [arch(k / 12), arch((k + 1) / 12)];
      pane([ax, ay, near], [bx, by, near], [bx, by, far], [ax, ay, far]);
    }
  }
  const gable = (z: number, base: number) => {
    upright(-half, z, half, z, base, VAULT.spring);
    for (let k = 1; k < 11; k += 1) {
      const [[ax, ay], [bx, by]] = [arch(k / 12), arch((k + 1) / 12)];
      pane([ax, VAULT.spring, z], [bx, VAULT.spring, z], [bx, by, z], [ax, ay, z]);
    }
  };
  gable(-0.12, ENTRANCE.h + 0.2);
  gable(WELL.z0 + 0.1, DECK + 2.5);
  for (const side of [-1, 1]) {
    upright(side * ENTRANCE.x1, -0.12, side * half, -0.12, 0.1, ENTRANCE.h);
    upright(side * 1.15, WELL.z0 + 0.1, side * half, WELL.z0 + 0.1, DECK, DECK + 2.45);
  }
  const { x0, x1, z0, z1 } = LIFT.car;
  const top = DECK + LIFT.height + 0.4;
  for (const x of [x0 - 0.1, x1 + 0.1]) upright(x, z0, x, z1, 0, top);
  upright(x0, z1 + 0.1, x1, z1 + 0.1, 0, top);
  for (const { from, x, foot, heading } of ESCALATORS) {
    for (const side of [-1, 1]) {
      const at = x + side * ((ESCALATOR.width + ESCALATOR.tread) / 4);
      const spots = [0, ESCALATOR.flat - 0.25, ESCALATOR.flat + 0.25, ESCALATOR_RUN - ESCALATOR.flat - 0.25, ESCALATOR_RUN - ESCALATOR.flat + 0.25, ESCALATOR_RUN];
      for (let i = 1; i < spots.length; i += 1) {
        const [a, b] = [spots[i - 1]!, spots[i]!];
        const [low, high] = [from * MALL.storey + soften(a), from * MALL.storey + soften(b)];
        const [za, zb] = [foot + heading * a, foot + heading * b];
        pane([at, low + 0.14, za], [at, high + 0.14, zb], [at, high + HAND, zb], [at, low + HAND, za]);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  return geometry.setIndex(index);
}

export function glazeMall(): THREE.Mesh {
  const mesh = new THREE.Mesh(layGlass(), shopGlass);
  mesh.userData.sharedMaterial = true;
  return mesh;
}
