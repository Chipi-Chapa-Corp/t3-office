import { gzipSync } from "node:zlib";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { bakeVenue } from "../../../../bake/bakeVenue.ts";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import { openParcel } from "../../world/parcel.ts";
import { VoxelShade } from "../../world/voxelShade.ts";
import type { Piece, VenuePack } from "../venue.ts";
import { ANSWERS, MODELS } from "./models.ts";
import venue from "./venue.ts";

it("weighs", () => {
  const shaded = vi.spyOn(VoxelShade.prototype, "openness");
  const weights = Object.entries(MODELS).map(([name, make]) => {
    shaded.mockClear();
    return [name, make().build().position.length / 3] as const;
  }).toSorted(([, one], [, other]) => other - one).slice(0, 60);
  shaded.mockClear();
  const bytes = bakeVenue(MODELS);
  const corners = shaded.mock.calls.length;
  shaded.mockRestore();
  const { kit, solids } = openParcel<VenuePack>(bytes);
  const { pieces, moving } = venue.furnish();
  const placed: Piece[] = [...pieces, ...Object.values<Piece>(moving)];
  console.info(`WEIGHT ${(gzipSync(new Uint8Array(bytes)).length / 1024).toFixed(0)} kB gzip, ${corners} shaded corners, ${Object.keys(solids).length} models, ${pieces.length} pieces, ${Object.keys(moving).length} moving`, JSON.stringify(weights));
  const known = new Set(placed.map(({ asset }) => asset));
  console.info("WEIGHT unknown", [...known].filter((asset) => !(asset in solids)).join(), "unused", Object.keys(solids).filter((name) => !known.has(name)).join(), "unanswered", Object.keys(MODELS).filter((name) => !(name in ANSWERS)).join(), "answered for nothing", Object.keys(ANSWERS).filter((name) => !(name in MODELS)).join());
  const outside = placed.flatMap(({ asset, at, turn = 0, scale = [1, 1, 1], pitch = 0, roll = 0 }) => {
    const { low, high } = kit.models.find(({ name }) => name === asset)!;
    const spot = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, turn, roll, "YXZ")), new THREE.Vector3(...scale).multiplyScalar(KIT_UNIT));
    const { min, max } = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high)).applyMatrix4(spot);
    const beyond = { left: -5 - min.x, right: max.x - 5, back: -12 - min.z, front: max.z, ceiling: max.y - 4.2, floor: -min.y };
    return Object.entries(beyond).flatMap(([side, by]) => (by > 0.03 ? [`${asset} ${by.toFixed(3)} ${side}`] : []));
  });
  console.info("WEIGHT outside", [...new Set(outside)].join("; "));
  expect(corners).toBeGreaterThan(0);
}, 60_000);
