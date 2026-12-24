import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp } from "../poses.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { PAPER } from "../thingSounds.ts";

const BAR = 0.13;
const THICK = 0.011;
const STILL = new THREE.Matrix4();
const onTheBar = (side: number) => clasp([side * BAR * 0.6, 0, 0], THICK + 0.002, [0, 1, -0.4], [0, -0.2, 1]);
const rest = { roll: 0, lift: 0.03, motion: AT_REST };

export const KNOT: Vec = [0, 0, 0.06];
export const ROPE_LENGTH = 4.2;

export function otherEndOf(id: string): string | null {
  const [, name, nth] = /^(tug_rope:.+-)(\d+)$/.exec(id) ?? [];
  return name && Number(nth) % 2 === 1 ? `${name}${Number(nth) + 1}` : null;
}

export const tugRope: ThingSpec = {
  name: "End of the rope",
  model: "tug_rope",
  afloat: CALM,
  isSolid: false,
  pieces: () => [{ asset: "tug_rope", matrix: STILL }],
  paints: [0xe2483d, 0x4a7fd0],
  halfLength: BAR,
  rests: { put: rest, fallen: [rest, ...onItsSide(BAR)] },
  body: boxBody([0, 0, 0], [BAR * 2, THICK * 2, THICK * 2], 0.1, 0.8),
  carry: { type: "held", at: [0, 1.02, 0.42], turn: [0, 0, 0], hands: [onTheBar(-1), onTheBar(1)], gaze: 0, view: { at: [0, -0.4, 0.5], turn: [0, 0, 0] } },
  use: { type: "tug", start: "Heave!", seconds: 0.32 },
  sound: (sounds, _moment, loudness) => sounds.play(PAPER, loudness * 0.6),
};

export const carveTugRope = () => ({
  tug_rope: () => {
    const a = new Carver(1141, 0);
    const across: Vec = [0, Math.PI / 2, 0];
    a.cylinder(THICK, BAR * 2, [-BAR, 0, 0], 0xb98450, 0.004, 10, { turn: across });
    for (const side of [-1, 1]) a.cylinder(THICK * 1.25, 0.03, [side * BAR - (side > 0 ? 0.03 : 0), 0, 0], 0xffffff, 0.003, 10, { turn: across, paint: true });
    a.ring(0.026, 0.011, [0, 0, 0], 0xe9d3a4, 12, 6, across);
    a.tube([[0, -0.02, 0], [0, -KNOT[2], 0]], 0.017, 0xe9d3a4, 7);
    return a;
  },
  "tug_rope#strand": () => {
    const a = new Carver(1142, 0);
    a.tube([[0, 0, 0], [0, -1, 0]], 0.014, 0xe9d3a4, 6);
    return a;
  },
  "tug_rope#flag": () => {
    const a = new Carver(1143, 0);
    a.ball(0.034, [0, 0, 0], 0xf7b733, 1);
    for (const lean of [-0.35, 0.3]) a.at([0, 0, 0], [0, lean, 0], () => a.box([0.055, 0.006, 0.17], [0, 0, -0.1], 0xf7b733, 0.002));
    return a;
  },
});
