import { SPRAY_PAINT_COLORS } from "@t3-office/protocol";
import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { clasp } from "../poses.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const WHITE = 0xffffff;
const STEEL = 0xc9cfd6;
export const CAN = { radius: 0.05, height: 0.22 } as const;
const STILL = new THREE.Matrix4();

const canOf = (name: string, hex: string): ThingSpec => ({
  name: `${name} paint`,
  model: "spray_can",
  isSolid: false,
  afloat: CALM,
  pieces: () => [{ asset: "spray_can", matrix: STILL }],
  paints: [Number.parseInt(hex.slice(1), 16)],
  halfLength: CAN.height / 2,
  rests: { put: { roll: 0, lift: 0, motion: AT_REST }, fallen: onItsSide(CAN.radius) },
  body: boxBody([0, CAN.height / 2, 0], [CAN.radius * 2, CAN.height, CAN.radius * 2], 0.3, 0.4),
  carry: { type: "held", at: [-0.24, 1.1, 0.36], turn: [0.12, 0, 0], hands: [clasp([0, 0.1, 0], CAN.radius, [-1, 0, -0.2], [0, 0, 1]), null], gaze: 0, view: { at: [-0.22, -0.36, 0.48], turn: [0.1, 0.2, 0] } },
  use: { type: "spray" },
  sound: (sounds, _moment, loudness) => sounds.cue("ballKnock", loudness * 0.4),
});

export const sprayCans = Object.fromEntries(SPRAY_PAINT_COLORS.map(({ id, name, hex }) => [`spray_${id}`, canOf(name, hex)]));

export const carveSprayCan = () => ({
  spray_can: () => {
    const a = new Carver(1401, 0);
    const [r, h] = [CAN.radius, CAN.height];
    a.lathe([[0, 0], [r - 0.004, 0], [r, 0.005], [r - 0.002, 0.01]], [0, 0, 0], STEEL, 16, { smooth: 40 });
    a.cylinder(r - 0.002, 0.145, [0, 0, 0.01], WHITE, 0.002, 16, { smooth: 60, paint: true });
    a.lathe([[r - 0.002, 0.155], [r, 0.16], [r - 0.006, 0.172], [0.022, 0.19], [0.018, 0.196], [0, 0.196]], [0, 0, 0], STEEL, 16, { smooth: 50 });
    a.cylinder(0.013, h - 0.196, [0, 0, 0.196], WHITE, 0.003, 10, { smooth: 60 });
    a.box([0.005, 0.004, 0.005], [0, -0.013, h - 0.008], 0x33343b);
    return a;
  },
});
