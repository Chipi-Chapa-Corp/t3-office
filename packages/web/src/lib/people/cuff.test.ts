import { type Look, lookOfIdentity } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it } from "vitest";
import { fit } from "./testing/pokes.ts";

const PLAIN: Partial<Look> = { outer: "none", scarf: "none", bag: "none", headphones: "none", pin: "none", hat: "none", sleeves: "down", cuffs: "down", print: "none" };
const SLEEVES: readonly Partial<Look>[] = [{ top: "hoodie" }, { top: "knit" }, { top: "shirt" }, { top: "blazer" }, { top: "tee" }, { outer: "denim" }, { outer: "puffer" }, { outer: "raincoat" }];
const BENDS = [[1, 0], [-1, 0], [0, 0.7], [0, -0.7], [0.6, 0.6]] as const;
const AWAY = 0.6;
const TURNS = [0, 1, 2, 3, 4, 5].map((step) => (step * Math.PI) / 3);
const FEW = 0.01;
const SEEN = [-0.04, -0.028, -0.016, -0.004, 0.008, 0.02, 0.032, 0.044];

it.each(SLEEVES)("a bent wrist shows neither the cut edge of the arm nor the inside of the sleeve: %o", (sleeve) => {
  const { skeleton, findHoles } = fit({ ...lookOfIdentity("model"), ...PLAIN, ...sleeve });
  skeleton.leftArm.rotation.z = -Math.PI / 2;
  let holes = 0;
  for (const [forth, sideways] of BENDS) {
    skeleton.leftWrist.rotation.set(forth, 0, sideways);
    skeleton.root.updateMatrixWorld(true);
    const wrist = skeleton.leftWrist.getWorldPosition(new THREE.Vector3());
    const along = wrist.clone().sub(skeleton.leftElbow.getWorldPosition(new THREE.Vector3())).normalize();
    for (const turn of TURNS) {
      const aside = new THREE.Vector3(0, 1, 0).applyAxisAngle(along, turn);
      const eye = wrist.clone().addScaledVector(along, AWAY * 0.7).addScaledVector(aside, AWAY * 0.7);
      const across = along.clone().cross(aside);
      const spots = SEEN.flatMap((x) => SEEN.map((y) => wrist.clone().addScaledVector(across, x).addScaledVector(aside, y)));
      holes += findHoles(eye, spots).length;
    }
  }
  expect(holes / (BENDS.length * TURNS.length * SEEN.length ** 2)).toBeLessThan(FEW);
});
