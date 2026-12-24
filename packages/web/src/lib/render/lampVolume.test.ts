import * as THREE from "three";
import { expect, it } from "vitest";
import type { SceneRenderer } from "./gl/sceneRenderer.ts";
import { type Lamp, LampVolume } from "./lampVolume.ts";

const DESK_LAMP: Lamp = { x: 3, y: 1.2, z: -2, color: 0xffd296, reach: 6, decay: 1.3, strength: 2 };

function watchPaints() {
  const drawn: number[] = [];
  const renderer = {
    setRenderTarget() {},
    clear() {},
    render: ({ geometry }: THREE.Mesh<THREE.InstancedBufferGeometry>) => void drawn.push(geometry.instanceCount),
  } as unknown as SceneRenderer;
  const volume = new LampVolume();
  return (lamps: readonly Lamp[], focus = new THREE.Vector3()) => {
    drawn.length = 0;
    volume.darken();
    for (const lamp of lamps) volume.shine(lamp);
    volume.paint(renderer, focus);
    return drawn;
  };
}

it("paints a lamp once and rests until something changes", () => {
  const paint = watchPaints();
  const first = paint([DESK_LAMP]).length;
  expect(first).toBeGreaterThan(0);
  paint([DESK_LAMP]);
  expect(paint([DESK_LAMP])).toHaveLength(0);
  expect(paint([{ ...DESK_LAMP, strength: 1 }])).toHaveLength(first);
});

it("draws hundreds of lamps in as many passes as one", () => {
  const street = Array.from({ length: 200 }, (_, i) => ({ ...DESK_LAMP, x: i }));
  const passes = watchPaints()([DESK_LAMP]).length;
  const drawn = watchPaints()(street);
  expect(drawn).toHaveLength(passes);
  expect(new Set(drawn)).toEqual(new Set([200]));
});

it("follows the visitor, but not every step", () => {
  const paint = watchPaints();
  paint([DESK_LAMP]);
  paint([DESK_LAMP]);
  expect(paint([DESK_LAMP], new THREE.Vector3(0.4, 0, 0))).toHaveLength(0);
  expect(paint([DESK_LAMP], new THREE.Vector3(6, 0, 0)).length).toBeGreaterThan(0);
});
