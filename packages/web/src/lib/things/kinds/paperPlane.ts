import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { PAPER } from "../thingSounds.ts";

const NOSE = 0.23;
const TAIL = -0.17;
const KEEL = 0.06;
const SPAN = 0.14;
const DIHEDRAL = 0.03;
const PINCH: Vec = [0, 0.024, 0];
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };

export const paperPlane: ThingSpec = {
  name: "Paper plane",
  model: "paper_plane",
  afloat: CALM,
  isSolid: false,
  isPaper: true,
  pieces: () => [{ asset: "paper_plane", matrix: STILL }],
  paints: [0xffffff, 0xffe89a, 0xbfe3ff, 0xffc9d6, 0xcdeec2],
  halfLength: NOSE,
  rests: { put: rest, fallen: [rest] },
  body: { type: "plane", radius: 0.05 },
  carry: { type: "held", ...gripped([-0.2, 1.3, 0.34], [-0.2, 0, 0], PINCH), hands: [clasp([0, 0.012, 0], 0.001, [-1, 0, 0], [0, 0.4, 1]), null], gaze: 0, view: gripped([-0.2, -0.2, 0.62], [-0.12, 0.12, 0], PINCH) },
  use: { type: "throw", start: "Throw", speed: 5.4, loft: 0.5, aims: null, windUp: null },
  sound: (sounds, _moment, loudness) => sounds.play(PAPER, loudness),
};

export const carvePaperPlane = () => ({
  paper_plane: () => {
    const a = new Carver(1041, 0);
    const nose: Vec = [0, -NOSE, KEEL];
    for (const side of [-1, 1]) {
      const root: Vec = [side * 0.004, -TAIL, KEEL];
      const tip: Vec = [side * SPAN, -TAIL, KEEL + DIHEDRAL];
      const fold: Vec = [side * SPAN * 0.45, -TAIL, KEEL + DIHEDRAL * 0.45];
      a.skin([nose, fold], [nose, tip], [0, 0, -1], 0xffffff, { paint: true });
      a.skin([nose, root], [nose, fold], [0, 0, -1], 0xf1ece2, { paint: true });
      a.skin([nose, [0, -TAIL * 0.96, 0]], [nose, root], [-side, 0, 0.02], 0xe6e0d4, { paint: true });
    }
    return a;
  },
});
