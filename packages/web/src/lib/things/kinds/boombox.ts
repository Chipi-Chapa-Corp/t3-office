import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { BOOMBOX_TUNES } from "../../boombox/tunes.ts";
import { boxBody } from "../spots.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type Hold, type ThingSpec } from "../thing.ts";
import { CASSETTE } from "../thingSounds.ts";

const WIDTH = 0.5;
const HEIGHT = 0.25;
const DEPTH = 0.13;
const FRONT = -DEPTH / 2;
const SPEAKER = { aside: 0.155, up: 0.1, radius: 0.078 } as const;
const HANDLE: Vec = [0, HEIGHT + 0.07, 0];
const OUTWARDS = -Math.PI / 2;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };
const onItsBack = [Math.PI / 2, -Math.PI / 2].map((roll) => ({ roll, lift: WIDTH / 2, motion: AT_REST }));

export const SPEAKERS: readonly Vec[] = [-1, 1].map((side): Vec => [side * SPEAKER.aside, SPEAKER.up, DEPTH / 2 + 0.02]);

const shouldered: Hold = { at: [-0.27, 1.45, 0.02], turn: [0.08, OUTWARDS, 0], hands: [{ at: [WIDTH / 2, 0.05, 0], palm: [-1, 0, 0], fingers: [0, 1, 0], fold: 0.05 }, null], gaze: 0, view: { at: [-0.5, -0.3, 0.62], turn: [0.1, Math.PI + 0.55, 0] } };

export const boombox: ThingSpec = {
  name: "Boombox",
  model: "boombox",
  afloat: CALM,
  isSolid: false,
  pieces: () => [{ asset: "boombox", matrix: STILL }],
  paints: [0xe2483d, 0x2f9f86, 0xf2a93b],
  halfLength: WIDTH / 2,
  rests: { put: rest, fallen: [rest, ...onItsBack] },
  body: boxBody([0, HEIGHT / 2, 0], [WIDTH, HEIGHT, DEPTH], 0.15, 0.6),
  carry: { type: "held", at: [-0.33, 0.47, 0.06], turn: [0, OUTWARDS, 0], hands: [clasp(HANDLE, 0.0115, [0, 0.3, 1]), null], gaze: 0, view: { at: [-0.3, -0.72, 0.42], turn: [0, OUTWARDS + 0.3, 0] } },
  use: { type: "tune", start: "Play music", next: "Next tune", stop: "Turn off", tunes: BOOMBOX_TUNES, hold: shouldered },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.play(CASSETTE, loudness) : sounds.cue("ballKnock", loudness * 0.3)),
};

export const carveBoombox = () => ({
  boombox: () => {
    const a = new Carver(1061, 0.12);
    const [ink, silver, cream] = [0x2b2f3a, 0xd9dde2, 0xfff1d6];
    a.box([WIDTH, DEPTH, HEIGHT], [0, 0, HEIGHT / 2], 0xffffff, 0.018, { paint: true });
    a.box([WIDTH - 0.04, 0.012, 0.045], [0, FRONT - 0.003, HEIGHT - 0.042], ink, 0.004);
    a.box([WIDTH * 0.52, 0.004, 0.018], [-0.06, FRONT - 0.01, HEIGHT - 0.042], cream);
    a.box([0.005, 0.005, 0.024], [-0.1, FRONT - 0.013, HEIGHT - 0.042], 0xe2483d);
    a.cylinder(0.016, 0.014, [0.18, FRONT - 0.008, HEIGHT - 0.042], silver, 0.003, 12, { turn: [Math.PI / 2, 0, 0] });
    for (const side of [-1, 1]) {
      a.at([side * SPEAKER.aside, FRONT, SPEAKER.up], [Math.PI / 2, 0, 0], () => {
        a.ring(SPEAKER.radius, 0.009, [0, 0, 0.004], silver, 24, 6);
        a.lathe([[SPEAKER.radius, 0.004], [0.034, 0.008], [0.03, 0.012], [0, 0.02]], [0, 0, 0], ink, 24, { smooth: 50 });
        a.ring(0.052, 0.003, [0, 0, 0.009], 0x4a5060, 20, 4);
      });
    }
    a.box([0.125, 0.012, 0.085], [0, FRONT - 0.003, 0.105], silver, 0.006);
    a.box([0.1, 0.006, 0.052], [0, FRONT - 0.01, 0.112], ink, 0.004);
    for (const side of [-1, 1]) a.cylinder(0.012, 0.004, [side * 0.024, FRONT - 0.013, 0.112], cream, 0, 8, { turn: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 5; i += 1) a.box([0.019, 0.02, 0.012], [-0.048 + i * 0.024, FRONT - 0.006, 0.036], i === 0 ? 0xe2483d : cream, 0.003);
    a.tube([[-0.2, 0, HEIGHT - 0.01], [-0.2, 0, HEIGHT + 0.045], [-0.17, 0, HANDLE[1]], [0.17, 0, HANDLE[1]], [0.2, 0, HEIGHT + 0.045], [0.2, 0, HEIGHT - 0.01]], 0.0115, silver, 8, { smooth: 60 });
    a.tube([[0.235, 0.045, HEIGHT - 0.01], [0.12, 0.045, HEIGHT + 0.19]], 0.0035, silver, 5);
    a.ball(0.007, [0.12, 0.045, HEIGHT + 0.19], 0xe2483d, 1);
    return a;
  },
});
