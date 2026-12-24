import { type CellarState, isPlain, type Handle, HANDLES, LEVERS, type LeverState, PLAIN_CELLAR, STAY_EVERY_MS, type Stance } from "@t3-office/protocol";
import * as THREE from "three";
import { type Broadcast, OPEN_AIR } from "../../boombox/loudspeakers.ts";
import { beatOf, CELLAR_TUNES, TUNES } from "../../boombox/tunes.ts";
import type { OfficeSoundEngine } from "../../soundEngine.ts";
import type { BearerBody } from "../../things/bearerBody.ts";
import type { Breath } from "../../things/effects/bubbleSwarm.ts";
import type { Concert } from "../../things/effects/moments.ts";
import type { Offering } from "../../offers/offer.ts";
import type { ParticlePool3D } from "../../particlePool3d.ts";
import type { Lamp } from "../../render/lampVolume.ts";
import { strikeSteel } from "../../steelSound.ts";
import { dimHall } from "../houseLights.ts";
import type { KitBatch } from "../kitBatch.ts";
import { boundsOf, type Placement, type Quad, toLocalSpot, toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";
import { behindWalls, dimmed, lampsIn } from "../roomLight.ts";
import { furnishCellar } from "./cellarFittings.ts";
import { type CellarDeed, CellarHandles, leverMatrix, type Pulling, smooth } from "./cellarHandles.ts";
import { type Cellar, collideCellar, hatchOf, isBelowStreet, isInCellar, STAIRS } from "./cellarPlan.ts";
import { hissSteam, sloshWater } from "./cellarSounds.ts";
import { BALL, CANS, canSpot, middleOf } from "./leverPlan.ts";
import { PartyLights, poolsAt } from "./partyLights.ts";
import type { Switchboard } from "./switchboard.ts";

const TAKES_MS: Readonly<Record<Handle, number>> = { light: 900, music: 300, ball: 1700, fog: 5000, laundry: 600, wash: 1400, steam: 0 };
const SETTLES_MS = 5200;
const DARK = 0.08;
const GLOOM_SETTLES = 5;
const TONE = { working: 0.45, party: 0.07 } as const;
const TUBES_WAKE = { after: 0.3, apart: 0.13, flicker: 0.16 } as const;
const IDLE_BEATS_PER_SECOND = 1.4;
const POOL_LAMP = { height: 1.3, reach: 4.2, strength: 9 } as const;
const BY_THE_WALL = { within: 0.85, closeness: 0.38 } as const;
const HEARD = { within: 15, outside: 0.6, below: 0.95 } as const;
const WALL = { street: 130, door: 340, ajar: 2600 } as const;
const BREATH_EVERY_MS = 1500;
const SPIN = { hop: 0.045, sway: 0.035, perSecond: 2.4 } as const;
const WASH_SHAKES = 0.25;
const SLOSH_EVERY_MS = 1100;
const STEAM = { lastsMs: 1500, speed: 1.3 } as const;
const JUST_NOW_MS = 900;
const BUTTON_PITCH = 1.7;

export interface PartyFrame {
  readonly board: Switchboard;
  readonly selfId: string | null;
  readonly now: number;
  readonly listener: THREE.Vector3;
  readonly eye: THREE.Vector3;
  readonly doorOpenness: number;
  readonly sounds: OfficeSoundEngine;
  readonly particles: ParticlePool3D;
}

export const offerHandle: Offering = ({ self, feet, place: { cellarParty } }) => {
  const deed = feet && !self.sittingOnId ? cellarParty.deedNear(feet) : null;
  return deed && { label: deed.hint, press: deed.press };
};

const [matrix, turn, grip] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3()];

function shareOf(handle: Handle, { isOn, at }: LeverState, now: number): number {
  const done = THREE.MathUtils.clamp((now - at) / TAKES_MS[handle], 0, 1);
  return isOn ? done : 1 - done;
}

