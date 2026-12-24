import * as THREE from "three";
import type { Hold, Pose } from "../things/thing.ts";
import type { Vec } from "../world/sculptor.ts";
import { fretAt, type GuitarModel } from "./models.ts";
import { BAR, strumHand } from "./tunes.ts";
import { VOICES } from "./voices.ts";

const STRUM_REACH = 0.05;
const STRUMS_BELOW = 0.015;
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
  const grip: Vec = [model.joint + 0.11, -0.022, 0];
  return {
    ...gripAt(grip, [-0.31, 0.84, 0.16], turnTo([0, 0.82, 0.57], [1, 0, 0])),
    hands: [{ at: grip, palm: [0, 1, 0], fingers: [0, 0, -1], fold: 0.2 }, null],
    gaze: 0,
    view: gripAt(grip, [-0.26, -0.3, 0.46], turnTo([0.1, 0.8, 0.6], [-0.9, 0.1, 0.42])),
  };
}

export interface Stance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly up: number;
  readonly yaw: number;
  readonly tilt: number;
  readonly arch: number;
  readonly above: number;
  readonly from: number;
}

const PLAYED: Stance = { x: -0.006, y: 1.19, z: 0.159, up: 0.514, yaw: 0.2, tilt: 0.335, arch: 0.365, above: 0.046, from: 0.06 };

export function playedAt(model: GuitarModel, { x, y, z, up, yaw, tilt, arch, above, from }: Stance): (chord: number, beat: number) => Hold {
  const { tuning } = VOICES[model.voice];
  const pose: Pose = { at: [x, y, z + model.depth], turn: turnTo([Math.cos(up), Math.sin(up), yaw], [0, tilt, 1]) };
  const view: Pose = { at: [-0.06, -0.3, 0.56], turn: turnTo([1, 0.16, -0.12], [0, 0.9, -0.44]) };
  const frets = tuning.chords.map((_, chord) => fretAt(model, fretOf(model, chord)));
  return (chord, beat) => ({
    ...pose,
    hands: [
      { at: [model.bridge + (from * model.scale) / 0.6, above, STRUMS_BELOW - strumHand(tuning, beat * BAR) * STRUM_REACH], palm: [-0.3, -Math.cos(arch), -Math.sin(arch)], fingers: [0.3, -Math.sin(arch), Math.cos(arch)], fold: 0.1 },
      { at: [frets[chord]!, -0.008, 0.026], palm: [0, 0, -1], fingers: [0, 1, 0], fold: 0.75 },
    ],
    gaze: 0.24,
    view,
  });
}

export const playedGuitar = (model: GuitarModel) => playedAt(model, PLAYED);
