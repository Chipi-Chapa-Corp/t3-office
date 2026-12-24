import * as THREE from "three";
import { decodeLook } from "@t3-office/protocol";
import { getMergedPbrMaterial } from "../models/modelShape.ts";
import { SIDES, STATURES, type Side, shapeBody } from "../people/anatomy.ts";
import { BONES, FIGURE_UNIT, Form } from "../people/form.ts";
import { makeShoes } from "../people/shoes.ts";
import { JANITOR_LOOK } from "../people/uniforms.ts";

const ROUGH = 0.8;
const ASKEW = { side: 1, turn: 0.34, ahead: 0.045 } as const;
const look = decodeLook(JANITOR_LOOK);

function createBoot(side: Side): THREE.Mesh {
  const body = shapeBody(look);
  const form = new Form(BONES);
  makeShoes(form, body, [side]);
  const { position, normal, tone, index } = form.build();
  const [positions, normals, colors, props]: [number[], number[], number[], number[]] = [[], [], [], []];
  const color = new THREE.Color();
  for (let i = 0; i < position.length; i += 4) {
    positions.push(...position.subarray(i, i + 3));
    normals.push(...normal.subarray(i, i + 3));
    color.setRGB(tone[i]! / 255, tone[i + 1]! / 255, tone[i + 2]! / 255, THREE.SRGBColorSpace);
    colors.push(color.r, color.g, color.b);
    props.push(ROUGH, 0);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, size] of [["position", positions.map((value) => (value * FIGURE_UNIT) / 32767), 3], ["normal", normals.map((value) => value / 127), 3], ["color", colors, 3], ["aMatProps", props, 2]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  const [x] = body.joint(side < 0 ? "leftAnkle" : "rightAnkle");
  geometry.setIndex(Array.from(index)).translate(-x, 0, 0);
  const boot = new THREE.Mesh(geometry, getMergedPbrMaterial(THREE.FrontSide, false));
  boot.position.x = x;
  boot.castShadow = true;
  boot.receiveShadow = true;
  return boot;
}

export class Boots {
  readonly root = new THREE.Group();
  readonly #pair = SIDES.map(createBoot);

  constructor() {
    this.root.scale.setScalar(STATURES[look.height]);
    this.root.add(...this.#pair);
  }

  stand(at: THREE.Vector3, ahead: number, nudged: number): void {
    this.root.position.set(at.x, 0, at.z + ahead);
    const loose = this.#pair[SIDES.indexOf(ASKEW.side)]!;
    loose.rotation.y = ASKEW.turn * nudged;
    loose.position.z = ASKEW.ahead * nudged;
  }
}
