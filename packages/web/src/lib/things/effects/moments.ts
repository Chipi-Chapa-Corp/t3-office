import * as THREE from "three";
import type { ParticlePool3D } from "../../particlePool3d.ts";
import type { OfficeSoundEngine } from "../../soundEngine.ts";
import { isBlowing, WAND_TIP } from "../kinds/bubbles.ts";
import { burningAt } from "../kinds/sparkler.ts";
import { SIPS } from "../kinds/coffee.ts";
import { POPPER_MOUTH } from "../kinds/popper.ts";
import { CANOPY } from "../kinds/umbrella.ts";
import type { PlacingWorld } from "../placing.ts";
import type { ThingMotion } from "../thing.ts";
import type { Breath } from "./bubbleSwarm.ts";
import type { Pop } from "./confetti.ts";

export interface Air {
  readonly dt: number;
  readonly rain: number;
  readonly particles: ParticlePool3D;
  readonly facing: THREE.Quaternion;
  readonly world: PlacingWorld;
  readonly isForDucks: (at: THREE.Vector3) => boolean;
}

export interface Moment extends Air {
  readonly id: string;
  readonly motion: ThingMotion;
  readonly matrix: THREE.Matrix4;
  readonly loudness: number;
  readonly sounds: OfficeSoundEngine;
  readonly shelter: (apex: THREE.Vector3) => void;
  readonly shine: (at: THREE.Vector3) => void;
  readonly oncePerStep: (act: () => void) => void;
  readonly breathe: (breath: Omit<Breath, "seed" | "colliders">) => void;
  readonly scatter: (hand: THREE.Vector3, yaw: number) => void;
  readonly pop: (pop: Omit<Pop, "seed" | "world">) => void;
}

const STEAMS_PER_SECOND = 2.6;
const SPARKS_PER_SECOND = 110;
const CRACKLES_PER_SECOND = 13;
const DRIPS_PER_SECOND = 34;
const PATTERS_PER_SECOND = 15;
const HARDLY_RAINS = 0.12;
const OPEN = 0.6;
const SPARK_TONES = [0xfff6d0, 0xffd77a, 0xffa53d] as const;
const RAIN_TONE = 0xd8e6f5;

const spot = new THREE.Vector3();
const ahead = new THREE.Vector3();
const happens = (perSecond: number, dt: number) => Math.random() < perSecond * dt;
const spray = (reach: number) => (Math.random() - 0.5) * 2 * reach;

function steam({ dt, matrix, motion: { step }, particles }: Moment): void {
  if (step >= SIPS || !happens(STEAMS_PER_SECOND, dt)) return;
  const { x, y, z } = spot.set(0, 0.17, 0).applyMatrix4(matrix);
  particles.spawn({ kind: "smoke", x, y, z, vx: spray(0.03), vy: 0.16 + Math.random() * 0.08, vz: spray(0.03), colorHex: 0xffffff, opacity: 0.13, baseScale: 0.05, grow: 1.8, spin: 0.4, maxAge: 1.1 + Math.random() * 0.5, windCurl: Math.random() * 6 });
}

function sparkle({ dt, matrix, motion: { step, used, beat }, particles, sounds, loudness, shine }: Moment): void {
  if (step === 0 || used < OPEN || beat >= 1) return;
  const { x, y, z } = spot.set(0, 0, burningAt(beat)).applyMatrix4(matrix);
  shine(spot);
  for (let due = SPARKS_PER_SECOND * dt + Math.random(); due >= 1; due -= 1) {
    const [pace, turn, rise] = [0.7 + Math.random() * 1.5, Math.random() * Math.PI * 2, Math.random() * 2 - 0.85];
    particles.spawn({
      kind: "spark", x, y, z,
      vx: Math.cos(turn) * pace, vy: rise * pace, vz: Math.sin(turn) * pace,
      colorHex: SPARK_TONES[Math.floor(Math.random() * SPARK_TONES.length)]!,
      opacity: 1, baseScale: 0.05 + Math.random() * 0.1, grow: 0, shrink: 0.7, spin: 9, maxAge: 0.16 + Math.random() * 0.26,
    });
  }
  if (happens(2.5, dt)) particles.spawn({ kind: "smoke", x, y: y + 0.05, z, vx: 0, vy: 0.35, vz: 0, colorHex: 0xd9d6cf, opacity: 0.13, baseScale: 0.16, grow: 2.4, spin: 0.4, maxAge: 1.2, windCurl: Math.random() * 6 });
  if (loudness > 0 && happens(CRACKLES_PER_SECOND, dt)) sounds.playCrackle(loudness);
}

function keepDry({ dt, rain, matrix, motion: { used }, particles, sounds, loudness, shelter }: Moment): void {
  if (used < OPEN) return;
  shelter(spot.set(0, 0, CANOPY.apex).applyMatrix4(matrix));
  if (rain < HARDLY_RAINS) return;
  for (let due = DRIPS_PER_SECOND * rain * dt + Math.random(); due >= 1; due -= 1) {
    const turn = (Math.floor(Math.random() * 8) / 8) * Math.PI * 2;
    const { x, y, z } = spot.set(Math.cos(turn) * CANOPY.radius, Math.sin(turn) * CANOPY.radius, CANOPY.apex - CANOPY.depth).applyMatrix4(matrix);
    particles.spawn({ kind: "spark", x, y, z, vx: 0, vy: -3.4, vz: 0, colorHex: RAIN_TONE, opacity: 0.75, baseScale: 0.13, grow: 0, spin: 0, maxAge: 0.5 });
  }
  if (loudness > 0 && happens(PATTERS_PER_SECOND * rain, dt)) sounds.playPatter(loudness * rain);
}

function blow({ matrix, motion: { step, used, beat }, oncePerStep, breathe }: Moment): void {
  if (step === 0 || used < OPEN || !isBlowing(beat)) return;
  oncePerStep(() => breathe({ mouth: spot.set(...WAND_TIP).applyMatrix4(matrix), ahead: ahead.set(0, 0.12, 1).transformDirection(matrix) }));
}

function toss({ matrix, motion: { step, used }, oncePerStep, scatter }: Moment): void {
  if (step === 0 || used < OPEN) return;
  oncePerStep(() => {
    ahead.set(0, 0, 1).transformDirection(matrix);
    scatter(spot.setFromMatrixPosition(matrix), Math.atan2(ahead.x, ahead.z));
  });
}

function bang({ matrix, motion: { step, used }, particles, sounds, loudness, oncePerStep, pop }: Moment): void {
  if (step === 0 || used < OPEN) return;
  oncePerStep(() => {
    ahead.set(0, 1, 0).transformDirection(matrix);
    const { x, y, z } = spot.set(...POPPER_MOUTH).applyMatrix4(matrix);
    pop({ mouth: spot, ahead });
    if (loudness > 0) sounds.playPopper(loudness);
    for (let i = 0; i < 5; i += 1) particles.spawn({ kind: "smoke", x, y, z, vx: ahead.x * (0.6 + i * 0.3) + spray(0.3), vy: ahead.y * (0.6 + i * 0.3), vz: ahead.z * (0.6 + i * 0.3) + spray(0.3), colorHex: 0xffffff, opacity: 0.3, baseScale: 0.2, grow: 2.6, spin: 1, maxAge: 0.5 + Math.random() * 0.4 });
  });
}

export const EFFECTS: Readonly<Record<string, (moment: Moment) => void>> = { coffee: steam, sparkler: sparkle, umbrella: keepDry, bubbles: blow, bread: toss, popper: bang };
