import * as THREE from "three";
import type { AcousticPoint } from "../audio/acoustics.ts";
import type { Ring } from "../audio/rings.ts";
import { markPassable } from "../physics/passable.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { CityPlan } from "./cityPlan.ts";

export type PlayRing = (ring: Ring, at?: AcousticPoint) => void;
export type EasterEggBurst = (x: number, y: number, z: number, count: number, colors: readonly number[]) => void;
import * as heard from "./easterEggSounds.ts";
import type { Garden } from "./gardener.ts";
import { WALK_WIDTH } from "./levels.ts";
import { MARKET_WIDTH } from "./marketSquare.ts";
import type { Neighbourhood } from "./neighbourhood.ts";
import { type Building, type Placement, toWorldSpot } from "./plan.ts";
import type { Shops } from "./shops.ts";
import { Bystander } from "./stepAside.ts";
import type { Wards } from "./wards.ts";

export type EasterEggBannerKind = "bonfire" | "wasted" | "cheat" | "toast";

export interface EasterEggBanner {
  readonly id: number;
  readonly kind: EasterEggBannerKind;
  readonly title: string;
  readonly subtitle?: string;
  readonly expiresAtMs: number;
}

export interface EasterEggFxState {
  readonly matrix: number;
  readonly golden: number;
  readonly wasted: number;
  readonly chaos: number;
  readonly bigHeadScale: number;
}

export interface EasterEggTriggerResult {
  readonly teleportTo?: { readonly x: number; readonly z: number };
}

const KONAMI_SEQUENCE = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "KeyB",
  "KeyA",
] as const;

const CHANGE_MY_MIND_TAKES = [
  "Tabs > Spaces — Change My Mind",
  "Deploy on Friday — Change My Mind",
  "It works on my machine — Change My Mind",
  "One more prompt fixes it — Change My Mind",
  "Pineapple belongs on pizza — Change My Mind",
] as const;

const HOGWARTS_HOUSES = [
  { name: "GRYFFINDOR!", motto: "Daring, nerve, and chivalry!", colors: [0xd92626, 0xf4c430] as const },
  { name: "SLYTHERIN!", motto: "Ambition and cunning — shipped in stealth.", colors: [0x1f8a4c, 0xc8d2dc] as const },
  { name: "RAVENCLAW!", motto: "Wit beyond measure is man's greatest treasure.", colors: [0x2663c9, 0xd49a4a] as const },
  { name: "HUFFLEPUFF!", motto: "Loyal, patient, and always reviews your PRs.", colors: [0xf4c430, 0x22252c] as const },
] as const;

const VALHEIM_MESSAGES = [
  "The bees are happy.",
  "You cannot teleport with Iron Ore!",
  "The ground is shaking...",
  "A foul smell from the swamp...",
  "Eikthyr rallies the creatures of the forest.",
] as const;

const DEADLOCK_PATRONS = [
  "+3,500 Souls · The Amber Hand is pleased.",
  "+3,500 Souls · The Sapphire Flame approves.",
  "Soul Secured! Denied the enemy laner!",
] as const;

const PORTAL_COOLDOWN_SEC = 2.4;
const MATRIX_DURATION_SEC = 12;
const GOLDEN_DURATION_SEC = 5;
const WASTED_DURATION_SEC = 2.4;
const CHAOS_DURATION_SEC = 15;
const TIME_JUMP_DURATION_SEC = 5.5;
const TARDIS_PULSE_SEC = 3.2;

export class KonamiTracker {
  #index = 0;

