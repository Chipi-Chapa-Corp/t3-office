import * as THREE from "three";
import type { Air, Block, Elsewhere, LiveElsewhere, Names, Now } from "../../elsewhere/elsewhere.ts";
import { carry, HAND, holdOut, inHand, standAt, turnCrank } from "../../underneath/other_office/figures.ts";
import type { Guest, Piece, Ring } from "../../venues/venue.ts";
import { dissolved } from "../../world/cutaway.ts";
import { type Drift, flat, type FloorPiece } from "../../world/floors.ts";
import type { Vec } from "../../world/sculptor.ts";
import { pose } from "../../world/seatPoses.ts";
import { BELL, CRACKLE, HISS, TARDIS_VWORP, TICK, TILL, WIN } from "../sounds.ts";
import { FACES, type Flight, HOLDS, partnerOf, readVoyage, say, shoveAt, type Station, STATIONS, streakOf, TAKES_OFF, type Trouble, type Voyage, writeBrief } from "./flight.ts";
import { BOOM, BUZZ, CLOISTER, CLUNK, SMACK, SQUEAK, THROTTLE, THUD, VOICES } from "./noises.ts";
import { BOX, PORTS, writeParting, writeSighting } from "./ports.ts";
import { CHAIR, CONSOLE, DAIS, DOORWAY, faceTurn, GALLERY, HALL, HAT_STAND, HATCH, LAMPS_AT, MALLET_HOOK, onConsole, POSTS, ROTOR, SCANNER, SELECTORS_ASIDE, SIDES_OF_HALL, SLOPE, slopeAt, STANDS, TABLE } from "./sizes.ts";

const UPRIGHT = Math.PI / 2;
const [PIPS, PUFFS, SPARKS] = [4, 5, 7] as const;
const MOST_DEEDS = 360;
const OVER_THE_SILL = HALL.apothem + 0.45;
const PLAIN = 0xffffff;
const [UNLIT, LIT, DARK] = [0, 2, 4096] as const;
const RECORD = "record";
const NEAR_HAND = 1.25;
const DARK_FOR = 0.45;

