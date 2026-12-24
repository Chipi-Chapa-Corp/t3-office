import { gzipSync } from "node:zlib";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { bakeVenue } from "../../../../bake/bakeVenue.ts";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import { openParcel } from "../../world/parcel.ts";
import { VoxelShade } from "../../world/voxelShade.ts";
import type { VenuePack } from "../venue.ts";
import { MODELS } from "./models.ts";
import venue from "./venue.ts";

it("weighs", () => {
  const shaded = vi.spyOn(VoxelShade.prototype, "openness");
  const started = performance.now();
  const per = Object.entries(MODELS).map(([name, make]) => { shaded.mockClear(); make().build(); return [name, shaded.mock.calls.length] as const; }).filter(([, n]) => n > 900);
  shaded.mockClear();
  const bytes = bakeVenue(MODELS);
  const corners = shaded.mock.calls.length;
  shaded.mockRestore();
  const { kit, solids } = openParcel<VenuePack>(bytes.slice(0) as ArrayBuffer);
  const { pieces, moving } = (venue.furnish as () => ReturnType<typeof venue.furnish>)();
  const placed = [...pieces, ...Object.values(moving)];
  const drawn = new Map(kit.models.map((model) => [model.name, model]));
  console.info(`${(gzipSync(new Uint8Array(bytes)).length / 1024).toFixed(0)} kB gzip, ${(bytes.byteLength / 1024).toFixed(0)} kB, ${corners} shaded corners, ${Object.keys(solids).length} models, ${pieces.length} pieces, ${Object.keys(moving).length} moving, ${Math.round(performance.now() - started)} ms`, JSON.stringify(per), JSON.stringify(drawn.get("pit")).slice(0, 300));
  const known = new Set(placed.map(({ asset }) => asset));
  expect([...known].filter((asset) => !(asset in solids))).toEqual([]);
  console.info("unused", Object.keys(solids).filter((name) => !known.has(name)));
  const [w, d, h] = [5, 12, 4.2];
  console.info([...new Set(placed.flatMap(({ asset, at, turn = 0, scale = [1, 1, 1], pitch = 0, roll = 0 }) => {
    const { low, high } = drawn.get(asset)!;
    const spot = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, turn, roll, "YXZ")), new THREE.Vector3(...scale).multiplyScalar(KIT_UNIT));
    const { min, max } = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high)).applyMatrix4(spot);
    const beyond = { left: -w - min.x, right: max.x - w, back: -d - min.z, front: max.z, ceiling: max.y - h };
    return Object.entries(beyond).flatMap(([side, by]) => (by > 0.03 ? [`${asset} ${by.toFixed(3)} ${side}`] : []));
  }))].join("\n"));
}, 60000);