  push(code: string): boolean {
    if (code === KONAMI_SEQUENCE[this.#index]) {
      this.#index += 1;
      if (this.#index === KONAMI_SEQUENCE.length) {
        this.#index = 0;
        return true;
      }
      return false;
    }
    this.#index = this.#index === 2 && code === KONAMI_SEQUENCE[0] ? 2 : code === KONAMI_SEQUENCE[0] ? 1 : 0;
    return false;
  }
}

interface InteractiveSpot {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly reach: number;
  readonly hintY: number;
  readonly verb: string;
}

export const INTERACT_META = {
  delorean: { reach: 3.1, hintY: 1.85, verb: "Hit 88 MPH" },
  tardis: { reach: 2.3, hintY: 3.1, verb: "Dematerialize" },
  companion_cube: { reach: 2.0, hintY: 1.25, verb: "Hug Companion Cube" },
  dark_souls_bonfire: { reach: 2.3, hintY: 1.65, verb: "Light Bonfire" },
  shrek_outhouse: { reach: 2.4, hintY: 2.55, verb: "Open Outhouse" },
  monolith_2001: { reach: 2.6, hintY: 2.9, verb: "Touch Monolith" },
  red_balloon_grate: { reach: 2.1, hintY: 2.05, verb: "Peek into Grate" },
  forrest_gump_case: { reach: 2.0, hintY: 1.1, verb: "Open Chocolates" },
  sad_keanu_snack: { reach: 2.0, hintY: 1.0, verb: "Share Sandwich" },
  change_my_mind_desk: { reach: 2.3, hintY: 1.45, verb: "Debate" },
  matrix_pills: { reach: 1.9, hintY: 1.5, verb: "Take Red Pill" },
  pulp_briefcase: { reach: 1.9, hintY: 1.55, verb: "Open Briefcase" },
  twin_peaks_shrine: { reach: 1.9, hintY: 1.65, verb: "Damn Fine Coffee" },
  this_is_fine_dog: { reach: 1.9, hintY: 1.55, verb: "This Is Fine" },
  stonks_board: { reach: 1.9, hintY: 1.6, verb: "Check Portfolio" },
  doge_shrine: { reach: 1.9, hintY: 1.55, verb: "Much Wow" },
  twin_peaks_sign: { reach: 2.5, hintY: 2.5, verb: "Welcome to Twin Peaks" },
  twin_peaks_log: { reach: 1.9, hintY: 1.5, verb: "Ask the Log" },
  platform_934: { reach: 2.6, hintY: 2.65, verb: "Run at Platform 9¾" },
  sorting_hat_stand: { reach: 1.9, hintY: 1.6, verb: "Put on Sorting Hat" },
  deadlock_urn: { reach: 2.4, hintY: 2.0, verb: "Deliver Soul Urn" },
  deadlock_trooper: { reach: 1.9, hintY: 1.25, verb: "Secure Soul" },
  valheim_portal: { reach: 2.5, hintY: 2.6, verb: "Step into Portal" },
  valheim_runestone: { reach: 2.3, hintY: 2.3, verb: "Read Runestone" },
} satisfies Readonly<Record<string, { readonly reach: number; readonly hintY: number; readonly verb: string }>>;
const metaOf: Readonly<Record<string, { readonly reach: number; readonly hintY: number; readonly verb: string }>> = INTERACT_META;

function makePortalMesh(color: number, core: number): THREE.Group {
  const group = markPassable(new THREE.Group(), "hologram");
  const outerGeo = new THREE.TorusGeometry(0.68, 0.07, 10, 28);
  const outerMat = new THREE.MeshBasicMaterial({ color });
  const outer = new THREE.Mesh(outerGeo, outerMat);
  outer.scale.set(0.86, 1.38, 1);
  const innerGeo = new THREE.CircleGeometry(0.62, 24);
  const innerMat = new THREE.MeshBasicMaterial({ color: core, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const inner = new THREE.Mesh(innerGeo, innerMat);
  inner.scale.set(0.84, 1.35, 1);
  group.add(outer, inner);
  return group;
}

interface Portal {
  readonly mesh: THREE.Group;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly bystander: Bystander;
}

function openPortal(mesh: THREE.Group, y: number): Portal {
  const { x, z } = mesh.position;
  return { mesh, x, y, z, bystander: new Bystander({ x, y, z, rotY: mesh.rotation.y }, [0.64, 0.07], 2.04) };
}

function makeRoofPizza(building: Building): THREE.Group {
  const group = markPassable(new THREE.Group(), "light");
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.08, 16), new THREE.MeshStandardMaterial({ color: 0xe6ad5c }));
  const sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.09, 16), new THREE.MeshStandardMaterial({ color: 0xf4c84c }));
  sauce.position.y = 0.008;
  group.add(base, sauce);
  const pepMat = new THREE.MeshStandardMaterial({ color: 0xb82e24 });
  const pepGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 10);
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.24 + (i % 2) * 0.2;
    const pep = new THREE.Mesh(pepGeo, pepMat);
    pep.position.set(Math.cos(a) * r, 0.052, Math.sin(a) * r);
    group.add(pep);
  }
  const spot = toWorldSpot(building, building.w * 0.15, -building.d * 0.35);
  const roofY = building.floors * 3.05 + 1.05;
  group.position.set(spot.x, roofY, spot.z);
  group.rotation.set(0.32, building.rotY, 0.08);
  return group;
}

function makeGoose(): THREE.Group {
  const group = markPassable(new THREE.Group(), "insects");
  const white = new THREE.MeshStandardMaterial({ color: 0xf7f5ef });
  const orange = new THREE.MeshStandardMaterial({ color: 0xf27e24 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c22 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xf2c94c });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), white);
  body.scale.set(0.8, 0.72, 1.3);
  body.position.set(0, 0.28, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.3, 8), white);
  neck.position.set(0, 0.46, 0.18);
  neck.rotation.x = 0.28;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), white);
  head.position.set(0, 0.61, 0.24);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.14, 6), orange);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.59, 0.35);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.06, 8), brass);
  bell.position.set(0, 0.53, 0.39);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 6), orange);
    leg.position.set(s * 0.065, 0.1, 0);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), dark);
    eye.position.set(s * 0.055, 0.63, 0.28);
    group.add(leg, eye);
  }
  group.add(body, neck, head, beak, bell);
  return group;
}

function makeUfo(): { readonly root: THREE.Group; readonly beam: THREE.Mesh; readonly cow: THREE.Group; readonly lights: THREE.Group } {
  const root = markPassable(new THREE.Group(), "hologram");
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa6b4 });
  const domeMat = new THREE.MeshBasicMaterial({ color: 0x7ef7ff, transparent: true, opacity: 0.72 });
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.3, 0.48, 16), metal);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.5, 0.3, 16), metal);
  rim.position.y = -0.34;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), domeMat);
  dome.position.y = 0.2;
  const lights = new THREE.Group();
  const bulbGeo = new THREE.SphereGeometry(0.14, 6, 6);
  const bulbColors = [0x4dff88, 0x3be8ff, 0xff5fd2, 0xffe44d] as const;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const bulb = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: bulbColors[i % bulbColors.length]! }));
    bulb.position.set(Math.cos(a) * 2.1, -0.2, Math.sin(a) * 2.1);
    lights.add(bulb);
  }
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x4dff9e, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.5, 11.5, 16, 1, true), beamMat);
  beam.position.y = -6.1;

  const cow = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1e8 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x22252b });
  const cowBody = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 1.05), white);
  const cowHead = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.34), white);
  cowHead.position.set(0, 0.14, 0.62);
  const cowSpot = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.36), spotMat);
  cowSpot.position.set(0, 0.05, -0.1);
  cow.add(cowBody, cowHead, cowSpot);
  cow.position.y = -6.8;

  root.add(saucer, rim, dome, lights, beam, cow);
  return { root, beam, cow, lights };
}