export class CellarParty implements Concert {
  readonly #cellar: Cellar;
  readonly #hall: Quad;
  readonly #lights: PartyLights;
  readonly #handles: CellarHandles;
  readonly #heardAt = new Map<Handle, number>();
  #pulling: Pulling | null = null;
  #sloshes = 0;
  #state: CellarState = PLAIN_CELLAR;
  #now = 0;
  #goods: KitBatch | null = null;
  #placements: readonly Placement[] = [];
  readonly #indices = new Map<string, number[]>();
  #posed: CellarState | null = null;
  #toldAt = 0;
  #breaths = 0;
  readonly #workLamps: readonly Lamp[];
  #lamps: readonly Lamp[];
  broadcasts: readonly Broadcast[] = [];
  breath: Breath | null = null;
  gloom = 0;
  readonly #guests: THREE.Vector3[] = [];

  constructor(cellar: Cellar) {
    this.#cellar = cellar;
    this.#hall = boundsOf(cellar, [-cellar.halfWidth - 0.02, cellar.halfWidth + 0.02], [cellar.back - 0.02, 0]);
    this.#lights = new PartyLights(cellar);
    this.#handles = new CellarHandles(cellar, furnishCellar(cellar));
    this.#workLamps = lampsIn(cellar);
    this.#lamps = this.#workLamps;
  }

  get root(): THREE.Object3D {
    return this.#lights.root;
  }

  get lamps(): readonly Lamp[] {
    return this.#lamps;
  }

  get #beat(): number {
    const [tune, seconds] = [this.#tune, this.#now / 1000];
    return tune ? beatOf(TUNES[tune], seconds) : seconds * IDLE_BEATS_PER_SECOND;
  }

