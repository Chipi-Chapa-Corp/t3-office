import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { SLOSH, SPLASH } from "../thingSounds.ts";

const RADIUS = 0.062;
const WOBBLE = 0.14;
const palm = clasp([0, 0, 0], RADIUS, [-0.4, -0.75, -0.5]);
const rest = { roll: 0, lift: RADIUS, motion: AT_REST };

export const waterBalloon: ThingSpec = {
  name: "Water balloon",
  model: "water_balloon",
  afloat: CALM,
  isSolid: false,
  pieces: ({ swing: [side, ahead] }) => {
    const squeezed = Math.min(1, Math.hypot(side, ahead)) * WOBBLE;
    return [{ asset: "water_balloon", matrix: new THREE.Matrix4().makeScale(1 + squeezed, 1 - squeezed, 1 + squeezed) }];
  },
  paints: [0x2f9fe0, 0xe2483d, 0xf7b733, 0x46b36b, 0xf07fa5, 0x8c6fd6],
  halfLength: RADIUS,
  rests: { put: rest, fallen: [rest] },
  body: { type: "fragile", radius: RADIUS },
  carry: { type: "held", at: [-0.24, 1.14, 0.34], turn: [0, 0, 0], hands: [palm, null], gaze: 0, view: { at: [-0.2, -0.22, 0.46], turn: [0.2, 0, 0] } },
  use: { type: "throw", start: "Splash!", speed: 10, loft: 0.9, aims: "people", windUp: null },
  sound: (sounds, moment, loudness) => (moment === "vanish" ? sounds.play(SPLASH, loudness) : sounds.play(SLOSH, loudness)),
};

export const carveWaterBalloon = () => ({
  water_balloon: () => {
    const a = new Carver(1031, 0.05);
    a.lathe([[0, -0.062], [0.03, -0.057], [0.054, -0.036], [0.063, -0.006], [0.055, 0.026], [0.034, 0.05], [0.014, 0.066], [0.006, 0.076]], [0, 0, 0], 0xffffff, 16, { smooth: 80, paint: true });
    a.lathe([[0.006, 0.073], [0.0085, 0.076], [0.006, 0.08], [0.015, 0.09], [0.0135, 0.092], [0, 0.082]], [0, 0, 0], 0xffffff, 10, { smooth: 40, paint: true });
    a.ball(0.011, [-0.027, -0.034, 0.024], 0xffffff, 1, { stretch: [1, 0.5, 1.5] });
    return a;
  },
});