function makeLightningBolt(from: THREE.Vector3, to: THREE.Vector3): THREE.Group {
  const group = markPassable(new THREE.Group(), "light");
  const segments = 9;
  const mat = new THREE.MeshBasicMaterial({ color: 0xd8faff });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x4de6ff, transparent: true, opacity: 0.45, depthWrite: false });
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(from, to, t);
    if (i > 0 && i < segments) {
      const jitter = Math.sin(i * 2.7) * 1.1;
      const jitterZ = Math.cos(i * 3.1) * 0.9;
      p.x += jitter;
      p.z += jitterZ;
    }
    points.push(p);
  }
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < segments; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    for (const [radius, m] of [[0.09, mat], [0.24, glowMat]] as const) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), m);
      seg.position.copy(mid);
      seg.quaternion.copy(quat);
      group.add(seg);
    }
  }
  group.visible = false;
  return group;
}

function makeFireTrails(delorean: InteractiveSpot): THREE.Group {
  const group = markPassable(new THREE.Group(), "light");
  group.position.set(delorean.x, delorean.y + 0.04, delorean.z);
  group.rotation.y = delorean.rotY;
  const outerMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const flameGeo = new THREE.PlaneGeometry(0.24, 5.4);
  flameGeo.rotateX(-Math.PI / 2);
  for (const side of [-0.74, 0.74]) {
    const outer = new THREE.Mesh(flameGeo, outerMat);
    outer.position.set(side, 0.02, -4.4);
    const core = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 5.0).rotateX(-Math.PI / 2), coreMat);
    core.position.set(side, 0.04, -4.4);
    group.add(outer, core);
  }
  group.visible = false;
  return group;
}

function spotsAmong(placements: readonly Placement[]): InteractiveSpot[] {
  return placements.flatMap(({ asset, x, y, z, rotY }) => {
    const meta = metaOf[asset];
    return meta ? [{ kind: asset, x, y, z, rotY, ...meta }] : [];
  });
}

const placementsIn = ({ fittings }: Shops): Placement[] => fittings.flat().map(({ placement }) => placement);

export class EasterEggs {
  readonly root = new THREE.Group();
  readonly #play: PlayRing;
  readonly #spots: InteractiveSpot[] = [];
  #spotsInQuarters: readonly InteractiveSpot[] = [];
  #open: Wards | null = null;
  readonly #konami = new KonamiTracker();
  readonly #portalBlue: Portal | null;
  readonly #portalOrange: Portal | null;
  readonly #delorean: InteractiveSpot | null;
  readonly #fireTrails: THREE.Group | null;
  readonly #lightning: THREE.Group | null;
  readonly #tardis: InteractiveSpot | null;
  readonly #tardisBeacon: THREE.Mesh | null;
  readonly #feather: THREE.Mesh | null;
  readonly #featherHome: THREE.Vector3 | null;
  readonly #monolith: InteractiveSpot | null;
  readonly #monolithPebbles: THREE.Mesh[] = [];
  readonly #goose: { readonly mesh: THREE.Group; readonly cx: number; readonly y: number; readonly cz: number; readonly r: number } | null;
  readonly #ufo: { readonly rig: ReturnType<typeof makeUfo>; readonly x: number; readonly y: number; readonly z: number } | null;
  readonly #snitch: { readonly mesh: THREE.Group; readonly x: number; readonly y: number; readonly z: number } | null;
  readonly #soulOrbs: { readonly meshes: readonly THREE.Mesh[]; readonly x: number; readonly y: number; readonly z: number } | null;
  readonly #valheimVortex: THREE.Mesh | null;

  #bannerSeq = 0;
  #banner: EasterEggBanner | null = null;
  #takeIndex = 0;
  #houseIndex = 0;
  #valheimIndex = 0;
  #deadlockIndex = 0;
  #portalCooldown = 0;
  #timeJumpLeft = 0;
  #tardisPulseLeft = 0;
  #matrixLeft = 0;
  #goldenLeft = 0;
  #wastedLeft = 0;
  #chaosLeft = 0;
  #gooseHonkCooldown = 0;
  #monolithCooldown = 0;
  #lastAutoJumpMinute = -1;

