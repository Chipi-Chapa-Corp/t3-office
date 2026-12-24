import type { ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import type { Broadcast } from "../../boombox/loudspeakers.ts";
import type { ParticlePool3D } from "../../particlePool3d.ts";
import type { OfficeSoundEngine } from "../../soundEngine.ts";
import type { Kit } from "../../world/kitMesh.ts";
import type { ThingBearers } from "../bearers.ts";
import { kindOf, paintOf } from "../catalog.ts";
import { Pigeons } from "../../pigeons/pigeons.ts";
import type { Goal } from "../goals.ts";
import { windUniforms } from "../../world/wind.ts";
import { CANOPY } from "../kinds/umbrella.ts";
import type { CarriedThing, FoundThing, ThingStage } from "../thingStage.ts";
import { Album } from "./album.ts";
import { type Beat, Boomboxes } from "./boomboxes.ts";
import { BubbleSwarm } from "./bubbleSwarm.ts";
import { Confetti } from "./confetti.ts";
import { Kites, type Pilot } from "./kites.ts";
import { LightTrails } from "./lightTrails.ts";
import { type Air, type Concert, EFFECTS, type Light } from "./moments.ts";
import { Pavement } from "./pavement.ts";
import { Ropes } from "./ropes.ts";
import { Soaking } from "./soaking.ts";
import { Splash } from "./splash.ts";

const SCRAPS = 26;
const DROPLETS = 5;
const DROPLETS_PER_METRE = 50;
const SPLASH = { drops: 14, rings: 3, tone: 0xe8f8ff } as const;
const GLINT = { perSecond: 0.55, seenWithin: 26, tone: 0xfff3c4 } as const;
const STARS = { least: 7, perRally: 2, most: 24, tones: [0xffe27a, 0xffffff, 0xffb84d] } as const;
const LONG_SHOT = 4;
const COOS_PER_SECOND = 0.3;
const HEAD = 1.7;
const MIST = 6;
const TRAIL = { perSecond: 45, seconds: 1.4, size: 0.14, opacity: 0.55 } as const;
const PUDDLE = { least: 0.42, more: 0.25 } as const;

function seedOf(id: string, step: number): number {
  let seed = step + 1;
  for (const letter of id) seed = (seed * 31 + letter.charCodeAt(0)) % 2147483647;
  return seed + 1;
}

export class ThingEffects {
  readonly root = new THREE.Group();
  readonly #bearers: ThingBearers;
  readonly #particles: () => ParticlePool3D | null;
  readonly #sounds: () => OfficeSoundEngine;
  readonly #loudnessAt: (x: number, z: number) => number;
  readonly #swarm: BubbleSwarm;
  readonly #confetti = new Confetti();
  readonly #pavement = new Pavement();
  readonly #water = new Splash();
  readonly #soaking = new Soaking();
  readonly #boomboxes = new Boomboxes();
  readonly #album = new Album();
  readonly #kites = new Kites();
  readonly #trails = new LightTrails();
  readonly #ropes = new Ropes();
  #splats: readonly { readonly at: THREE.Vector3; readonly rubber: number }[] = [];
  readonly #acted = new Map<string, number>();
  #hasMusic = false;
  #concert: Concert | null = null;
  #pigeons: Pigeons | null = null;
  #shelters: readonly THREE.Vector3[] = [];
  #lights: readonly Light[] = [];
  #now = 0;

  constructor(bearers: ThingBearers, particles: () => ParticlePool3D | null, sounds: () => OfficeSoundEngine, loudnessAt: (x: number, z: number) => number) {
    this.#bearers = bearers;
    this.#particles = particles;
    this.#sounds = sounds;
    this.#loudnessAt = loudnessAt;
    this.#swarm = new BubbleSwarm((at, radius) => this.#popBubble(at, radius));
    this.root.userData.staticWorld = true;
    this.root.add(this.#kites.root, this.#ropes.root);
  }

  get lights(): readonly Light[] {
    return this.#lights;
  }

  isSheltered(x: number, y: number, z: number): boolean {
    return this.#shelters.some((apex) => y < apex.y && Math.hypot(x - apex.x, z - apex.z) < CANOPY.radius);
  }

  live({ carried, sunk, kit, goals, photos, playing, ropes, soaring }: Pick<ThingStage, "carried" | "sunk" | "kit" | "goals" | "photos" | "playing" | "ropes" | "soaring">, air: Air, ear: THREE.Vector3): boolean {
    this.#now += air.dt;
    this.#settlePigeons(kit, goals, air);
    if (photos.length > 0) this.#show(this.#album.root);
    this.#album.show(photos, this.#now);
    const shelters: THREE.Vector3[] = [];
    const lights: Light[] = [];
    const pilots: Pilot[] = [];
    for (const { id, by, spec } of carried) {
      const effect = EFFECTS[kindOf(id)];
      const carriage = effect && this.#bearers.carriageOf(by, id);
      if (!carriage) continue;
      const { matrix, motion } = carriage;
      effect({
        ...air, id, motion, matrix,
        loudness: this.#loudnessAt(matrix.elements[12], matrix.elements[14]),
        sounds: this.#sounds(),
        shelter: (apex) => shelters.push(apex.clone()),
        shine: (at, glow) => lights.push({ ...glow, at: at.clone() }),
        oncePerStep: (act) => {
          if (this.#acted.get(id) === motion.step) return;
          this.#acted.set(id, motion.step);
          act();
        },
        breathe: (breath) => {
          this.#show(this.#swarm.root);
          this.#swarm.blow({ ...breath, seed: seedOf(id, motion.step), colliders: air.world.colliders }, this.#now);
        },
        scatter: (hand, yaw) => {
          if (!air.isForDucks(hand)) this.#pigeons?.scatter(seedOf(id, motion.step), hand, yaw, air.world);
        },
        mark: (tip) => {
          this.#show(this.#pavement.root);
          if (!tip) this.#pavement.lift(id);
          else if (this.#pavement.draw(id, tip)) this.#hear(tip, (loudness) => this.#sounds().playChalk(loudness));
        },
        trail: (tip, isDrawing = false) => {
          this.#show(this.#trails.root);
          if (tip) this.#trails.draw(id, tip, isDrawing, this.#now);
          else this.#trails.lift(id);
        },
        flyKite: (hand) => pilots.push({ id, hand: hand.clone(), paint: paintOf(id, spec), isOutdoors: !air.isUnderRoof(hand.x, hand.z) }),
        pop: (pop) => {
          this.#show(this.#confetti.root);
          this.#confetti.pop({ ...pop, seed: seedOf(id, motion.step), world: air.world }, this.#now);
        },
      });
    }
    this.#shelters = shelters;
    this.#lights = lights;
    this.#swarm.update(this.#now, this.#bearers.whereabouts(), air.facing);
    this.#confetti.update(this.#now, air.dt, air.world);
    this.#settleSplats(air);
    this.#soaking.rainOn(this.#bearers.company(), (at, id) => air.coverOf(at, id) !== "sky" || this.isSheltered(at.x, at.y + HEAD, at.z), air.rain, this.#now, air.dt);
    this.#water.update(this.#now);
    this.#soaking.drip(this.#bearers.company(), air.particles, this.#now, air.dt);
    this.#pavement.update(air.dt, air.rain, this.#now);
    this.#trails.update(this.#now, air.facing);
    this.#concert = air.concert;
    if (air.concert.breath) {
      this.#show(this.#swarm.root);
      this.#swarm.blow(air.concert.breath, this.#now);
    }
    this.#playMusic([...this.#boomboxes.live(playing, air.clock, air.particles, this.#loudnessAt), ...air.concert.broadcasts], air.clock);
    for (const at of soaring) this.#trail(at, air.dt);
    for (const { spot } of sunk) this.#glint(spot.at, ear, air.dt);
    if (this.#pigeons && Math.random() < COOS_PER_SECOND * air.dt) this.#coo(this.#pigeons.home);
    const isFlapping = this.#pigeons?.update(air.dt, ear, this.#bearers.company(), air.world) ?? false;
    if (!kit) return isFlapping;
    const isSwinging = this.#ropes.lay(ropes, kit, air.world, this.#now);
    return this.#flyKites(pilots, kit, air) || isSwinging || isFlapping;
  }

  receive({ kind, at }: Goal, { spot }: Pick<FoundThing, "spot">, distance: number): void {
    const [x, , z] = spot.at;
    const loudness = this.#loudnessAt(x, z);
    if (kind === "pool") {
      this.#splash(x, at.y, z);
      if (loudness > 0) this.#sounds().playPlop(loudness);
      return;
    }
    if (loudness > 0) this.#sounds().playBinned(loudness, distance > LONG_SHOT);
    this.#ring(at.x, at.y + 0.02, at.z, 0xfff1c9, 0.55, 0.35);
    if (distance > LONG_SHOT) this.cheer(at, Math.round(distance) - LONG_SHOT);
  }

  drench([x, y, z]: readonly [number, number, number], rubber: number): void {
    this.#splats = [...this.#splats, { at: new THREE.Vector3(x, y, z), rubber }];
  }

  wetnessOf(avatarId: string): number {
    return this.#soaking.wetnessOf(avatarId, this.#now);
  }

  beatAt(person: THREE.Vector3): Beat | null {
    return this.#concert?.beatAt(person) ?? this.#boomboxes.beatAt(person);
  }

  cheer({ x, y, z }: THREE.Vector3, rally: number): void {
    const stars = Math.min(STARS.most, STARS.least + rally * STARS.perRally);
    for (let i = 0; i < stars; i += 1) {
      const turn = (i / stars) * Math.PI * 2;
      this.#particles()?.spawn({ kind: "spark", x, y, z, vx: Math.cos(turn) * 1.5, vy: 0.5 + Math.random() * 1.2, vz: Math.sin(turn) * 1.5, colorHex: STARS.tones[i % STARS.tones.length]!, opacity: 1, baseScale: 0.85, grow: 0, shrink: 0.9, spin: 8, maxAge: 0.4 + Math.random() * 0.25 });
    }
    this.#ring(x, y, z, STARS.tones[0], 0.7, 0.5);
  }

  burst([x, y, z]: readonly [number, number, number], color: number): void {
    for (let i = 0; i < SCRAPS; i += 1) {
      const [turn, rise, pace] = [Math.random() * Math.PI * 2, Math.random() * 2 - 1, 1.2 + Math.random() * 1.6];
      this.#particles()?.spawn({ kind: "spark", x, y, z, vx: Math.cos(turn) * pace, vy: rise * pace, vz: Math.sin(turn) * pace, colorHex: color, opacity: 1, baseScale: 0.7, grow: 0, shrink: 0.8, spin: 7, maxAge: 0.5 + Math.random() * 0.3 });
    }
  }

  dispose(): void {
    this.#swarm.dispose();
    this.#confetti.dispose();
    this.#water.dispose();
    this.#pavement.dispose();
    this.#album.dispose();
    this.#kites.dispose();
    this.#trails.dispose();
    this.#ropes.dispose();
    this.#playMusic([], 0);
    this.#pigeons?.dispose();
  }

  #show(effect: THREE.Object3D): void {
    if (!effect.parent) this.root.add(effect);
  }

  #playMusic(broadcasts: readonly Broadcast[], clock: number): void {
    if (broadcasts.length > 0 || this.#hasMusic) this.#sounds().playMusic(broadcasts, clock);
    this.#hasMusic = broadcasts.length > 0;
  }

  #settleSplats({ particles, world }: Air): void {
    for (const { at, rubber } of this.#splats) {
      const ground = world.groundAt(at.x, at.z, at.y);
      this.#show(this.#water.root);
      this.#water.burst(at, ground, rubber, this.#now);
      for (let i = 0; i < MIST; i += 1) particles.spawn({ kind: "smoke", x: at.x, y: at.y, z: at.z, vx: Math.cos(i) * 0.5, vy: 0.1, vz: Math.sin(i) * 0.5, colorHex: SPLASH.tone, opacity: 0.12, baseScale: 0.35, grow: 1.9, spin: 1, maxAge: 0.35 });
      this.#soaking.splash(at, this.#bearers.company(), ({ x, y, z }) => this.isSheltered(x, y + HEAD, z), this.#now);
      this.#show(this.#pavement.root);
      this.#pavement.spill(at.clone().setY(ground), PUDDLE.least + Math.random() * PUDDLE.more);
    }
    this.#splats = [];
  }

  #settlePigeons(kit: ThingStage["kit"], goals: ThingStage["goals"], { world }: Air): void {
    const home = goals.find(({ kind }) => kind === "pool")?.at;
    if (!kit || !home || this.#pigeons?.home.equals(home)) return;
    if (this.#pigeons) this.root.remove(this.#pigeons.root);
    this.#pigeons?.dispose();
    this.#pigeons = new Pigeons(kit, home, world, { flutter: (at) => this.#hear(at, (loudness) => this.#sounds().playFlutter(loudness)), peck: (at) => this.#hear(at, (loudness) => this.#sounds().playPeck(loudness)) });
    this.root.add(this.#pigeons.root);
  }

  #flyKites(pilots: readonly Pilot[], kit: Kit, { dt }: Air): boolean {
    return this.#kites.fly(pilots, kit, windUniforms.uWindTime.value, dt, (at, gust) => this.#hear(at, (loudness) => this.#sounds().playFlutter(loudness * gust)));
  }

  #hear({ x, z }: THREE.Vector3, play: (loudness: number) => void): void {
    const loudness = this.#loudnessAt(x, z);
    if (loudness > 0) play(loudness);
  }

  #coo(at: THREE.Vector3): void {
    this.#hear(at, (loudness) => this.#sounds().playCoo(loudness));
  }

  #ring(x: number, y: number, z: number, colorHex: number, opacity: number, baseScale: number): void {
    this.#particles()?.spawn({ kind: "ring", x, y, z, vx: 0, vy: 0, vz: 0, colorHex, opacity, baseScale, grow: 2.6, spin: 0, maxAge: 0.7, rotX: Math.PI / 2 });
  }

  #splash(x: number, y: number, z: number): void {
    for (let i = 0; i < SPLASH.rings; i += 1) this.#ring(x, y + 0.012, z, SPLASH.tone, 0.75 - i * 0.2, 0.25 + i * 0.4);
    for (let i = 0; i < SPLASH.drops; i += 1) {
      const [turn, pace] = [(i / SPLASH.drops) * Math.PI * 2, 0.25 + Math.random() * 0.5];
      this.#particles()?.spawn({ kind: "spark", x, y: y + 0.03, z, vx: Math.cos(turn) * pace, vy: 0.9 + Math.random() * 1.1, vz: Math.sin(turn) * pace, colorHex: SPLASH.tone, opacity: 0.9, baseScale: 0.22, grow: 0, shrink: 0.75, spin: 3, maxAge: 0.24 + Math.random() * 0.16 });
    }
  }

  #trail([x, y, z]: ThingSpot["at"], dt: number): void {
    if (Math.random() < TRAIL.perSecond * dt) this.#particles()?.spawn({ kind: "smoke", x, y: y + 0.05, z, vx: 0, vy: 0, vz: 0, colorHex: 0xffffff, opacity: TRAIL.opacity, baseScale: TRAIL.size, grow: 0, shrink: 0.7, spin: 0, maxAge: TRAIL.seconds });
  }

  #glint([x, y, z]: readonly [number, number, number], ear: THREE.Vector3, dt: number): void {
    if (Math.random() > GLINT.perSecond * dt || Math.hypot(x - ear.x, z - ear.z) > GLINT.seenWithin) return;
    this.#particles()?.spawn({ kind: "spark", x, y: y + 0.03, z, vx: 0, vy: 0.03, vz: 0, colorHex: GLINT.tone, opacity: 1, baseScale: 0.35, grow: 0.9, spin: 5, maxAge: 0.5 });
  }

  #popBubble({ x, y, z }: THREE.Vector3, radius: number): void {
    const loudness = this.#loudnessAt(x, z);
    if (loudness > 0) this.#sounds().playBubblePop(loudness);
    const droplets = DROPLETS + Math.round(radius * DROPLETS_PER_METRE);
    for (let i = 0; i < droplets; i += 1) {
      const turn = (i / droplets) * Math.PI * 2;
      this.#particles()?.spawn({ kind: "spark", x: x + Math.cos(turn) * radius, y: y + Math.sin(turn) * radius, z, vx: Math.cos(turn) * 0.5, vy: Math.sin(turn) * 0.5, vz: 0, colorHex: 0xe6f4ff, opacity: 0.8, baseScale: 0.1, grow: 0, shrink: 0.7, spin: 4, maxAge: 0.2 });
    }
  }
}
