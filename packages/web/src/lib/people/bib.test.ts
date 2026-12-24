import { LOOK_OPTIONS, type Look, lookOfIdentity } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it } from "vitest";
import { type Body, shapeBody, steps } from "./anatomy.ts";
import { makeBottom } from "./bottoms.ts";
import { makeCoat } from "./coats.ts";
import { BONES, FIGURE_UNIT, Form } from "./form.ts";
import { hasBib } from "./tailor.ts";
import { makeTop } from "./tops.ts";

const CLEAR = 0.002;
const BARE: Partial<Look> = { outer: "none", scarf: "none", bag: "none", headphones: "none", pin: "none", hat: "none", sleeves: "down", cuffs: "down", print: "none" };
const caster = new THREE.Raycaster();
const chest = new THREE.Box3(new THREE.Vector3(-0.09, 0.96, 0), new THREE.Vector3(0.09, 1.115, 1));
const inwards = new THREE.Vector3(0, 0, -1);
const cloth = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

function sew(body: Body, ...makers: readonly ((form: Form, body: Body) => void)[]): THREE.Mesh {
  const form = new Form(BONES);
  for (const make of makers) make(form, body);
  const { position, index } = form.build();
  const spots = Array.from({ length: (position.length / 4) * 3 }, (_, i) => (position[Math.floor(i / 3) * 4 + (i % 3)]! / 32767) * FIGURE_UNIT);
  const corner = (at: number) => new THREE.Vector3().fromArray(spots, index[at]! * 3);
  const onTheChest = Array.from(index).filter((_, at) => {
    const first = at - (at % 3);
    return chest.intersectsBox(new THREE.Box3().setFromPoints([corner(first), corner(first + 1), corner(first + 2)]));
  });
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(spots, 3)).setIndex(onTheChest);
  return new THREE.Mesh(geometry, cloth);
}

function closest(over: THREE.Mesh, under: THREE.Mesh): number {
  const gaps = steps(chest.min.x, chest.max.x, 12).flatMap((x) =>
    steps(chest.min.y, chest.max.y, 14).map((height) => {
      caster.set(new THREE.Vector3(x, height, 1), inwards);
      return caster.intersectObject(under)[0]!.distance - caster.intersectObject(over)[0]!.distance;
    }),
  );
  return Math.min(...gaps);
}

const OUTFITS = LOOK_OPTIONS.top.flatMap((top) => (["chinos", "overalls"] as const).map((bottom) => ({ top, bottom })));

it.each(OUTFITS)("nothing shows through the bib of an apron: $top and $bottom under it", (outfit) => {
  for (const build of LOOK_OPTIONS.build) {
    const body = shapeBody({ ...lookOfIdentity("model"), ...BARE, ...outfit, build, outer: "apron" });
    expect(closest(sew(body, makeCoat), sew(body, makeTop, makeBottom)), build).toBeGreaterThan(CLEAR);
  }
});

it.each(LOOK_OPTIONS.top.filter((top) => hasBib({ top, bottom: "overalls" } as Look)))("nothing shows through the bib of overalls: %s under it", (top) => {
  for (const build of LOOK_OPTIONS.build) {
    const body = shapeBody({ ...lookOfIdentity("model"), ...BARE, top, bottom: "overalls", build });
    expect(closest(sew(body, makeBottom), sew(body, makeTop)), build).toBeGreaterThan(CLEAR);
  }
});
