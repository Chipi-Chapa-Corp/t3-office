import * as THREE from "three";
import type { Hold, Pose } from "../things/thing.ts";
import type { Vec } from "../world/sculptor.ts";
import { fretAt, type GuitarModel } from "./models.ts";
import { BAR, strumHand } from "./tunes.ts";
import { VOICES } from "./voices.ts";

const NECK_UP = 0.2;
const BELLY = 0.17;
const STRUM_REACH = 0.075;
const FROM_BRIDGE = 0.11;
const HOME_FRET = 2.6;
const SLIDE = 2.2;

const angles = new THREE.Euler();
const basis = new THREE.Matrix4();

function turnTo(neck: Vec, face: Vec): Vec {
  const along = new THREE.Vector3(...neck).normalize();
  const across = along.clone().cross(new THREE.Vector3(...face)).normalize();
  const { x, y, z } = angles.setFromRotationMatrix(basis.makeBasis(along, across.clone().cross(along), across), "YXZ");
  return [x, y, z];
}

function gripAt(grip: Vec, hand: Vec, turn: Vec): Pose {
  const offset = new THREE.Vector3(...grip).applyEuler(angles.set(...turn, "YXZ"));
  return { at: [hand[0] - offset.x, hand[1] - offset.y, hand[2] - offset.z], turn };
}

function fretOf(model: GuitarModel, chord: number): number {
  const pressed = VOICES[model.voice].tuning.chords[chord]!.flatMap((fret) => (fret ? [fret] : []));
  const middle = pressed.reduce((sum, fret) => sum + fret, 0) / pressed.length;
  return Math.max(1, HOME_FRET + (middle - 2) * SLIDE);
}

export function carriedGuitar(model: GuitarModel): Hold {
  const grip: Vec = [model.joint + 0.06, -0.02, 0];
  return {
    ...gripAt(grip, [-0.31, 0.84, 0.16], turnTo([0, 0.82, 0.57], [-1, 0, 0])),
    hands: [grip, null],
    gaze: 0,
    view: gripAt(grip, [-0.26, -0.3, 0.46], turnTo([0.1, 0.8, 0.6], [-0.9, 0.1, 0.42])),
  };
}

export function playedGuitar(model: GuitarModel): (chord: number, beat: number) => Hold {
  const { tuning } = VOICES[model.voice];
  const pose: Pose = { at: [-0.05, 0.98, BELLY + model.depth], turn: turnTo([Math.cos(NECK_UP), Math.sin(NECK_UP), -0.06], [0, 0.16, 1]) };
  const view: Pose = { at: [-0.06, -0.3, 0.56], turn: turnTo([1, 0.16, -0.12], [0, 0.9, -0.44]) };
  const frets = tuning.chords.map((_, chord) => fretAt(model, fretOf(model, chord)));
  return (chord, beat) => ({
    ...pose,
    hands: [
      [model.bridge + FROM_BRIDGE * model.scale / 0.6, 0.028, -strumHand(tuning, beat * BAR) * STRUM_REACH],
      [frets[chord]!, -0.022, 0.034],
    ],
    gaze: 0.24,
    view,
  });
}
