import * as THREE from "three";

const TOUCHING_HEIGHT = 0.015;

export interface FootReport {
  readonly worstSlip: number;
  readonly worstAtSec: number;
  readonly slidPerMetre: number;
  readonly deepest: number;
  readonly restingGap: number;
}

export function createFootProbe(root: THREE.Object3D, footNames: readonly string[]) {
  const feet = footNames.map((name) => {
    const vertices: Array<{ readonly mesh: THREE.Mesh; readonly local: THREE.Vector3 }> = [];
    root.getObjectByName(name)!.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || object.userData.isInkOutline === true) return;
      const position = object.geometry.getAttribute("position");
      for (let i = 0; i < position.count; i += 1) {
        vertices.push({ mesh: object, local: new THREE.Vector3().fromBufferAttribute(position, i) });
      }
    });
    return { vertices, previous: vertices.map(() => new THREE.Vector3(0, Infinity, 0)) };
  });
  const point = new THREE.Vector3();
  let worstSlip = 0;
  let worstAtSec = 0;
  let slid = 0;
  let walked = 0;
  let deepest = 0;
  let restingGap = 0;
  const lastRoot = root.position.clone();

  return {
    sample(timeSec: number, isStanding: boolean) {
      root.updateMatrixWorld(true);
      walked += Math.hypot(root.position.x - lastRoot.x, root.position.z - lastRoot.z);
      lastRoot.copy(root.position);
      for (const { vertices, previous } of feet) {
        let touching = 0;
        let moved = 0;
        let lowest = Infinity;
        vertices.forEach(({ mesh, local }, i) => {
          point.copy(local).applyMatrix4(mesh.matrixWorld);
          point.y -= root.position.y;
          lowest = Math.min(lowest, point.y);
          if (point.y < TOUCHING_HEIGHT && previous[i]!.y < TOUCHING_HEIGHT) {
            touching += 1;
            moved += Math.hypot(point.x - previous[i]!.x, point.z - previous[i]!.z);
          }
          previous[i]!.copy(point);
        });
        deepest = Math.min(deepest, lowest);
        if (isStanding) restingGap = Math.max(restingGap, lowest);
        if (touching === 0) continue;
        if (moved / touching > worstSlip) {
          worstSlip = moved / touching;
          worstAtSec = timeSec;
        }
        slid += moved / touching;
      }
    },
    report(): FootReport {
      return { worstSlip, worstAtSec, slidPerMetre: slid / walked, deepest, restingGap };
    },
  };
}
