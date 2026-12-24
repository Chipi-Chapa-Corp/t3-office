import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { BALLOON_POPS, BALLOON_SQUEAKS } from "../thingSounds.ts";

const STRING = 0.8;
const RADIUS = 0.165;
const rest = { roll: 0, lift: 0, motion: { ...AT_REST, stands: true } };
const tilt = new THREE.Euler();

export const partyBalloon: ThingSpec = {
  name: "Balloon",
  model: "party_balloon",
  afloat: CALM,
  isSolid: false,
  pieces: ({ stands, swing: [side, ahead] }) => {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(tilt.set(ahead, 0, -side));
    return [
      { asset: "party_balloon", matrix: stands ? matrix : null },
      { asset: "party_balloon#loose", matrix: stands ? null : matrix },
    ];
  },
  paints: [0xe2483d, 0xf7b733, 0x3aa7a0, 0x4a7fd0, 0xf07fa5, 0x8c6fd6],
  halfLength: 0.06,
  rests: { put: rest, fallen: [rest] },
  body: { type: "light" },
  carry: { type: "held", at: [-0.27, 1.12, 0.24], turn: [0, 0, 0], hands: [clasp([0, 0.02, 0], 0.003, [-0.8, 0, -0.6], [-0.6, 0, 0.8]), null], gaze: 0, view: { at: [-0.3, -0.26, 0.62], turn: [0, 0, 0] } },
  use: { type: "release", start: "Let go" },
  sound: (sounds, moment, loudness) => (moment === "vanish" ? sounds.play(BALLOON_POPS, loudness) : sounds.play(BALLOON_SQUEAKS, loudness)),
};

function drawBalloon(a: Carver): void {
  a.tube([[0, 0, 0.01], [0.006, 0, STRING * 0.35], [-0.006, 0.004, STRING * 0.7], [0, 0, STRING]], 0.003, 0xf4efe2, 4);
  a.lathe(
    [[0, -0.012], [0.02, -0.01], [0.009, 0.004], [0.05, 0.035], [0.11, 0.1], [0.152, 0.18], [RADIUS, 0.255], [0.15, 0.33], [0.106, 0.39], [0.045, 0.422], [0, 0.427]],
    [0, 0, STRING], 0xffffff, 18, { smooth: 80, paint: true },
  );
}

export const carvePartyBalloon = () => ({
  party_balloon: () => {
    const a = new Carver(981, 0.2);
    drawBalloon(a);
    a.lathe([[0.034, 0], [0.04, 0.008], [0.03, 0.036], [0.012, 0.04], [0.02, 0.062], [0, 0.05]], [0, 0, 0], 0xe9b949, 9, { smooth: 20 });
    return a;
  },
  "party_balloon#loose": () => {
    const a = new Carver(981, 0.2);
    drawBalloon(a);
    return a;
  },
});
