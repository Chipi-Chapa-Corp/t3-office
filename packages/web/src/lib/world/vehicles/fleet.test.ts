import * as THREE from "three";
import { beforeAll, expect, it } from "vitest";
import { Cutaway, WHOLE } from "../cutaway.ts";
import { joinKits, packModel } from "../kitFormat.ts";
import { Kit, KitMesh } from "../kitMesh.ts";
import { WORKSHOPS } from "../workshop.ts";
import { DRIVER, GROUND, TRAM, TRAM_COACHES } from "./catalog.ts";
import { Fleet, type Ride } from "./fleet.ts";

const EYE = new THREE.Vector3(0, 2.2, 7);
const VANISHED = WHOLE.unit * (1 + WHOLE.steps);

let kit: Kit;
beforeAll(() => {
  kit = new Kit(joinKits(WORKSHOPS.fleet().map(([name, model]) => packModel(name, model))));
}, 60_000);

function statesOf(fleet: Fleet): Map<string, number> {
  const names = new Map(kit.names.map((name) => [kit.idOf(name)!, name]));
  const paint = new THREE.Vector4();
  const states = new Map<string, number>();
  fleet.root.traverse((mesh) => {
    if (!(mesh instanceof KitMesh)) return;
    for (let i = 0; i < mesh.instanceCount; i += 1) if (mesh.getVisibleAt(i)) states.set(names.get(mesh.getGeometryIdAt(i))!, mesh.getColorAt(i, paint).w - 1);
  });
  return states;
}

it.each([[TRAM, TRAM_COACHES[0]!.crew], ["car_wagon", `car_wagon${DRIVER}`]])("takes glass, crew and wheels along when %s gives way to the view, and leaves its shade on the road", (asset, crew) => {
  const ride: Ride = { asset, crew, isAway: false, x: 0, y: 0, z: 4, yaw: Math.PI / 2, pitch: 0, roll: 0, lights: 0, tint: 0xffffff, steer: 0, travelled: 0, doors: 0 };
  const fleet = new Fleet(kit, [ride], []);
  new Cutaway().update(EYE, new THREE.Vector3(), false, null, [], "onFoot", 1);
  fleet.draw([ride], EYE, 1);
  const states = statesOf(fleet);
  expect(states.get(GROUND)).toBe(0);
  states.delete(GROUND);
  expect(states.size).toBeGreaterThan(3);
  expect([...states].filter(([, state]) => state !== VANISHED)).toEqual([]);
});