  constructor(plan: CityPlan, garden: Garden, shops: Shops, play: PlayRing) {
    this.#play = play;
    this.#spots.push(...spotsAmong([...plan.placements, ...garden.placements, ...placementsIn(shops)]));

    const delorean = this.#spots.find((s) => s.kind === "delorean") ?? null;
    this.#delorean = delorean;
    if (delorean) {
      this.#fireTrails = makeFireTrails(delorean);
      const church = plan.buildings.find((b) => b.kind === "church");
      const skyFrom = church
        ? new THREE.Vector3(church.x, 22, church.z)
        : new THREE.Vector3(delorean.x + 2, 24, delorean.z - 8);
      this.#lightning = makeLightningBolt(skyFrom, new THREE.Vector3(delorean.x, delorean.y + 1.15, delorean.z));
      this.root.add(this.#fireTrails, this.#lightning);
    } else {
      this.#fireTrails = null;
      this.#lightning = null;
    }

    const tardis = this.#spots.find((s) => s.kind === "tardis") ?? null;
    this.#tardis = tardis;
    if (tardis) {
      const beacon = markPassable(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0x7be0ff, transparent: true, opacity: 0, depthWrite: false }),
        ),
        "light",
      );
      beacon.position.set(tardis.x, tardis.y + 2.86, tardis.z);
      this.#tardisBeacon = beacon;
      this.root.add(beacon);
    } else {
      this.#tardisBeacon = null;
    }

    const cube = this.#spots.find((s) => s.kind === "companion_cube") ?? null;
    if (cube) {
      const orangeX = cube.x + 1.35;
      const orangeZ = cube.z + 0.55;
      const orangeMesh = makePortalMesh(0xff7b1c, 0xffb35c);
      orangeMesh.position.set(orangeX, cube.y + 1.02, orangeZ);
      orangeMesh.rotation.y = -0.7;
      this.#portalOrange = openPortal(orangeMesh, cube.y);

      const blueX = cube.x - (MARKET_WIDTH - WALK_WIDTH - 15.2);
      const blueZ = cube.z - 4.2;
      const blueMesh = makePortalMesh(0x1cb5ff, 0x7ce6ff);
      blueMesh.position.set(blueX, cube.y + 1.02, blueZ);
      blueMesh.rotation.y = 0.85;
      this.#portalBlue = openPortal(blueMesh, cube.y);

      this.root.add(orangeMesh, blueMesh);
      this.#spots.push(
        { kind: "portal_blue", x: blueX, y: cube.y, z: blueZ, rotY: 0, reach: 1.75, hintY: 2.15, verb: "Enter Blue Portal" },
        { kind: "portal_orange", x: orangeX, y: cube.y, z: orangeZ, rotY: 0, reach: 1.75, hintY: 2.15, verb: "Enter Orange Portal" },
      );
    } else {
      this.#portalBlue = null;
      this.#portalOrange = null;
    }

    const gump = this.#spots.find((s) => s.kind === "forrest_gump_case") ?? null;
    if (gump) {
      const feather = markPassable(
        new THREE.Mesh(
          new THREE.PlaneGeometry(0.24, 0.08),
          new THREE.MeshBasicMaterial({ color: 0xfffef8, side: THREE.DoubleSide }),
        ),
        "insects",
      );
      this.#featherHome = new THREE.Vector3(gump.x, gump.y + 1.35, gump.z);
      feather.position.copy(this.#featherHome);
      this.#feather = feather;
      this.root.add(feather);
    } else {
      this.#feather = null;
      this.#featherHome = null;
    }

    const monolith = this.#spots.find((s) => s.kind === "monolith_2001") ?? null;
    this.#monolith = monolith;
    if (monolith) {
      const rockGeo = new THREE.OctahedronGeometry(0.085, 0);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x1a1d26 });
      for (let i = 0; i < 8; i += 1) {
        const pebble = markPassable(new THREE.Mesh(rockGeo, rockMat), "insects");
        pebble.position.set(monolith.x, monolith.y + 0.12, monolith.z);
        this.#monolithPebbles.push(pebble);
        this.root.add(pebble);
      }
    }

    if (garden.pond) {
      const gooseMesh = makeGoose();
      const r = garden.pond.r + 0.85;
      gooseMesh.position.set(garden.pond.x + r, 0, garden.pond.z);
      this.#goose = { mesh: gooseMesh, cx: garden.pond.x, y: 0, cz: garden.pond.z, r };
      this.root.add(gooseMesh);
    } else {
      this.#goose = null;
    }

    const barn = plan.buildings.find((b) => b.kind === "barn");
    if (barn) {
      const rig = makeUfo();
      const y = 14.5;
      rig.root.position.set(barn.x, y, barn.z - barn.d * 0.5);
      this.#ufo = { rig, x: barn.x, y, z: barn.z - barn.d * 0.5 };
      this.root.add(rig.root);
    } else {
      this.#ufo = null;
    }

    const pizzaHouse = plan.buildings.find((b) => b.kind === "shop" && b.sign >= 0 && b.floors <= 3);
    if (pizzaHouse) {
      this.root.add(makeRoofPizza(pizzaHouse));
    }

    const platform = this.#spots.find((s) => s.kind === "platform_934") ?? null;
    if (platform) {
      const snitch = markPassable(new THREE.Group(), "insects");
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf7d046 }));
      const wingGeo = new THREE.PlaneGeometry(0.2, 0.05);
      const wingMat = new THREE.MeshBasicMaterial({ color: 0xfffdf2, side: THREE.DoubleSide });
      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.position.set(-0.11, 0.02, 0);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.set(0.11, 0.02, 0);
      snitch.add(ball, leftWing, rightWing);
      snitch.position.set(platform.x, platform.y + 2.2, platform.z);
      this.#snitch = { mesh: snitch, x: platform.x, y: platform.y + 2.2, z: platform.z };
      this.root.add(snitch);
    } else {
      this.#snitch = null;
    }

    const urn = this.#spots.find((s) => s.kind === "deadlock_urn") ?? null;
    if (urn) {
      const orbGeo = new THREE.SphereGeometry(0.095, 8, 8);
      const meshes = [0x3ef2e6, 0xffa834, 0x62fff6].map((color) => {
        const orb = markPassable(new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color })), "hologram");
        orb.position.set(urn.x, urn.y + 1.8, urn.z);
        this.root.add(orb);
        return orb;
      });
      this.#soulOrbs = { meshes, x: urn.x, y: urn.y + 1.75, z: urn.z };
    } else {
      this.#soulOrbs = null;
    }

    const vPortal = this.#spots.find((s) => s.kind === "valheim_portal") ?? null;
    if (vPortal) {
      const vortex = markPassable(
        new THREE.Mesh(
          new THREE.CircleGeometry(0.88, 20),
          new THREE.MeshBasicMaterial({ color: 0xff7722, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
        ),
        "hologram",
      );
      vortex.position.set(vPortal.x, vPortal.y + 1.36, vPortal.z);
      vortex.rotation.y = vPortal.rotY;
      this.#valheimVortex = vortex;
      this.root.add(vortex);
    } else {
      this.#valheimVortex = null;
    }
  }

  get banner(): EasterEggBanner | null {
    return this.#banner;
  }

  get fx(): EasterEggFxState {
    const ramp = (left: number, total: number) => (left <= 0 ? 0 : Math.min(1, left / Math.min(0.6, total * 0.25)));
    const chaos = ramp(this.#chaosLeft, CHAOS_DURATION_SEC);
    return {
      matrix: ramp(this.#matrixLeft, MATRIX_DURATION_SEC),
      golden: ramp(this.#goldenLeft, GOLDEN_DURATION_SEC),
      wasted: ramp(this.#wastedLeft, WASTED_DURATION_SEC),
      chaos,
      bigHeadScale: 1 + chaos * 1.15,
    };
  }

  follow({ open, town }: Pick<Neighbourhood, "open" | "town">): void {
    if (open === this.#open) return;
    this.#open = open;
    this.#spotsInQuarters = spotsAmong(open.all.filter((ward) => ward !== town).flatMap(({ placements, shops }) => [...placements, ...placementsIn(shops)]));
  }

  hintNear(x: number, z: number): ThingHint | null {
    const spot = this.#findNearestSpot(x, z);
    if (!spot) return null;
    return { at: [spot.x, spot.y + spot.hintY, spot.z], keys: [["E", spot.verb]] };
  }

  onKeyCode(code: string, nowMs: number, player?: { readonly x: number; readonly z: number }, burst?: EasterEggBurst): boolean {
    if (!this.#konami.push(code)) return false;
    this.#chaosLeft = CHAOS_DURATION_SEC;
    this.#timeJumpLeft = Math.max(this.#timeJumpLeft, TIME_JUMP_DURATION_SEC);
    this.#play(heard.KONAMI_FANFARE);
    this.#showBanner("cheat", "CHEAT ACTIVATED", "BIG HEAD + CHAOS MODE (15s)", nowMs, 3_600);
    if (player && burst) {
      burst(player.x, 1.4, player.z, 34, [0xff4fd8, 0x3be8ff, 0xffe44d, 0x4dff88]);
    }
    return true;
  }

  triggerWasted(nowMs: number, subtitle = "Respawning dignity..."): void {
    this.#wastedLeft = WASTED_DURATION_SEC;
    this.#play(heard.WASTED);
    this.#showBanner("wasted", "WASTED", subtitle, nowMs, 2_200);
  }

  interactNear(x: number, z: number, nowMs: number, burst?: EasterEggBurst): EasterEggTriggerResult | null {
    const spot = this.#findNearestSpot(x, z);
    if (!spot) return null;

    switch (spot.kind) {
      case "delorean":
        this.#timeJumpLeft = TIME_JUMP_DURATION_SEC;
        this.#play(heard.TIME_JUMP, spot);
        burst?.(spot.x, spot.y + 0.8, spot.z, 36, [0x4df4ff, 0xff8c2b, 0xffe46b, 0xffffff]);
        this.#showBanner("toast", "⚡ 1.21 GIGAWATTS!", "88 MPH — Where we're going, we don't need roads.", nowMs, 3_400);
        return {};
      case "tardis":
        this.#tardisPulseLeft = TARDIS_PULSE_SEC;
        this.#play(heard.TARDIS_VWORP, spot);
        burst?.(spot.x, spot.y + 1.6, spot.z, 26, [0x4cb8ff, 0xd8f5ff, 0x1a5cb8]);
        this.#showBanner("toast", "TARDIS", "It's bigger on the inside. Allons-y!", nowMs, 3_000);
        return {};
      case "portal_blue":
        return this.#teleportVia("blue", nowMs, burst);
      case "portal_orange":
        return this.#teleportVia("orange", nowMs, burst);
      case "companion_cube":
        this.#play(heard.MEME_POP, spot);
        burst?.(spot.x, spot.y + 0.85, spot.z, 20, [0xff5fa2, 0xffa8cc, 0xffffff]);
        this.#showBanner("toast", "♥ COMPANION CUBE", "The cake is a lie. The Cube will never threaten to stab you.", nowMs, 3_200);
        return {};
      case "dark_souls_bonfire":
        this.#play(heard.BONFIRE_LIT, spot);
        burst?.(spot.x, spot.y + 0.65, spot.z, 32, [0xff8b2e, 0xffdc6b, 0xff4518, 0xfff5d6]);
        this.#showBanner("bonfire", "BONFIRE LIT", "Estus Flasks restored", nowMs, 3_400);
        return {};
      case "shrek_outhouse":
        this.#play(heard.ALL_STAR_RIFF, spot);
        burst?.(spot.x, spot.y + 1.2, spot.z, 28, [0x7cc936, 0xb8e858, 0x568228]);
        this.#showBanner("toast", "SOMEBODY ONCE TOLD ME", "What are you doing in my swamp?!", nowMs, 3_200);
        return {};
      case "monolith_2001":
        this.#play(heard.ZARATHUSTRA, spot);
        burst?.(spot.x, spot.y + 1.5, spot.z, 22, [0xffffff, 0x99ccff, 0xffe48f]);
        this.#showBanner("toast", "2001", "My God, it's full of stars...", nowMs, 3_400);
        return {};
      case "red_balloon_grate":
        this.#play(heard.MEME_POP, spot);
        burst?.(spot.x, spot.y + 1.4, spot.z, 16, [0xd92626, 0xff6b6b]);
        this.#showBanner("toast", "🎈 Hiya Georgie...", "We all float down here.", nowMs, 3_000);
        return {};
      case "forrest_gump_case":
        this.#play(heard.MEME_POP, spot);
        burst?.(spot.x, spot.y + 0.9, spot.z, 16, [0xfffef8, 0xf2c94c]);
        this.#showBanner("toast", "FORREST GUMP", "Life is like a box of chocolates. You never know what you're gonna get.", nowMs, 3_400);
        return {};
      case "sad_keanu_snack":
        this.#play(heard.MEME_POP, spot);
        this.#showBanner("toast", "SAD KEANU", "You're breathtaking!", nowMs, 2_800);
        return {};
      case "change_my_mind_desk": {
        this.#play(heard.MEME_POP, spot);
        const take = CHANGE_MY_MIND_TAKES[this.#takeIndex % CHANGE_MY_MIND_TAKES.length]!;
        this.#takeIndex += 1;
        this.#showBanner("toast", "☕ CHANGE MY MIND", take, nowMs, 3_200);
        return {};
      }
      case "matrix_pills": {
        const enable = this.#matrixLeft <= 0;
        this.#matrixLeft = enable ? MATRIX_DURATION_SEC : 0;
        this.#play(enable ? heard.RED_PILL : heard.BLUE_PILL, spot);
        burst?.(spot.x, spot.y + 1.0, spot.z, 26, enable ? [0x38ff7a, 0x129944, 0xd4ffe2] : [0x267dff, 0x9ac5ff]);
        this.#showBanner(
          "toast",
          enable ? "💊 RED PILL" : "💊 BLUE PILL",
          enable ? "Welcome to the real world. Follow the white rabbit." : "The story ends, you wake up in your bed.",
          nowMs,
          3_400,
        );
        return {};
      }
      case "pulp_briefcase":
        this.#goldenLeft = GOLDEN_DURATION_SEC;
        this.#play(heard.ANGELIC_CHOIR, spot);
        burst?.(spot.x, spot.y + 1.05, spot.z, 28, [0xffdd57, 0xfff4b8, 0xf59e0b]);
        this.#showBanner("toast", "✨ THE BRIEFCASE", "Vincent, we happy? — Yeah, we happy.", nowMs, 3_400);
        return {};
      case "twin_peaks_shrine":
        this.#play(heard.RED_ROOM, spot);
        this.#showBanner("toast", "☕ ROOM 315", "Damn fine cup of coffee. The owls are not what they seem.", nowMs, 3_400);
        return {};
      case "this_is_fine_dog":
        this.#play(heard.THIS_IS_FINE, spot);
        burst?.(spot.x, spot.y + 1.0, spot.z, 20, [0xff7b24, 0xffe054, 0xff3b1f]);
        this.#showBanner("toast", "🔥 THIS IS FINE", "I'm okay with the events that are unfolding currently.", nowMs, 3_200);
        return {};
      case "stonks_board":
        this.#play(heard.STONKS, spot);
        burst?.(spot.x, spot.y + 1.1, spot.z, 22, [0x2fd668, 0x9bffbc, 0x5ce1ff]);
        this.#showBanner("toast", "📈 STONKS", "Answer to life, the universe, and everything: 42. Say my name.", nowMs, 3_400);
        return {};
      case "doge_shrine":
        this.#play(heard.MEME_POP, spot);
        burst?.(spot.x, spot.y + 1.0, spot.z, 20, [0xe5b75a, 0xd62e2e, 0x5ce1ff]);
        this.#showBanner("toast", "🐕 MUCH WOW", "SUCH OFFICE. VERY CODE. Red looks kinda sus.", nowMs, 3_200);
        return {};
      case "twin_peaks_sign":
        this.#play(heard.TWIN_PEAKS_THEME, spot);
        burst?.(spot.x, spot.y + 1.6, spot.z, 18, [0x76f0a5, 0x29593a, 0xf5d78e]);
        this.#showBanner("toast", "🌲 WELCOME TO TWIN PEAKS", "Population 51,201. Diane, these are some damn fine Douglas firs.", nowMs, 3_600);
        return {};
      case "twin_peaks_log":
        this.#play(heard.RED_ROOM, spot);
        burst?.(spot.x, spot.y + 1.0, spot.z, 16, [0x76f0a5, 0x991f28, 0xf5d78e]);
        this.#showBanner("toast", "🪵 THE LOG LADY", "My log has something to tell you... Fire walk with me.", nowMs, 3_400);
        return {};
      case "platform_934":
        this.#play(heard.HOGWARTS_CHIME, spot);
        burst?.(spot.x, spot.y + 1.4, spot.z, 28, [0xf4c430, 0xfff5c0, 0xd92626]);
        this.#showBanner("toast", "🦉 PLATFORM 9¾", "Hogwarts Express departing! Best do it at a bit of a run.", nowMs, 3_400);
        return {};
      case "sorting_hat_stand": {
        const house = HOGWARTS_HOUSES[this.#houseIndex % HOGWARTS_HOUSES.length]!;
        this.#houseIndex += 1;
        this.#play(heard.HOGWARTS_CHIME, spot);
        burst?.(spot.x, spot.y + 1.2, spot.z, 24, house.colors);
        this.#showBanner("toast", `🧙 ${house.name}`, house.motto, nowMs, 3_400);
        return {};
      }
      case "deadlock_urn": {
        const line = DEADLOCK_PATRONS[this.#deadlockIndex % DEADLOCK_PATRONS.length]!;
        this.#deadlockIndex += 1;
        this.#play(heard.DEADLOCK_SOUL, spot);
        burst?.(spot.x, spot.y + 1.6, spot.z, 30, [0x3ef2e6, 0xf4c430, 0xffa834, 0xffffff]);
        this.#showBanner("toast", "🔮 SOUL URN DELIVERED", line, nowMs, 3_400);
        return {};
      }
      case "deadlock_trooper":
        this.#play(heard.DEADLOCK_SOUL, spot);
        burst?.(spot.x, spot.y + 0.85, spot.z, 22, [0x3ef2e6, 0xff8c2b, 0xffe46b]);
        this.#showBanner("toast", "🕯️ SOUL SECURED!", "Shoot the orb before the enemy denies it!", nowMs, 3_200);
        return {};
      case "valheim_portal": {
        const msg = VALHEIM_MESSAGES[this.#valheimIndex % VALHEIM_MESSAGES.length]!;
        this.#valheimIndex += 1;
        this.#play(heard.VALHEIM_HORN, spot);
        burst?.(spot.x, spot.y + 1.35, spot.z, 28, [0xff6e1f, 0xffc857, 0xff3b1f]);
        this.#showBanner("bonfire", "VALHEIM", msg, nowMs, 3_400);
        return {};
      }
      case "valheim_runestone":
        this.#play(heard.VALHEIM_HORN, spot);
        burst?.(spot.x, spot.y + 1.25, spot.z, 22, [0xff6e1f, 0xffdc78, 0x76c959]);
        this.#showBanner("toast", "🐝 HUGIN'S RUNESTONE", "The bees are happy. Odin watches from the meadow.", nowMs, 3_400);
        return {};
      default:
        return null;
    }
  }

  update(params: {
    readonly dt: number;
    readonly eye: THREE.Vector3;
    readonly focus: THREE.Vector3;
    readonly timeSec: number;
    readonly nowMs: number;
    readonly night: number;
    readonly clockMinute: number;
    readonly player: { readonly x: number; readonly z: number } | null;
    readonly burst?: EasterEggBurst;
  }): EasterEggTriggerResult | null {
    const { dt, eye, focus, timeSec, nowMs, night, clockMinute, player, burst } = params;

    if (this.#banner && nowMs >= this.#banner.expiresAtMs) this.#banner = null;
    this.#portalCooldown = Math.max(0, this.#portalCooldown - dt);
    this.#timeJumpLeft = Math.max(0, this.#timeJumpLeft - dt);
    this.#tardisPulseLeft = Math.max(0, this.#tardisPulseLeft - dt);
    this.#matrixLeft = Math.max(0, this.#matrixLeft - dt);
    this.#goldenLeft = Math.max(0, this.#goldenLeft - dt);
    this.#wastedLeft = Math.max(0, this.#wastedLeft - dt);
    this.#chaosLeft = Math.max(0, this.#chaosLeft - dt);
    this.#gooseHonkCooldown = Math.max(0, this.#gooseHonkCooldown - dt);
    this.#monolithCooldown = Math.max(0, this.#monolithCooldown - dt);

    if (this.#delorean && (clockMinute === 10 * 60 + 4 || clockMinute === 22 * 60 + 4) && clockMinute !== this.#lastAutoJumpMinute) {
      this.#lastAutoJumpMinute = clockMinute;
      this.#timeJumpLeft = TIME_JUMP_DURATION_SEC;
      this.#play(heard.TIME_JUMP, this.#delorean);
    }

    if (this.#fireTrails && this.#lightning) {
      const active = this.#timeJumpLeft > 0;
      this.#fireTrails.visible = active;
      if (active) {
        const flicker = 0.85 + 0.15 * Math.sin(timeSec * 36);
        this.#fireTrails.scale.set(1, 1, flicker);
      }
      const boltWindow = this.#timeJumpLeft > TIME_JUMP_DURATION_SEC - 0.95;
      this.#lightning.visible = boltWindow && Math.sin(timeSec * 65) > -0.2;
    }

    if (this.#tardisBeacon) {
      const mat = this.#tardisBeacon.material as THREE.MeshBasicMaterial;
      if (this.#tardisPulseLeft > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 12);
        mat.opacity = 0.25 + pulse * 0.55;
        const s = 0.8 + pulse * 0.85;
        this.#tardisBeacon.scale.set(s, s, s);
      } else {
        mat.opacity = night * (0.14 + 0.1 * Math.sin(timeSec * 2.2));
        this.#tardisBeacon.scale.set(0.55, 0.55, 0.55);
      }
    }

    let portalResult: EasterEggTriggerResult | null = null;
    if (this.#portalBlue && this.#portalOrange) {
      for (const p of [this.#portalBlue, this.#portalOrange]) {
        p.mesh.children[1]!.rotation.z = timeSec * 2.6;
        const breathe = 1 + Math.sin(timeSec * 3.2) * 0.04;
        p.bystander.react(eye, focus, dt);
        p.mesh.scale.set(breathe, breathe, 1).multiplyScalar(p.bystander.size);
      }
      if (player && this.#portalCooldown <= 0) {
        if (Math.hypot(player.x - this.#portalBlue.x, player.z - this.#portalBlue.z) < 0.85) {
          portalResult = this.#teleportVia("blue", nowMs, burst);
        } else if (Math.hypot(player.x - this.#portalOrange.x, player.z - this.#portalOrange.z) < 0.85) {
          portalResult = this.#teleportVia("orange", nowMs, burst);
        }
      }
    }

    if (this.#feather && this.#featherHome) {
      this.#feather.position.set(
        this.#featherHome.x + Math.sin(timeSec * 0.9) * 0.32,
        this.#featherHome.y + Math.sin(timeSec * 1.45) * 0.24,
        this.#featherHome.z + Math.cos(timeSec * 0.75) * 0.28,
      );
      this.#feather.rotation.set(Math.sin(timeSec * 1.6) * 0.4, timeSec * 0.7, Math.cos(timeSec * 1.2) * 0.5);
    }

    if (this.#monolith && this.#monolithPebbles.length > 0) {
      const dist = player ? Math.hypot(player.x - this.#monolith.x, player.z - this.#monolith.z) : 99;
      const lift = Math.max(0, Math.min(1, (8 - dist) / 5));
      if (dist < 4.5 && this.#monolithCooldown <= 0) {
        this.#monolithCooldown = 25;
        this.#play(heard.ZARATHUSTRA, this.#monolith);
      }
      this.#monolithPebbles.forEach((pebble, i) => {
        const ang = timeSec * (0.6 + lift * 1.1) + (i / this.#monolithPebbles.length) * Math.PI * 2;
        const rad = 0.85 + (i % 3) * 0.28;
        pebble.position.set(
          this.#monolith!.x + Math.cos(ang) * rad,
          this.#monolith!.y + 0.1 + lift * (0.7 + (i % 4) * 0.45 + Math.sin(timeSec * 2 + i) * 0.18),
          this.#monolith!.z + Math.sin(ang) * rad,
        );
        pebble.rotation.set(timeSec + i, timeSec * 0.7, i);
      });
    }

    if (this.#goose) {
      const ang = timeSec * 0.28;
      const gx = this.#goose.cx + Math.cos(ang) * this.#goose.r;
      const gz = this.#goose.cz + Math.sin(ang) * this.#goose.r;
      this.#goose.mesh.position.set(gx, this.#goose.y + Math.abs(Math.sin(timeSec * 6.5)) * 0.04, gz);
      this.#goose.mesh.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
      if (player && this.#gooseHonkCooldown <= 0 && Math.hypot(player.x - gx, player.z - gz) < 2.2) {
        this.#gooseHonkCooldown = 6;
        this.#play(heard.GOOSE_HONK, this.#goose.mesh.position);
        burst?.(gx, 0.75, gz, 10, [0xffffff, 0xf2c94c]);
        this.#showBanner("toast", "🦢 HONK!", "Peace was never an option.", nowMs, 2_200);
      }
    }

    if (this.#ufo) {
      const showUfo = night > 0.22 || this.#chaosLeft > 0;
      this.#ufo.rig.root.visible = showUfo;
      if (showUfo) {
        const { rig, x, y, z } = this.#ufo;
        rig.root.position.set(x + Math.sin(timeSec * 0.4) * 2.4, y + Math.sin(timeSec * 1.3) * 0.55, z + Math.cos(timeSec * 0.35) * 2.2);
        rig.lights.rotation.y = timeSec * 2.8;
        rig.cow.position.y = -6.5 + Math.sin(timeSec * 1.4) * 2.6;
        rig.cow.rotation.y = timeSec * 1.2;
        rig.cow.rotation.z = Math.sin(timeSec * 2.4) * 0.22;
        const beamMat = rig.beam.material as THREE.MeshBasicMaterial;
        beamMat.opacity = (0.18 + 0.08 * Math.sin(timeSec * 5)) * (this.#chaosLeft > 0 ? 1.4 : Math.min(1, night * 1.4));
      }
    }

    if (this.#snitch) {
      const { mesh, x, y, z } = this.#snitch;
      mesh.position.set(x + Math.sin(timeSec * 2.1) * 0.95, y + Math.sin(timeSec * 4.2) * 0.34, z + Math.sin(timeSec * 4.2) * 0.48);
      mesh.rotation.y = timeSec * 2.1;
      const flap = Math.sin(timeSec * 42) * 0.65;
      mesh.children[1]!.rotation.z = flap;
      mesh.children[2]!.rotation.z = -flap;
    }

    if (this.#soulOrbs) {
      const { meshes, x, y, z } = this.#soulOrbs;
      meshes.forEach((orb, i) => {
        const ang = timeSec * 1.65 + (i / meshes.length) * Math.PI * 2;
        const rad = 0.55 + (i % 2) * 0.14;
        orb.position.set(x + Math.cos(ang) * rad, y + Math.sin(timeSec * 2.8 + i * 1.7) * 0.22, z + Math.sin(ang) * rad);
      });
    }

    if (this.#valheimVortex) {
      this.#valheimVortex.rotation.z = -timeSec * 1.9;
      const mat = this.#valheimVortex.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.34 + 0.16 * Math.sin(timeSec * 4.5);
    }

    return portalResult;
  }

  dispose(): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.root.clear();
  }

  #teleportVia(from: "blue" | "orange", nowMs: number, burst?: EasterEggBurst): EasterEggTriggerResult | null {
    if (!this.#portalBlue || !this.#portalOrange) return null;
    const target = from === "blue" ? this.#portalOrange : this.#portalBlue;
    const origin = from === "blue" ? this.#portalBlue : this.#portalOrange;
    this.#portalCooldown = PORTAL_COOLDOWN_SEC;
    this.#play(heard.PORTAL_WHOOSH, origin);
    burst?.(origin.x, origin.y + 1.0, origin.z, 22, [0x1cb5ff, 0xff7b1c, 0xffffff]);
    burst?.(target.x, target.y + 1.0, target.z, 22, [0xff7b1c, 0x1cb5ff, 0xffffff]);
    this.#showBanner("toast", "🌀 THINKING WITH PORTALS", "Speedy thing goes in, speedy thing comes out.", nowMs, 2_400);
    return { teleportTo: { x: target.x + (from === "blue" ? 1.05 : -1.05), z: target.z + 0.4 } };
  }

  #findNearestSpot(x: number, z: number): InteractiveSpot | null {
    let best: InteractiveSpot | null = null;
    let bestDist = Infinity;
    for (const spot of [...this.#spots, ...this.#spotsInQuarters]) {
      const d = Math.hypot(spot.x - x, spot.z - z);
      if (d <= spot.reach && d < bestDist) {
        best = spot;
        bestDist = d;
      }
    }
    return best;
  }

  #showBanner(kind: EasterEggBannerKind, title: string, subtitle: string | undefined, nowMs: number, durationMs: number): void {
    this.#bannerSeq += 1;
    this.#banner = { id: this.#bannerSeq, kind, title, subtitle, expiresAtMs: nowMs + durationMs };
  }
}
