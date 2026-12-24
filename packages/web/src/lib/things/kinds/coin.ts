import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { gripped } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { COIN } from "../thingSounds.ts";

const RADIUS = 0.042;
const THICK = 0.011;
const UPRIGHT: Vec = [Math.PI / 2, 0, 0];
const EDGE: Vec = [0, THICK / 2, RADIUS];
const STILL = new THREE.Matrix4();
const TAU = Math.PI * 2;
const rest = { roll: 0, lift: 0, motion: AT_REST };

export const coin: ThingSpec = {
  name: "Coin",
  model: "coin",
  afloat: CALM,
  isSolid: false,
  pieces: () => [{ asset: "coin", matrix: STILL }],
  paints: [0xf2b632, 0xe9a53a, 0xd8d9d6, 0xd98b52],
  halfLength: RADIUS,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, THICK / 2, 0], [RADIUS * 1.6, THICK, RADIUS * 1.6], 0.35, 0.5),
  carry: { type: "held", ...gripped([-0.17, 1.14, 0.36], UPRIGHT, EDGE), hands: [{ at: EDGE, palm: [0, 0, -1], fingers: null, fold: 0.35 }, null], gaze: 0.1, view: gripped([-0.13, -0.16, 0.42], UPRIGHT, EDGE) },
  use: { type: "throw", start: "Make a wish", speed: 5, loft: 0.9, aims: "pool", windUp: null },
  sound: (sounds, moment, loudness) => sounds.play(COIN, loudness * (moment === "knock" ? 1 : 0.6)),
};

export const carveCoin = () => ({
  coin: () => {
    const a = new Carver(1001, 0.03);
    a.lathe([[RADIUS - 0.002, 0], [RADIUS, 0.002], [RADIUS, THICK - 0.002], [RADIUS - 0.002, THICK], [RADIUS - 0.008, THICK], [RADIUS - 0.009, THICK - 0.0025], [0, THICK - 0.0025]], [0, 0, 0], 0xffffff, 22, { smooth: 30, paint: true });
    a.lathe([[0.016, 0], [0.016, 0.0025], [0, 0.0032]], [0, 0, THICK - 0.0025], 0xffffff, 5, { smooth: 10, paint: true });
    for (let i = 0; i < 10; i += 1) a.ball(0.0022, [Math.cos((i / 10) * TAU) * 0.027, Math.sin((i / 10) * TAU) * 0.027, THICK - 0.002], 0xffffff, 1, { paint: true });
    return a;
  },
});