const numbered = <Name extends string, Value>(name: Name, count: number, value: (i: number) => Value) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${name}${i}`, value(i)])) as Record<`${Name}${number}`, Value>;

const PANELS = Array.from({ length: SIDES_OF_HALL }, (_, i) => (i * Math.PI * 2) / SIDES_OF_HALL);
const [, ...WALLS] = PANELS;
const stationsOf = (kind: Trouble["kind"]): Station[] => STATIONS.flatMap((each, station) => (each === kind ? [station] : []));
const [VALVES, FUSES, BRAKES, LEVERS] = [stationsOf("turn"), stationsOf("hit"), stationsOf("hold"), stationsOf("pair")];

const strips = (radius: number, count: number, rise: number): FloorPiece[] =>
  Array.from({ length: count }, (_, i) => {
    const [x0, x1] = [-radius + (2 * radius * i) / count, -radius + (2 * radius * (i + 1)) / count];
    const deep = Math.sqrt(radius ** 2 - Math.min(Math.abs(x0 + x1) / 2, radius) ** 2);
    return flat({ x0, x1, z0: -deep, z1: deep }, rise);
  });
const { front, half, height, stair, steps, tread } = GALLERY;
const FLOORS: readonly FloorPiece[] = [
  flat({ x0: -HALL.apothem, x1: HALL.apothem, z0: -front, z1: HALL.apothem }, 0),
  flat({ x0: -DOORWAY.half, x1: DOORWAY.half, z0: HALL.apothem, z1: HALL.apothem + DOORWAY.deep }, 0),
  flat({ x0: -half, x1: half, z0: -HALL.apothem, z1: -front }, height),
  ...strips(DAIS.radius, 18, DAIS.height),
  ...[-1, 1].flatMap((side) => Array.from({ length: steps - 1 }, (_, i) => {
    const out = -front + (steps - 1 - i) * tread;
    return flat({ x0: Math.min(side * stair[0], side * stair[1]), x1: Math.max(side * stair[0], side * stair[1]), z0: out - tread, z1: out }, ((i + 1) * height) / steps);
  })),
];

const box = (x: readonly [number, number], y: readonly [number, number], z: readonly [number, number]): Block => ({ from: [x[0], y[0], z[0]], to: [x[1], y[1], z[1]] });
const { apothem } = HALL;
const [LOW, HIGH] = [-0.2, 7];
const SPACES = [[4.6, 4.6], [2.3, apothem], [apothem, 2.3], [5.5, 3.3], [3.3, 5.5], [apothem, apothem]].map(([x, z]) => ({ ...box([-x!, x!], [LOW, HIGH], [-z!, z! + (x === 2.3 ? DOORWAY.deep : 0)]), echo: 1.1 }));

const WARM: Air = { dark: 0.72, moon: 0, colour: 1, fog: { color: 0x1c110b, from: 14, to: 46 }, ambient: { color: 0xc89468, strength: 0.62 }, edge: { color: 0x7fd8cc, strength: 0.5 } };
const FLYING: Air = { ...WARM, ambient: { color: 0x9a8a78, strength: 0.5 }, edge: { color: 0x6ff0dc, strength: 0.95 } };
const DANGER: Air = { ...WARM, dark: 0.85, fog: { color: 0x200806, from: 10, to: 40 }, ambient: { color: 0xb0503c, strength: 0.42 }, edge: { color: 0xff5038, strength: 0.9 } };

const LANTERN = { reach: 10, color: 0xffb978, strength: 7 } as const;
const [ROTOR_LIGHT, FIRST_LANTERN, DOOR_LIGHT, READING_LIGHT, FIRST_RED] = [0, 1, 4, 5, 6] as const;
const BALL_BELOW = 2.09;
const LIGHTS = [
  { at: [0, 2.35, 0] as Vec, reach: 8, color: 0x7ff0dc, strength: 3 },
  ...LAMPS_AT.map(([x, y, z]) => ({ ...LANTERN, at: [x, y - BALL_BELOW, z] as Vec })),
  { at: [0, 1.9, apothem - 0.5] as Vec, reach: 4.5, color: 0xcfe8ff, strength: 2.2 },
  { at: [TABLE[0], 1.25, TABLE[2]] as Vec, reach: 3.4, color: 0xffb060, strength: 2.2 },
  ...[-1, 1].map((side) => ({ at: [side * 3.6, 3.2, 0.4] as Vec, reach: 9, color: 0xff3020, strength: 0 })),
];

const place = (at: Vec, turn: number, pitch = 0, roll = 0): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, turn, roll, "YXZ")).setPosition(...at);
const shift = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);
const spun = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));
const sized = (size: number): THREE.Matrix4 => new THREE.Matrix4().makeScale(size, size, size);
const spotIn = (matrix: THREE.Matrix4, x: number, y: number, z: number): Vec => new THREE.Vector3(x, y, z).applyMatrix4(matrix).toArray();

const isWall = (station: Station): boolean => station >= FACES;
const MOUNTS = STATIONS.map((_, station) => place(POSTS[station]!.at, POSTS[station]!.turn, isWall(station) ? UPRIGHT : SLOPE));
const asideOf = (aside: number): THREE.Matrix4 => place(onConsole(0, aside, CONSOLE.post, slopeAt(CONSOLE.post)), faceTurn(0), SLOPE);
const [SELECTOR, THROTTLE_AT] = [asideOf(-SELECTORS_ASIDE), asideOf(SELECTORS_ASIDE)];
const BEACONS = STATIONS.map((_, station) => (isWall(station) ? MOUNTS[station]!.clone().multiply(shift(0, 0.02, -0.8)) : place(onConsole(station, 0, 0.5, slopeAt(0.5)), faceTurn(station), SLOPE)));
const PIP_ROW = { out: 0.235, up: 0.022, apart: 0.08 } as const;

const HIDDEN: Vec = [0, -40, 0];
const hidden = (asset: string): Piece => ({ asset, at: HIDDEN });
const onPost = (asset: string, station: Station): Piece => ({ asset, at: POSTS[station]!.at, turn: POSTS[station]!.turn });

const MOVING = {
  ...numbered("roundels", WALLS.length, (i): Piece => ({ asset: "roundels", at: [0, 0, 0], turn: WALLS[i]! })),
  ...numbered("lantern", LAMPS_AT.length, (i): Piece => ({ asset: "lantern", at: LAMPS_AT[i]! })),
  ...numbered("leaf", 2, (i): Piece => ({ asset: "door_leaf", at: [i ? -DOORWAY.half : DOORWAY.half, 0, apothem + 0.12], turn: Math.PI, scale: [i ? -1 : 1, 1, 1] })),
  ...numbered("beacon", STATIONS.length, () => hidden("beacon")),
  ...numbered("wheel", VALVES.length, () => hidden("valve_wheel")),
  ...numbered("pip", VALVES.length * PIPS, () => hidden("pip")),
  ...numbered("puff", VALVES.length * PUFFS, () => hidden("puff")),
  ...numbered("spark", FUSES.length * SPARKS, () => hidden("spark")),
  ...numbered("lever", LEVERS.length, () => hidden("pair_lever")),
  ...numbered("brake", BRAKES.length, () => hidden("brake_handle")),
  ...numbered("alarm", BRAKES.length, () => hidden("alarm")),
  ...numbered("streak", 2, () => hidden("digit_0")),
  ...numbered("best", 2, () => hidden("digit_0")),
  rotor: { asset: "rotor", at: [0, ROTOR.foot + DAIS.height, 0] } as Piece,
  throttle: hidden("throttle"),
  selector: hidden("selector"),
  view: { asset: "view_home", at: HIDDEN } as Piece,
  mallet: hidden("mallet"),
  gadget: hidden("gadget"),
  hatch: { asset: "hatch", at: HATCH, turn: Math.PI / 4 } as Piece,
  hat_stand: { asset: "hat_stand", at: HAT_STAND, turn: 1.27 } as Piece,
};

interface BoxNames extends Names {
  readonly moving: keyof typeof MOVING;
  readonly gate: "door";
  readonly footing: `floor${number}`;
  readonly voice: keyof typeof VOICES;
  readonly arrival: "start";
}

const GLASS = Array.from({ length: 6 }, (_, i) => {
  const turn = faceTurn(i);
  const away = ROTOR.radius + 0.02;
  return { at: [Math.sin(turn) * away, 2.45, Math.cos(turn) * away] as Vec, size: [away * 1.155, 1.72] as const, turn };
});

const ease = (share: number): number => {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
};
const jitter = (seed: number): number => {
  const wave = Math.sin(seed * 12.9898) * 43758.5453;
  return wave - Math.floor(wave);
};
const near = (you: Guest, at: Vec, reach: number): boolean => Math.hypot(you.at[0] - at[0], you.at[2] - at[2]) < reach && Math.abs(you.at[1] - at[1]) < 0.7;
const VERBS: Readonly<Record<Trouble["kind"], string>> = { turn: "Turn", hit: "Hit it", hold: "Hold on", pair: "Pull" };

class LiveBox {
  readonly #live: LiveElsewhere<BoxNames>;
  readonly #shown = new Map<BoxNames["moving"], boolean>();
  #before: Voyage | null = null;
  #heard = 0;
  #clock = 0;
  #wasAt = 0;
  #swaying: Flight["since"] | null = null;
  #doorOpen = 0;
  #boomedAt = -Infinity;
  #hatchLift = 0;
  #letGo = 0;

  constructor(live: LiveElsewhere<BoxNames>) {
    this.#live = live;
  }

  step({ clock, dt, guests }: Now): void {
    [this.#wasAt, this.#clock] = [this.#clock || clock, clock];
    const told = this.#live.log.read();
    const voyage = readVoyage(this.#live.brief, told, clock);
    const { flight } = voyage;
    const you = guests.find(({ isYou }) => isYou);
    const isScribe = you !== undefined && guests.every(({ id }) => you.id <= id);
    this.#listen(voyage, told.length);
    this.#sway(flight);
    this.#lightHall(voyage);
    this.#turnRotor(flight);
    this.#showScreen(voyage);
    this.#workConsole(voyage);
    for (const [station] of STATIONS.entries()) this.#showStation(station, voyage);
    this.#carryTools(voyage, guests);
    this.#moveDoor(flight, dt);
    if (isScribe) this.#keepNotes(voyage, told.length);
    this.#live.bid(flight || voyage.berth === null ? null : writeParting({ port: voyage.berth, isCrash: voyage.isCrash, wins: voyage.wins }));
    if (you) this.#act(you, voyage, guests);
    this.#before = voyage;
  }

  #act(you: Guest, voyage: Voyage, guests: readonly Guest[]): void {
    const { flight, heading, berth, isHatchOpen } = voyage;
    const offer = (at: Vec, verb: string, what: string) => this.#live.offer({ at, verb, press: () => this.#live.log.tell(what) });
    if (you.at[2] > OVER_THE_SILL) return this.#live.leave();
    const holder = guests.find(({ id }) => id === voyage.mallet);
    const hasMallet = holder?.id === you.id;
    if (!holder && near(you, [MALLET_HOOK[0], 0, MALLET_HOOK[2]], NEAR_HAND)) offer(MALLET_HOOK, "Take the mallet", say("mallet"));
    if (!isHatchOpen) offer([HATCH[0], 0.3, HATCH[2]], "Lift the grating", say("hatch"));
    else if (!guests.some(({ id }) => id === voyage.gadget)) offer([HATCH[0], 0.3, HATCH[2]], "Take the thing that hums", say("gadget"));
    if (!flight) {
      const next = [1, 2].map((ahead) => (heading + ahead) % PORTS.length).find((port) => port !== berth)!;
      offer(spotIn(SELECTOR, 0, 0.1, 0), "Somewhere else", say("to", next));
      offer(spotIn(THROTTLE_AT, 0, 0.2, 0), "Throw the lever", say("go"));
      return;
    }
    for (const trouble of flight.open) {
      const { station, kind, grabbed } = trouble;
      for (const each of kind === "pair" ? [station, partnerOf(station)] : [station]) {
        if (!near(you, STANDS[each]!, NEAR_HAND)) continue;
        const { at } = POSTS[each]!;
        const isHummable = kind === "hit" ? !hasMallet : kind === "pair" && trouble.pulled.length === 0;
        if (isHummable && voyage.gadget === you.id && !flight.isBuzzed) offer(at, "Hum at it", say("buzz", each));
        else if (kind === "hold") {
          if (!grabbed) offer(at, VERBS.hold, say("grab", each));
        } else if (kind === "hit" && !hasMallet) {
          if (holder && near(you, holder.at, NEAR_HAND)) offer(at, "Borrow the mallet", say("mallet"));
        } else if (kind !== "pair" || !trouble.pulled.includes(each)) offer(at, VERBS[kind], say("do", each));
      }
    }
    const held = flight.open.find(({ grabbed }) => grabbed?.who === you.id);
    if (!held || held.grabbed!.at === this.#letGo || near(you, STANDS[held.station]!, NEAR_HAND)) return;
    this.#letGo = held.grabbed!.at;
    this.#live.log.tell(say("let", held.station));
  }

  #keepNotes(voyage: Voyage, deeds: number): void {
    const { flight, berth, since } = voyage;
    const sighting = flight ? writeSighting({ isUp: true, since: flight.since }) : berth === null ? "" : writeSighting({ isUp: false, since, port: berth });
    if ((this.#live.notes.read(BOX.flightNote)?.work ?? "") !== sighting && this.#before) this.#live.notes.write(BOX.flightNote, sighting);
    if (streakOf(voyage) > this.#best) this.#live.notes.write(RECORD, String(streakOf(voyage)));
    if (!flight && deeds > MOST_DEEDS) this.#live.log.restart(writeBrief(voyage));
  }

  get #best(): number {
    return Number(this.#live.notes.read(RECORD)?.work ?? 0);
  }

  #listen(voyage: Voyage, count: number): void {
    const { flight, last } = voyage;
    const middle: Vec = [0, 1.8, 0];
    if (this.#before) {
      const { flight: was } = this.#before;
      for (const { what } of this.#live.log.read().slice(this.#heard)) this.#answer(what);
      if (flight && !was) this.#live.play(THROTTLE, middle);
      if (flight && was) {
        for (const { station } of flight.open.filter(({ at }) => at > this.#wasAt)) this.#live.play(CLUNK, POSTS[station]!.at);
        if (flight.mended.length > was.mended.length) this.#live.play(TILL, middle);
        if (flight.blown.length > was.blown.length) this.#boom(POSTS[flight.blown.at(-1)!.station]!.at);
        for (const { station, kind } of flight.open) {
          const every = kind === "hold" ? 0.55 : kind === "hit" ? 0.7 : 0.9;
          if (this.#passes(every, station)) this.#live.play(kind === "hold" ? BELL : kind === "hit" ? CRACKLE : kind === "turn" ? HISS : TICK, POSTS[station]!.at);
        }
        if (flight.shields === 1 && this.#passes(2.4)) this.#live.play(CLOISTER, [0, 6, 0]);
        if (shoveAt(flight, this.#clock) && !shoveAt(flight, this.#wasAt)) this.#live.play(THUD, [0, 0, 0]);
        if (this.#passes(2.1)) this.#live.play(TARDIS_VWORP, middle);
      }
      if (!flight && was && last) {
        this.#live.play(THUD, middle);
        if (last.isLost) this.#boom(middle);
        else this.#live.play(WIN, middle);
      }
    }
    this.#heard = count;
  }

  #answer(what: string): void {
    const [verb, about] = what.split(" ");
    const at = POSTS[Number(about)]!.at;
    const kind = STATIONS[Number(about)]!;
    const answers: Readonly<Record<string, Ring>> = { do: kind === "turn" ? SQUEAK : kind === "hit" ? SMACK : THROTTLE, grab: CLUNK, let: CLUNK, buzz: BUZZ };
    if (verb === "to") this.#live.play(TICK, POSTS[0]!.at);
    else if (verb === "mallet" || verb === "gadget") this.#live.play(CLUNK, MALLET_HOOK);
    else if (verb === "hatch") this.#live.play(CLUNK, HATCH);
    else if (answers[verb!]) this.#live.play(answers[verb!]!, at);
  }

  #passes(every: number, phase = 0): boolean {
    return Math.floor(this.#clock / every + phase * 0.37) !== Math.floor(this.#wasAt / every + phase * 0.37);
  }

  #boom(at: Vec): void {
    this.#boomedAt = this.#clock;
    this.#live.play(BOOM, at);
  }

  #sway(flight: Flight | null): void {
    const { angle, push } = (flight && shoveAt(flight, this.#clock)) ?? { angle: 0, push: 0 };
    const shudder = flight ? 0.006 * Math.sin(this.#clock * 5.1) + 0.004 * Math.sin(this.#clock * 11.7) : 0;
    this.#live.tilt(shudder + push * 0.075 * Math.sign(Math.cos(angle * 7)));
    const swing = flight ? 0.09 : 0.012;
    LAMPS_AT.forEach((at, i) => this.#live.pose(`lantern${i}`, place(at, 0, swing * Math.sin(this.#clock * 1.7 + i) + push * 0.3 * Math.cos(angle), swing * Math.cos(this.#clock * 1.3 + i * 2) + push * 0.3 * Math.sin(angle))));
    this.#live.pose("hat_stand", place(HAT_STAND, 1.27, push * 0.14 * Math.cos(angle), push * 0.14 * Math.sin(angle)));
    if (this.#swaying === (flight?.since ?? null)) return;
    this.#swaying = flight?.since ?? null;
    const drift = flight && ((clock: number): Drift => {
      const shove = shoveAt(flight, clock);
      return shove ? { across: Math.sin(shove.angle) * shove.push * 1.7, out: Math.cos(shove.angle) * shove.push * 1.7 } : { across: 0, out: 0 };
    });
    FLOORS.forEach((floor, i) => this.#live.lay(`floor${i}`, drift ? { ...floor, drift } : floor));
  }

  #lightHall({ flight }: Voyage): void {
    const clock = this.#clock;
    const sinceBoom = clock - this.#boomedAt;
    const isDark = sinceBoom < DARK_FOR;
    const isDanger = flight !== null && flight.shields === 1;
    const flicker = sinceBoom < 1.6 && jitter(Math.floor(clock * 18)) < 0.4 ? 0.3 : 1;
    const warm = isDark ? 0 : flicker * (isDanger ? 0.25 : flight ? 0.75 : 1);
    LAMPS_AT.forEach((_, i) => {
      this.#live.shine(FIRST_LANTERN + i, LANTERN.strength * warm);
      this.#live.signal(`lantern${i}`, PLAIN, warm < 0.3 ? DARK : 0);
    });
    const breath = flight ? 0.5 + 0.5 * Math.sin(clock * 3) : 0.35 + 0.1 * Math.sin(clock * 0.8);
    this.#live.shine(ROTOR_LIGHT, isDark ? 0 : 2.6 + breath * (flight ? 6 : 1.4));
    this.#live.shine(DOOR_LIGHT, flight ? 0.4 : 2.2);
    this.#live.shine(READING_LIGHT, isDark ? 0 : 2.2);
    for (const i of [0, 1]) this.#live.shine(FIRST_RED + i, isDanger ? 5 + 4 * Math.sin(clock * 5.2) : 0);
    WALLS.forEach((_, i) => {
      const wave = flight ? 0.5 + 0.5 * Math.sin(clock * 4 - i * ((Math.PI * 4) / WALLS.length)) : 0.15 + 0.1 * Math.sin(clock * 0.7 + i);
      this.#live.signal(`roundels${i}`, PLAIN, isDark || (isDanger && wave < 0.35) ? DARK : wave * 0.6);
    });
    this.#live.breathe(isDanger ? DANGER : flight ? FLYING : WARM, 0.8);
    this.#live.sing("hum", flight ? 0.25 : 0.55);
    this.#live.sing("flight", flight ? 0.6 : 0);
    this.#live.sing("danger", isDanger ? 0.7 : 0);
  }

  #turnRotor(flight: Flight | null): void {
    const clock = this.#clock;
    const share = flight ? ease((clock - flight.since) / TAKES_OFF) : 0;
    const rise = share * ROTOR.rises * (0.5 - 0.5 * Math.cos((clock - (flight?.since ?? 0)) * 3));
    this.#live.pose("rotor", place([0, ROTOR.foot + DAIS.height + rise, 0], clock * (0.15 + share * 0.5)));
    this.#live.signal("rotor", PLAIN, share * (0.3 + rise * 1.6));
  }

  #showScreen(voyage: Voyage): void {
    const { flight, berth, heading } = voyage;
    const clock = this.#clock;
    const isChosen = !flight && (berth === null ? voyage.since > 0 : heading !== berth) && Math.floor(clock / 3) % 2 === 0;
    const port = flight?.port ?? (isChosen ? heading : berth);
    const isLost = flight !== null && Math.floor(clock * 0.8) % 3 !== 0;
    const asset = isLost ? "view_vortex" : port === null ? "view_home" : `view_${PORTS[port]!.asset}`;
    const roll = isLost ? clock * 1.8 : 0;
    this.#live.move("view", { asset, at: spotIn(place(SCANNER, 0, 0.3), 0, 0, 0.034), pitch: 0.3, roll });
    this.#count("streak", -0.22, streakOf(voyage));
    this.#count("best", 0.22, Math.max(this.#best, streakOf(voyage)));
  }

  #count(row: "streak" | "best", aside: number, value: number): void {
    for (const i of [0, 1]) this.#live.move(`${row}${i}`, { asset: `digit_${Math.floor(Math.min(99, value) / (i ? 1 : 10)) % 10}`, at: [aside + (i ? 0.055 : -0.055), 3.0, SCANNER[2] + 0.1 + 0.046] });
  }

  #workConsole({ flight, heading }: Voyage): void {
    const thrown = flight ? ease((this.#clock - flight.since) / 0.35) : 0;
    this.#live.pose("throttle", THROTTLE_AT.clone().multiply(spun(-0.7 + thrown * 1.4, 0, 0)));
    this.#live.pose("selector", SELECTOR.clone().multiply(spun(0, -((heading - 3) / PORTS.length) * Math.PI * 2 * 0.86, 0)));
  }

  #showStation(station: Station, { flight }: Voyage): void {
    const clock = this.#clock;
    const trouble = flight?.open.find((each) => each.station === station || (each.kind === "pair" && partnerOf(each.station) === station)) ?? null;
    const haste = trouble ? 1 - (trouble.deadline - clock) / (trouble.deadline - trouble.at) : 0;
    const isBlinking = trouble !== null && ((clock - trouble.at) * (1.6 + haste * haste * 5)) % 1 < 0.55;
    this.#live.pose(`beacon${station}`, BEACONS[station]!.clone().multiply(sized(isWall(station) ? 1.7 : 1.15)));
    this.#live.signal(`beacon${station}`, PLAIN, isBlinking ? LIT : UNLIT);
    const kind = STATIONS[station]!;
    if (kind === "turn") this.#showValve(station, trouble, haste);
    else if (kind === "hit") this.#showFuse(station, trouble);
    else if (kind === "pair") {
      const isPulled = trouble?.pulled.includes(station) ?? false;
      const twitch = trouble && !isPulled ? Math.sin(clock * 31) * 0.05 : 0;
      this.#live.pose(`lever${LEVERS.indexOf(station)}`, MOUNTS[station]!.clone().multiply(shift(0, 0.03, 0)).multiply(spun((isPulled ? 0.6 : -0.6) + twitch, 0, 0)));
    } else {
      const i = BRAKES.indexOf(station);
      const down = trouble?.grabbed ? ease((clock - trouble.grabbed.at) / HOLDS) : 0;
      const shake = trouble && !trouble.grabbed ? Math.sin(clock * 27) * 0.02 : 0;
      const mount = place(POSTS[station]!.at, POSTS[station]!.turn);
      this.#live.pose(`brake${i}`, mount.clone().multiply(shift(0, 0.12 - down * 0.6 + shake, 0)));
      this.#live.pose(`alarm${i}`, mount.multiply(shift(0, 0.42, 0.2)).multiply(spun(0, 0, trouble ? Math.sin(clock * 24) * 0.42 : 0)));
    }
  }

  #showValve(station: Station, trouble: Trouble | null, haste: number): void {
    const [i, mount, clock] = [VALVES.indexOf(station), MOUNTS[station]!, this.#clock];
    const turned = trouble ? trouble.turns - trouble.left : 0;
    this.#live.pose(`wheel${i}`, mount.clone().multiply(spun(0, -turned * 1.9 + (trouble ? Math.sin(clock * 19) * 0.03 : 0), 0)));
    for (let k = 0; k < PIPS; k += 1) {
      this.#live.pose(`pip${i * PIPS + k}`, mount.clone().multiply(shift((k - (PIPS - 1) / 2) * PIP_ROW.apart, PIP_ROW.up, PIP_ROW.out)));
      this.#live.signal(`pip${i * PIPS + k}`, PLAIN, trouble && k < trouble.left ? LIT : UNLIT);
    }
    for (let k = 0; k < PUFFS; k += 1) {
      const name = `puff${i * PUFFS + k}` as const;
      this.#show(name, trouble !== null && trouble.left > 0);
      if (!trouble) continue;
      const age = (clock * 0.9 + k / PUFFS) % 1;
      const side = k % 2 ? 0.2 : -0.2;
      const [x, y, z] = spotIn(mount, side + side * age * 1.2, 0.1 + age * 0.3, -0.12);
      this.#live.pose(name, place([x, y + age * (0.7 + haste * 0.7), z], k * 2 + clock * 0.6).multiply(sized((0.35 + age * 1.5) * (0.6 + haste * 0.7))));
      this.#live.signal(name, PLAIN, dissolved(0.2 + age * 0.8));
    }
  }

  #showFuse(station: Station, trouble: Trouble | null): void {
    const [i, clock] = [FUSES.indexOf(station), this.#clock];
    for (let k = 0; k < SPARKS; k += 1) {
      const name = `spark${i * SPARKS + k}` as const;
      this.#show(name, trouble !== null);
      if (!trouble) continue;
      const life = clock * 1.9 + k / SPARKS;
      const [age, seed] = [life % 1, Math.floor(life) * 7 + k];
      const [aside, ahead, up] = [(jitter(seed) - 0.5) * 1.5, 0.5 + jitter(seed + 1) * 0.6, jitter(seed + 2) * 0.7];
      const [x, y, z] = spotIn(MOUNTS[station]!, aside * age, 0.09 + ahead * age, -up * age);
      this.#live.pose(name, place([x, y - 1.6 * age * age, z], seed, age * 9, seed).multiply(sized(1.3 - age * 0.9)));
    }
  }

  #carryTools({ mallet, gadget, isHatchOpen, flight }: Voyage, guests: readonly Now["guests"][number][]): void {
    const clock = this.#clock;
    const bearer = guests.find(({ id }) => id === mallet);
    const struck = this.#live.log.read().findLast(({ who, what }) => who === mallet && FUSES.some((station) => what === say("do", station)))?.at ?? 0;
    const swing = Math.max(0, 1 - Math.abs(clock - struck / 1000 - 0.12) / 0.2);
    if (bearer) {
      this.#live.pose("mallet", standAt(inHand(bearer.at, bearer.turn, HAND.carrying), bearer.turn).multiply(spun(0.35 + swing * 1.5, 0, 0)));
      this.#live.bend(bearer, swing > 0 ? holdOut : carry);
    } else this.#live.pose("mallet", place(MALLET_HOOK, Math.PI));
    const wise = guests.find(({ id }) => id === gadget);
    this.#show("gadget", isHatchOpen);
    if (wise) this.#live.pose("gadget", standAt(inHand(wise.at, wise.turn, HAND.offering), wise.turn).multiply(spun(1.2, 0, 0)));
    else this.#live.pose("gadget", place([HATCH[0] + 0.12, 0.05, HATCH[2] - 0.05], 0.6, UPRIGHT));
    this.#show("gadget", isHatchOpen && (!wise || this.#isHumming(gadget!)));
    this.#hatchLift += ((isHatchOpen ? 1 : 0) - this.#hatchLift) * 0.12;
    this.#live.pose("hatch", place(HATCH, Math.PI / 4).multiply(shift(-0.62 * this.#hatchLift, 0.02 * this.#hatchLift, -0.3 * this.#hatchLift)).multiply(spun(0, 0.35 * this.#hatchLift, 0)));
    for (const guest of guests) {
      if (this.#isHumming(guest.id)) this.#live.bend(guest, holdOut);
      const held = flight?.open.find(({ grabbed }) => grabbed?.who === guest.id);
      if (held) this.#live.bend(guest, holdOut);
      const turnedAt = this.#live.log.read().findLast(({ who, what }) => who === guest.id && VALVES.some((station) => what === say("do", station)))?.at ?? 0;
      const since = clock - turnedAt / 1000;
      if (since < 0.5) this.#live.bend(guest, turnCrank(since * 2));
    }
  }

  #isHumming(guest: string): boolean {
    return this.#live.log.read().some(({ who, what, at }) => who === guest && what.startsWith("buzz") && this.#clock - at / 1000 < 0.9);
  }

  #moveDoor(flight: Flight | null, dt: number): void {
    this.#doorOpen = THREE.MathUtils.clamp(this.#doorOpen + (flight ? -dt * 3 : dt * 0.9), 0, 1);
    const swing = ease(this.#doorOpen) * 1.35;
    for (const i of [0, 1]) this.#live.pose(`leaf${i}`, place([i ? -DOORWAY.half : DOORWAY.half, 0, apothem + 0.12], Math.PI + (i ? swing : -swing)).multiply(new THREE.Matrix4().makeScale(i ? -1 : 1, 1, 1)));
    this.#live.bar("door", flight !== null);
  }

  #show(name: BoxNames["moving"], isShown: boolean): void {
    if (this.#shown.get(name) === isShown) return;
    this.#shown.set(name, isShown);
    this.#live.show(name, isShown);
  }
}

export default {
  next: [],
  brief: () => "",
  furnish: () => ({
    arrivals: { start: { at: [0, 0, apothem - 0.9], turn: Math.PI } },
    air: WARM,
    spaces: SPACES,
    floors: [],
    walls: [
      box([-DOORWAY.half - 0.3, DOORWAY.half + 0.3], [0, 3], [apothem + DOORWAY.deep, apothem + DOORWAY.deep + 0.3]),
      box([HAT_STAND[0] - 0.2, HAT_STAND[0] + 0.2], [0, 1.9], [HAT_STAND[2] - 0.2, HAT_STAND[2] + 0.2]),
    ],
    gates: { door: box([-DOORWAY.half, DOORWAY.half], [0, 3], [apothem, apothem + 0.24]) },
    footings: Object.fromEntries(FLOORS.map((floor, i) => [`floor${i}`, floor])),
    pieces: [
      ...["hall_floor", "dais", "dome", "gallery", "console_body", "mounts"].map((asset): Piece => ({ asset, at: [0, 0, 0] })),
      { asset: "door_wall", at: [0, 0, 0] },
      ...WALLS.map((turn): Piece => ({ asset: "wall", at: [0, 0, 0], turn })),
      ...PANELS.map((turn): Piece => ({ asset: "strut", at: [0, 0, 0], turn: turn + Math.PI / SIDES_OF_HALL })),
      onPost("wall_brake", 6),
      onPost("wall_brake", 7),
      onPost("wall_valve", 8),
      onPost("wall_fuse", 9),
      { asset: "hook", at: MALLET_HOOK, turn: Math.PI },
      { asset: "pit", at: HATCH, turn: Math.PI / 4 },
      { asset: "wing_chair", ...CHAIR },
      { asset: "reading_table", at: TABLE },
      { asset: "bookcase", at: [0, height, -apothem + 0.24] },
      { asset: "scanner_frame", at: SCANNER, pitch: 0.3 },
      { asset: "counter", at: [0, 2.96, SCANNER[2] + 0.1] },
    ],
    borrowed: [],
    moving: MOVING,
    panes: GLASS,
    seats: { wing_chair: [pose([0, 0.49, 0.02])] },
    keys: {},
    lights: LIGHTS,
    shafts: [],
    voices: VOICES,
  }),
  run: (live) => new LiveBox(live),
} satisfies Elsewhere<BoxNames>;