  get #tune() {
    const { isOn, pulls } = this.#state.music;
    return isOn ? CELLAR_TUNES[((pulls - 1) / 2) % CELLAR_TUNES.length]! : null;
  }

  beatAt(spot: THREE.Vector3) {
    if (!this.#tune || !this.#holds(spot)) return null;
    return { beat: this.#beat, closeness: this.#isByTheWall(spot) ? BY_THE_WALL.closeness : 1 };
  }

  stanceAt(spot: THREE.Vector3): Stance | null {
    return this.#tune && this.#holds(spot) && !this.#isByTheWall(spot) ? "dance" : null;
  }

  deedNear(feet: THREE.Vector3): CellarDeed | null {
    const pulling = this.#pulling;
    if (!pulling || !this.#holds(feet)) return null;
    return this.#handles.deedNear(feet.x, feet.z, this.#state, (handle) => pulling.board.pull(handle, pulling.selfId, this.#now));
  }

  furnish(goods: KitBatch, placements: readonly Placement[]): void {
    [this.#goods, this.#placements] = [goods, placements];
    placements.forEach(({ asset }, i) => this.#indices.set(asset, [...(this.#indices.get(asset) ?? []), i]));
  }

  live({ board, selfId, now, listener, eye, doorOpenness, sounds, particles }: PartyFrame): void {
    const elapsed = Math.max(0, now - this.#now) / 1000;
    [this.#state, this.#now, this.#pulling] = [board.state, now, selfId ? { board, selfId } : null];
    const { light, ball, fog, music } = this.#state;
    const dark = smooth(shareOf("light", light, now));
    const lowered = smooth(shareOf("ball", ball, now));
    const [isBelow, isInside] = [isBelowStreet(this.#cellar, listener.x, listener.z, listener.y), this.#holds(listener)];
    const guests = this.#guests.splice(0);
    this.gloom = THREE.MathUtils.damp(this.gloom, isInside ? dark : 0, GLOOM_SETTLES, elapsed);
    if (isBelow) dimHall(this.#hall, THREE.MathUtils.lerp(1, DARK, dark), THREE.MathUtils.lerp(TONE.working, TONE.party, dark));
    const beat = this.#beat;
    this.#lamps = this.#lampsDuring(dark, beat);
    this.#ring(isBelow, listener, sounds);
    this.broadcasts = this.#broadcast(shareOf("music", music, now), listener, doorOpenness);
    this.breath = null;
    if (isInside && !isPlain(this.#state) && now - this.#toldAt > STAY_EVERY_MS) {
      this.#toldAt = now;
      board.stay();
    }
    if (!this.#goods || !this.root.parent!.visible) return;
    this.#letOffSteam(particles);
    const isSettled = HANDLES.every((handle) => now - this.#state[handle].at > SETTLES_MS);
    const isPosed = isSettled && this.#posed === this.#state;
    if (isPosed && isPlain(this.#state)) return;
    if (!isPosed) {
      this.#moveLevers(this.#goods);
      this.#moveTubes(this.#goods);
      this.#posed = isSettled ? this.#state : null;
    }
    const ballAt = THREE.MathUtils.lerp(BALL.hidden, BALL.low, lowered);
    this.#lights.shine({ dark, ball: Math.max(0, lowered * 2 - 1), ballAt, fog: smooth(shareOf("fog", fog, now)), beat, clock: now / 1000, eye, people: guests });
    this.#moveParty(this.#goods, ballAt, lowered > 0, beat);
    this.#washClothes(this.#goods);
  }

  reach(avatarId: string, body: BearerBody): void {
    const { position } = body.gait.root;
    if (this.#holds(position)) this.#guests.push(position);
    this.#handles.reach(avatarId, body, this.#state, this.#now);
  }

  dispose(): void {
    this.#goods = null;
    this.#lights.dispose();
  }

  #holds({ x, y, z }: THREE.Vector3): boolean {
    return isBelowStreet(this.#cellar, x, z, y) && isInCellar(this.#cellar, x, z, this.#cellar.y);
  }

  #isByTheWall({ x, z }: THREE.Vector3): boolean {
    const { across, out } = toLocalSpot(this.#cellar, x, z);
    return Math.min(this.#cellar.halfWidth - Math.abs(across), SHOP.front - out, out - this.#cellar.back) < BY_THE_WALL.within;
  }

  #indicesOf(asset: string): readonly number[] {
    return this.#indices.get(asset)!;
  }

  #place(across: number, up: number, out: number): THREE.Matrix4 {
    const { x, z } = toWorldSpot(this.#cellar, across, out);
    return matrix.makeRotationY(this.#cellar.rotY).setPosition(x, this.#cellar.y + up, z);
  }

  #moveLevers(goods: KitBatch): void {
    const [handles, lamps] = [this.#indicesOf("lever_handle"), this.#indicesOf("lever_lamp")];
    LEVERS.forEach((lever, i) => {
      goods.pose(handles[i]!, leverMatrix(this.#cellar, lever, this.#state[lever], this.#now));
      goods.reshape(lamps[i]!, this.#state[lever].isOn ? "lever_lamp_lit" : "lever_lamp");
    });
  }

  #moveTubes(goods: KitBatch): void {
    const { isOn, at } = this.#state.light;
    const since = (this.#now - at) / 1000;
    this.#indicesOf("neon_tube").forEach((index, i) => {
      const woken = since - TUBES_WAKE.after - i * TUBES_WAKE.apart;
      const isLit = !isOn && (woken > TUBES_WAKE.flicker * 3 || (woken > 0 && Math.floor(woken / TUBES_WAKE.flicker) % 2 === 0));
      goods.reshape(index, isLit ? "neon_tube" : "neon_tube_off");
    });
  }

  #moveParty(goods: KitBatch, ballAt: number, isBallOut: boolean, beat: number): void {
    const clock = this.#now / 1000;
    goods.setVisible(this.#indicesOf("mirror_ball")[0]!, isBallOut);
    goods.pose(this.#indicesOf("mirror_ball")[0]!, this.#place(0, ballAt, middleOf(this.#cellar)).multiply(turn.makeRotationY(-clock * 0.35)));
    poolsAt(this.#cellar, { beat, dark: 1 }).forEach(({ x, z }, i) => {
      const from = canSpot(this.#cellar, CANS[i]!);
      grip.set(x - from.x, -from.y, z - from.z).normalize();
      goods.pose(this.#indicesOf(`party_can_${i}`)[0]!, this.#place(from.x, from.y, from.z).multiply(turn.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), grip))));
    });
    const push = this.#tune ? 1 + 0.035 * Math.exp(-(beat % 1) * 6) : 1;
    for (const index of this.#indicesOf("speaker")) goods.move(index, { ...this.#placements[index]!, scale: push });
  }

  #washClothes(goods: KitBatch): void {
    const { laundry, wash } = this.#state;
    const [index] = this.#indicesOf("washing_machines");
    const machines = this.#placements[index!]!;
    const wild = Math.max(shareOf("laundry", laundry, this.#now), WASH_SHAKES * shareOf("wash", wash, this.#now));
    const swing = this.#tune ? this.#beat * Math.PI : (this.#now / 1000) * SPIN.perSecond * Math.PI;
    matrix.makeRotationY(machines.rotY).setPosition(machines.x, machines.y + Math.abs(Math.sin(swing)) * SPIN.hop * wild, machines.z);
    goods.pose(index!, matrix.multiply(turn.makeRotationZ(Math.sin(swing) * SPIN.sway * wild)));
    if (!laundry.isOn) return;
    const breaths = Math.floor(this.#now / BREATH_EVERY_MS);
    if (breaths === this.#breaths) return;
    this.#breaths = breaths;
    const ahead = new THREE.Vector3(Math.sin(machines.rotY), 0.5, Math.cos(machines.rotY)).normalize();
    const side = breaths % 2 === 0 ? -0.34 : 0.34;
    const { x, z } = toWorldSpot(machines, side, 0.42);
    this.breath = { seed: breaths, mouth: new THREE.Vector3(x, machines.y + 0.5, z), ahead, colliders: collideCellar(this.#cellar), isGiant: false };
  }

  #lampsDuring(dark: number, beat: number): Lamp[] {
    const party = poolsAt(this.#cellar, { beat, dark }).map(({ x, z, color, strength }) => ({ ...behindWalls(this.#cellar), ...toWorldSpot(this.#cellar, x, z), y: this.#cellar.y + POOL_LAMP.height, reach: POOL_LAMP.reach, color, strength: POOL_LAMP.strength * strength }));
    return [...dimmed(this.#workLamps, THREE.MathUtils.lerp(1, DARK, dark)), ...party];
  }

  #ring(isBelow: boolean, listener: THREE.Vector3, sounds: OfficeSoundEngine): void {
    const near = (handle: Handle) => {
      const spot = this.#handles.spotOf(handle);
      return Math.max(0.15, 1 - Math.hypot(spot.x - listener.x, spot.z - listener.z) / 12);
    };
    for (const handle of HANDLES) {
      const { at, isOn } = this.#state[handle];
      if (this.#heardAt.get(handle) === at) continue;
      this.#heardAt.set(handle, at);
      if (!isBelow || this.#now - at > JUST_NOW_MS) continue;
      sounds.play(handle === "steam" ? hissSteam : strikeSteel((handle === "wash" ? BUTTON_PITCH : 1) * (isOn ? 1 : 1.18)), near(handle));
    }
    const sloshes = Math.floor(this.#now / SLOSH_EVERY_MS);
    if (sloshes === this.#sloshes) return;
    this.#sloshes = sloshes;
    if (isBelow && this.#state.wash.isOn) sounds.play(sloshWater, near("wash"));
  }

  #letOffSteam(particles: ParticlePool3D): void {
    const { at, by } = this.#state.steam;
    if (by === null || this.#now - at > STEAM.lastsMs) return;
    const { x, y, z } = this.#handles.spotOf("steam");
    const [ahead, stray] = [new THREE.Vector3(0, 0, -STEAM.speed).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.#cellar.rotY), () => (Math.random() - 0.5) * 0.3];
    particles.spawn({ kind: "smoke", x, y, z, vx: ahead.x + stray(), vy: 0.35 + stray(), vz: ahead.z + stray(), colorHex: 0xf2f5f5, opacity: 0.3, baseScale: 0.1, grow: 2.6, spin: 0.5, maxAge: 0.9 });
  }

  #broadcast(share: number, listener: THREE.Vector3, doorOpenness: number): Broadcast[] {
    const tune = this.#tune;
    if (!tune) return [];
    if (this.#holds(listener)) return [{ id: "cellar", tune, loudness: share, cutoff: OPEN_AIR }];
    const door = hatchOf(this.#cellar);
    const near = Math.max(0, 1 - Math.hypot(door.x - listener.x, door.z - listener.z) / HEARD.within);
    const down = isBelowStreet(this.#cellar, listener.x, listener.z, listener.y) ? THREE.MathUtils.clamp((this.#cellar.y + STAIRS.depth - listener.y) / STAIRS.depth, 0, 1) : 0;
    return [{ id: "cellar", tune, loudness: share * near ** 1.2 * THREE.MathUtils.lerp(HEARD.outside, HEARD.below, down), cutoff: THREE.MathUtils.lerp(WALL.street, WALL.door, down) + WALL.ajar * doorOpenness * down }];
  }
}
