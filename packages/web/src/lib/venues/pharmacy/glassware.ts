import * as THREE from "three";
import { shopGlass } from "../../world/glass.ts";
import type { Fixture } from "../../world/kitBatch.ts";
import type { Vec } from "../../world/sculptor.ts";
import { FLASK_AT } from "./placing.ts";
import { FLASK } from "./sizes.ts";

const SIDES = 40;
const { radius, foot, tall } = FLASK;
const WALL = [[radius - 0.012, 0.004], [radius, 0.014], [radius, tall], [radius * 0.97, tall + 0.022], [radius * 0.84, tall + 0.047], [radius * 0.62, tall + 0.068], [0.042, tall + 0.084], [0.032, tall + 0.1], [0.031, tall + 0.126]] as const;

function blow(shape: THREE.BufferGeometry): Fixture {
  const root = new THREE.Mesh(shape, shopGlass);
  root.userData.sharedMaterial = true;
  return { root, dispose: () => shape.dispose() };
}

export function blowFlask(at: Vec = FLASK_AT, size = 1): Fixture {
  const flask = blow(new THREE.LatheGeometry(WALL.map(([reach, up]) => new THREE.Vector2(reach, foot + up)), SIDES));
  flask.root.position.set(...at);
  flask.root.scale.setScalar(size);
  return flask;
}

export const blowBubble = (radius: number): Fixture => blow(new THREE.SphereGeometry(radius, SIDES, SIDES / 2));
