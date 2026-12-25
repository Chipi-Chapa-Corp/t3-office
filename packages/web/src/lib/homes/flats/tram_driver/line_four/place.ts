import * as THREE from "three";
import type { Air, Companion, Elsewhere, LiveElsewhere, Now, Prop } from "../../../../elsewhere/elsewhere.ts";
import type { Piece } from "../../../../venues/venue.ts";
import { pose } from "../../../../world/seatPoses.ts";
import type { Vec } from "../../../../world/sculptor.ts";
import { ringOf, tone } from "../../../../audio/rings.ts";
import { BELL, GONG as STRIKE, NOTCH, RAIL_JOINT } from "../../../homes/tramHome.ts";
import { changeOrder, NOTCHES, type Order, readOrder, type Ride, rideAt, standsAt, writeOrder } from "./driving.ts";
import { TRAIN_FAR_BELOW } from "./farBelow.ts";
import { IRMA, restOnTheBench } from "./irma.ts";
import { TOGETHER } from "./name.ts";
import { atStop, dressings, isInSight, pieceFrom, type Scene, SCENES, SEEN_WITHIN, STOP_POLES } from "./scenery.ts";
import { VOICES } from "./score.ts";
import { BENCH, BRIDGE, CAR, CAVITY, CITY_LIGHTS, CONTROLLER, DOOR, FLOORS, FURNITURE, FURNITURE_NAMES, GONG, LOOP_STEPS, PLATFORM, ROLL, ROLL_HANDLE, STOOL, TRAY, VIAL, WALLS } from "./sizes.ts";
import { type Belonging, type Fact, isCalling, type Passenger, PASSENGER_NAMES, PASSENGERS, Story, type Whereabouts } from "./story.ts";
import { POINTS, spotOn, type Stop, STOP_NAMES, STOPS } from "./track.ts";

const DARK: Air = { dark: 1, moon: 0.35, colour: 0.95, fog: { color: 0x120d0a, from: 14, to: 52 }, ambient: { color: 0xa88a6c, strength: 0.5 }, edge: { color: 0xffc98a, strength: 0.25 } };
const SUNNY: Air = { ...DARK, fog: { color: 0x3a2814, from: 18, to: 58 }, ambient: { color: 0xe0b070, strength: 0.85 }, edge: { color: 0xffd28a, strength: 0.9 } };
const OVER_THE_GAP: Air = { ...DARK, fog: { color: 0x070a16, from: 30, to: 78 }, ambient: { color: 0x7484b8, strength: 0.55 }, edge: { color: 0x9ab0ff, strength: 0.5 } };
const LAST_STOP: Air = { ...DARK, fog: { color: 0x0d1210, from: 16, to: 50 }, ambient: { color: 0x9a9c88, strength: 0.5 }, edge: { color: 0xffe0a8, strength: 0.35 } };

const FACING_AHEAD = Math.PI / 2;
const DRIVING = -Math.PI / 2;
const CRANK = { up: 0.83, ahead: 2.4, aNotch: 0.62 } as const;
const JOINT_EVERY = 4;
const HOPS_FOR = 0.9;
const RETRY = 5;
const SEATS_ON_THE_BENCH = [-0.24, 0.24].map((across) => pose([across, 0.46, 0.28]));
const LAMPS = { headlight: 0, cab: 1, saloon: 2, stop: 3, sun: 4 } as const;
const SIGNAL = { along: POINTS - 1.5, out: 2.1 } as const;
const HEIGHTS = [3.25, 2.75, 2.25] as const;
const BUBBLE_SLIDES = 1.4;
const HUSHED = 0.001;

const WAITS: Readonly<Record<Passenger, Vec>> = { pawn: [1.9, 0, 3.6], thimble: [2.4, 0, 3.4], mouse: [-0.4, 0, 3.7] };
const RIDES: Readonly<Record<Passenger, Vec>> = { pawn: [0.9, 0, -0.75], thimble: [-0.4, 0, -0.75], mouse: [-1.75, 0, -0.45] };
const RIDING_TURN: Readonly<Record<Passenger, number>> = { pawn: 0, thimble: 0, mouse: 0.7 };
const TAG_ABOARD: Readonly<Record<Passenger, Vec>> = { pawn: [0.72, 0.55, 0.42], thimble: [0.72, 0.55, 0.42], mouse: [1.03, 0.55, 0.3] };
const TAG_SHRINKS = 0.78;
const TAG_ASHORE: Vec = [0.72, 0.55, 0.1];
const ENDS: Readonly<Record<Passenger, Vec>> = { pawn: [-4.2, 0.12, 5.4], thimble: [-3.2, 0, 6.3], mouse: [-1.4, 0, 4.6] };
const LIES: Readonly<Record<Belonging, Vec>> = { crown: [3.1, 0.12, 4.4], needle: [4.2, 1.05, 5], key: [-1.4, 0.52, 6.3] };
const WORN: Readonly<Record<Belonging, Vec>> = { crown: [0, 1.44, 0], needle: [0.34, 0.3, 0.1], key: [0, 0.76, -0.2] };
const ASSETS: Readonly<Record<Passenger, string>> = { pawn: "pawn", thimble: "thimble_lady", mouse: "tin_mouse" };
const BELONGING_ASSETS: Readonly<Record<Belonging, string>> = { crown: "crown", needle: "needle", key: "wind_key" };
const NAMES: Readonly<Record<Passenger, string>> = { pawn: "the pawn", thimble: "the seamstress", mouse: "the tin mouse" };
const CAP_ON_THE_BENCH: Vec = [0.56, 0.5, 5.86];
const CAP_IN_HER_LAP: Vec = [0.56, 0.66, 5.5];
const TIMETABLE: Vec = [3.6, 0, 6.2];
const READS = { near: 1.6, for: 7, again: 60 } as const;
const HER_PLACE: Vec = [0.56, 0, 5.82];
const ANSWER = { every: 1.3, rings: 3, dims: 4.2, comes: 5 } as const;
const THEIRS = ringOf([tone(349, 0.16, 2.6), tone(523, 0.1, 1.9), tone(932, 0.05, 1)]);

const HIDDEN: Piece = { asset: "crown", at: [0, -60, 0], scale: [HUSHED, HUSHED, HUSHED] };
const whole = (piece: Piece): Prop => ({ ...piece, isWhole: true });
const SIGNS = [...STOP_NAMES.keys()];
const CITY = SCENES.filter(({ name }) => name.startsWith("loop_city"));
const ALL_SCENES: readonly Scene[] = [...SCENES, ...STOP_POLES, ...dressings()];
const crank = (notch: number): Piece => ({ asset: "tram_crank", at: [CONTROLLER[0], CRANK.up, CONTROLLER[2]], turn: FACING_AHEAD + CRANK.ahead - notch * CRANK.aNotch });
const above = ([x, y, z]: Vec, up: number): Vec => [x, y + up, z];

const TRAM: readonly Piece[] = [
  { asset: "summer_car", at: [0, 0, 0] },
  ...[-3.7, -2.25, -CAR.door, CAR.door, 2.25].map((x): Piece => ({ asset: "tram_hoop", at: [x, 0, 0] })),
  { asset: "tram_front", at: [CAR.half - 0.12, 0, 0], turn: FACING_AHEAD, scale: [1.85, 1.08, 0.8] },
  { asset: "tram_controller", at: CONTROLLER, turn: FACING_AHEAD },
  { asset: "tram_stool", at: STOOL, turn: DRIVING },
  { asset: "tram_gong", at: GONG, turn: DRIVING },
  { asset: "tram_bench", at: [-2.9, 0, -0.3], turn: FACING_AHEAD, scale: [0.95, 1, 0.9] },
  { asset: "bench_place", at: BENCH, turn: Math.PI },
];

const moving: Readonly<Record<string, Prop>> = {
  ...Object.fromEntries(ALL_SCENES.map(({ name, piece }) => [name, piece])),
  ...Object.fromEntries(SIGNS.map((i) => [`roll${i}`, whole({ asset: `tram_roll_${i}`, at: ROLL, turn: DRIVING })])),
  ...Object.fromEntries(PASSENGER_NAMES.flatMap((name) => [name, `tag_${name}`, PASSENGERS[name].lost].map((part) => [part, whole(HIDDEN)]))),
  ...Object.fromEntries(HEIGHTS.map((_, i) => [`lamp${i}`, HIDDEN])),
  crank: whole(crank(0)),
  cord: whole({ asset: "tram_gong_cord", at: GONG, turn: DRIVING }),
  signal: HIDDEN,
  bubble: HIDDEN,
  cap: HIDDEN,
};

const lowest = (guests: readonly Companion[]): string => guests.map(({ id }) => id).toSorted()[0]!;

class LineFour {
  readonly #live: LiveElsewhere;
  readonly #askedAt = new Map<string, number>();
  readonly #hops = new Map<Passenger, { readonly from: Whereabouts; readonly to: Whereabouts; readonly since: number }>();
  readonly #shown = new Map<string, boolean>();
  #before: ReadonlySet<string> = new Set();
  #joint: number | null = null;
  #heard: { readonly order: string | null; readonly gong: string | null } | null = null;
  #struckAt = -10;
  #bubble = 0;
  #place: Omit<Ride, "pace"> | null = null;
  #answers: number | null = null;
  #readFor = 0;
  #passedAt = -Infinity;

  constructor(live: LiveElsewhere) {
    this.#live = live;
  }

  step(now: Now): void {
    const { clock, guests, held } = now;
    const you = guests.find(({ isYou }) => isYou);
    const { notes, log } = this.#live;
    const story = new Story(log.read());
    const order = readOrder(notes.read("order"), "depot");
    const ride = rideAt(order, clock);
    const stop = standsAt(ride);
    this.#listen(ride, clock);
    this.#passBy(ride);
    this.#runCab(order, clock);
    this.#showPassengers(story, ride, clock);
    this.#showLastStop(story, ride, clock);
    this.#guard(story, ride);
    this.#cross(ride, now);
    this.#light(story, ride, stop, clock);
    this.#live.bar("door", stop === null);
    for (const name of FURNITURE_NAMES) this.#live.bar(name, stop !== null && name.startsWith(`${stop}_`));
    if (you && lowest(guests) === you.id && stop) this.#tellStory(story, stop, clock);
    if (you) {
      this.#listenBelow(you, stop, now);
      this.#serve(you, story, order, ride, stop, clock, held);
    }
    this.#before = new Set(held);
  }

  #tell(fact: Fact, clock: number): void {
    if (clock - (this.#askedAt.get(fact) ?? -Infinity) < RETRY) return;
    this.#askedAt.set(fact, clock);
    this.#live.log.tell(fact);
  }

  #show(name: string, isShown: boolean): void {
    if (this.#shown.get(name) === isShown) return;
    this.#shown.set(name, isShown);
    this.#live.show(name, isShown);
  }

  #put(name: string, piece: Piece | null): void {
    this.#show(name, piece !== null);
    if (piece) this.#live.move(name, piece);
  }

  #rings(): readonly number[] {
    return (this.#live.notes.read("gong")?.work ?? "").split(" ").filter((at) => at !== "").map(Number);
  }

  #ring(clock: number): void {
    this.#live.notes.write("gong", [...this.#rings().slice(-2), clock.toFixed(1)].join(" "));
  }

  #listen(ride: Ride, clock: number): void {
    const { notes, play } = this.#live;
    const [order, gong] = [notes.read("order")?.work ?? null, notes.read("gong")?.work ?? null];
    if (this.#heard && order !== this.#heard.order) play(NOTCH, CONTROLLER);
    if (this.#heard && gong !== this.#heard.gong) {
      play(STRIKE, GONG);
      this.#struckAt = clock;
    }
    this.#heard = { order, gong };
    const joint = Math.floor(ride.along / JOINT_EVERY);
    if (this.#joint !== null && joint !== this.#joint) play(RAIL_JOINT, [0, 0, 0]);
    this.#joint = joint;
  }

  #passBy(ride: Ride): void {
    if (this.#place?.along === ride.along && this.#place.track === ride.track) return;
    this.#place = ride;
    for (const scene of ALL_SCENES) {
      const isNear = isInSight(ride, scene);
      this.#show(scene.name, isNear);
      if (isNear) this.#live.move(scene.name, pieceFrom(ride, scene, scene.piece));
    }
  }

  #runCab(order: Order, clock: number): void {
    const { move } = this.#live;
    move("crank", crank(order.notch));
    const swing = Math.max(0, 1 - (clock - this.#struckAt) / 1.4) * Math.sin((clock - this.#struckAt) * 9) * 0.25;
    move("cord", { asset: "tram_gong_cord", at: GONG, turn: DRIVING, roll: swing });
    for (const i of SIGNS) this.#show(`roll${i}`, i === this.#sign);
  }

  get #sign(): number {
    return Number(this.#live.notes.read("sign")?.work ?? STOP_NAMES.indexOf("someone"));
  }

  #spotOf(passenger: Passenger, where: Whereabouts, ride: Ride): Piece {
    const asset = ASSETS[passenger];
    const { waits, wants } = PASSENGERS[passenger];
    if (where === "aboard") return { asset, at: RIDES[passenger], turn: RIDING_TURN[passenger] };
    const [stop, at] = where === "waiting" ? [waits, WAITS[passenger]] : [wants, ENDS[passenger]];
    return atStop(ride, stop, { asset, at, turn: Math.PI });
  }

  #showPassengers(story: Story, ride: Ride, clock: number): void {
    for (const passenger of PASSENGER_NAMES) {
      const { lost, lies, isStuck } = PASSENGERS[passenger];
      const where = story.whereIs(passenger);
      const known = this.#hops.get(passenger) ?? { from: where, to: where, since: clock - HOPS_FOR };
      const hop = known.to === where ? known : { from: known.to, to: where, since: clock };
      this.#hops.set(passenger, hop);
      const share = Math.min(1, (clock - hop.since) / HOPS_FOR);
      const [from, to] = [this.#spotOf(passenger, hop.from, ride), this.#spotOf(passenger, hop.to, ride)];
      const isGiven = story.is(`gave ${lost}`);
      const isAlive = !isStuck || isGiven;
      const mixed = from.at.map((value, axis) => value + (to.at[axis]! - value) * share) as unknown as Vec;
      const up = share < 1 ? Math.abs(Math.sin(share * Math.PI * 3)) * 0.35 : isAlive ? Math.abs(Math.sin(clock * 1.7 + passenger.length)) * 0.03 : 0;
      const at = above(mixed, up);
      const turn = to.turn!;
      this.#put(passenger, { asset: ASSETS[passenger], at, turn });
      const [aside, high, out] = where === "aboard" ? TAG_ABOARD[passenger] : TAG_ASHORE;
      const beside: Vec = [mixed[0] + aside, mixed[1] + high, mixed[2] + out];
      this.#put(`tag_${passenger}`, where === "home" ? null : { asset: `tag_${passenger}`, at: beside, ...(where === "aboard" ? { turn: 0, scale: [TAG_SHRINKS, TAG_SHRINKS, TAG_SHRINKS] } : { turn, scale: [1, 1, 1] }) });
      const [x, y, z] = WORN[lost];
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const worn: Piece = { asset: BELONGING_ASSETS[lost], at: [at[0] + x * cos + z * sin, at[1] + y, at[2] - x * sin + z * cos], turn: lost === "key" ? turn + clock * 2.4 : turn };
      const found: Piece = { asset: BELONGING_ASSETS[lost], at: TRAY, pitch: lost === "needle" ? 1.4 : 0 };
      const lying = atStop(ride, lies, { asset: BELONGING_ASSETS[lost], at: LIES[lost], turn: 0.6, roll: lost === "needle" ? 0.5 : 0.3 });
      this.#put(lost, isGiven ? worn : story.is(`found ${lost}`) ? found : lying);
    }
  }

  #showLastStop({ answeredAt, togetherAt }: Story, ride: Ride, clock: number): void {
    const isThere = answeredAt !== null && clock - answeredAt > ANSWER.comes;
    this.#put("cap", atStop(ride, "someone", { asset: "spare_cap", at: isThere ? CAP_IN_HER_LAP : CAP_ON_THE_BENCH, turn: isThere ? Math.PI : 2.6 }));
    const { at, turn } = atStop(ride, "someone", { asset: "bench_place", at: HER_PLACE, turn: Math.PI });
    const isNear = isThere && Math.hypot(...at) < SEEN_WITHIN;
    this.#live.cast("irma", isNear ? { wears: IRMA, place: new THREE.Matrix4().makeRotationY(turn!).setPosition(...at), bend: (skeleton) => restOnTheBench(skeleton, clock, togetherAt) } : null);
    const answers = answeredAt === null ? 0 : Math.floor(Math.min(ANSWER.rings, Math.max(0, (clock - answeredAt) / ANSWER.every)));
    if (this.#answers !== null && answers > this.#answers) this.#live.play(THEIRS, at);
    this.#answers = answers;
  }

  #guard(story: Story, ride: Ride): void {
    const place = spotOn("loop", SIGNAL.along);
    const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
    const beside = { x: place.x + SIGNAL.out * sin, z: place.z + SIGNAL.out * cos, turn: place.turn - FACING_AHEAD };
    const isNear = isInSight(ride, beside);
    this.#put("signal", isNear ? pieceFrom(ride, beside, { asset: "signal_post", at: [0, CAVITY.ground, 0] }) : null);
    const lampSpot = { ...beside, x: beside.x - 0.13 * cos, z: beside.z + 0.13 * sin };
    HEIGHTS.forEach((up, i) => {
      const isHome = i < story.arrived;
      this.#put(`lamp${i}`, isNear ? pieceFrom(ride, lampSpot, { asset: isHome ? "signal_clear" : "signal_red", at: [0, CAVITY.ground + up, 0] }) : null);
    });
  }

  #cross(ride: Ride, { beat, dt }: Now): void {
    const middle = (BRIDGE.from + BRIDGE.to) / 2;
    const isNear = isInSight(ride, spotOn("loop", middle));
    const leans = ride.along > BRIDGE.from && ride.along < BRIDGE.to ? ((ride.along - middle) / (BRIDGE.to - BRIDGE.from)) * 2 : 0;
    this.#bubble += (-leans * BUBBLE_SLIDES - this.#bubble) * Math.min(1, dt * 1.6);
    const place = spotOn("loop", middle);
    const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
    const at = { x: place.x + this.#bubble * cos - 1.75 * sin, z: place.z - this.#bubble * sin - 1.75 * cos, turn: place.turn };
    this.#put("bubble", isNear ? pieceFrom(ride, at, { asset: "level_bubble", at: [0, CAVITY.ground + VIAL.up, 0] }) : null);
    if (!isNear) return;
    const step = Math.floor(beat * 2) % LOOP_STEPS;
    CITY.forEach((scene, i) => this.#live.move(scene.name, pieceFrom(ride, scene, i === step ? { ...scene.piece, asset: `city_${i % CITY_LIGHTS.length}` } : scene.piece)));
  }

  #light(story: Story, { along, track }: Ride, stop: Stop | null, clock: number): void {
    const { shine, breathe, sing } = this.#live;
    const toHome = Math.max(0, 1 - Math.abs(along - STOPS.home.at) / 34);
    const isLast = track === "branch" && Math.abs(along - STOPS.someone.at) < 40;
    const isOver = along > BRIDGE.from - 8 && along < BRIDGE.to + 6;
    breathe(isLast ? LAST_STOP : isOver ? OVER_THE_GAP : toHome > 0.35 ? SUNNY : DARK, 1.6);
    shine(LAMPS.headlight, 9);
    shine(LAMPS.cab, 2.4);
    shine(LAMPS.saloon, 2.6);
    const sinceAnswer = story.answeredAt === null ? 0 : clock - story.answeredAt;
    const isDimmed = sinceAnswer > ANSWER.dims && sinceAnswer < ANSWER.comes + 0.4;
    shine(LAMPS.stop, !stop || isDimmed ? 0 : stop === "someone" ? 6 : 4);
    shine(LAMPS.sun, toHome * 26);
    const isAnswered = story.is("answered");
    sing("wall", 0.6);
    sing("wheels", this.#live.notes.read("order") && readOrder(this.#live.notes.read("order"), "depot").notch > 0 ? 0.75 : 0);
    sing("passengers", story.arrived / PASSENGER_NAMES.length * 0.7);
    sing("tune", isLast && !isAnswered ? 0 : 0.75);
    sing("someone", isAnswered ? 0.85 : 0);
  }

  #tellStory(story: Story, stop: Stop, clock: number): void {
    for (const fact of story.follow(stop)) this.#tell(fact, clock);
    if (stop === "someone" && !story.is("answered") && isCalling(this.#rings(), clock)) this.#tell("answered", clock);
  }

  #listenBelow({ at }: Companion, stop: Stop | null, { clock, dt }: Now): void {
    const isReading = stop === "someone" && Math.hypot(at[0] - TIMETABLE[0], at[2] - TIMETABLE[2]) < READS.near;
    this.#readFor = isReading ? this.#readFor + dt : 0;
    if (this.#readFor < READS.for || clock - this.#passedAt < READS.again) return;
    this.#passedAt = clock;
    this.#live.play(TRAIN_FAR_BELOW, TIMETABLE);
  }

  #serve(you: Companion, story: Story, order: Order, ride: Ride, stop: Stop | null, clock: number, held: ReadonlySet<string>): void {
    const { offer, notes, play, wake } = this.#live;
    if (you.at[2] > PLATFORM.edge && stop === null) wake("saloon");
    if (you.seat?.includes("bench_place") && stop === "someone" && story.is("answered") && !story.is("together")) {
      this.#tell("together", clock);
      notes.write(TOGETHER, "yes");
    }
    const isDriving = you.seat?.includes("tram_stool") ?? false;
    const pressed = (code: string) => isDriving && held.has(code) && !this.#before.has(code);
    const command = (change: Parameters<typeof changeOrder>[2]) => notes.write("order", writeOrder(changeOrder(order, clock, change)));
    const nextFor = (sign: number) => (STOP_NAMES[sign] === "someone" && story.isSignalClear ? "branch" : "loop");
    const turnSign = () => {
      const sign = (this.#sign + 1) % STOP_NAMES.length;
      notes.write("sign", String(sign));
      play(BELL, ROLL_HANDLE);
      command({ next: nextFor(sign) });
    };
    if (pressed("KeyW") && order.notch < NOTCHES) command({ notch: order.notch + 1, next: nextFor(this.#sign) });
    if (pressed("KeyS") && order.notch > 0) command({ notch: 0, next: nextFor(this.#sign) });
    if (pressed("KeyF")) this.#ring(clock);
    if (pressed("KeyR")) turnSign();
    offer({ at: ROLL_HANDLE, verb: "Turn the sign", press: turnSign });
    offer({ at: GONG, verb: "Ring the gong", press: () => this.#ring(clock) });
    for (const passenger of PASSENGER_NAMES) {
      const { lost, lies, waits } = PASSENGERS[passenger];
      const isFound = story.is(`found ${lost}`);
      if (stop === lies && !isFound) offer({ at: above(LIES[lost], 0.3), verb: `Pick up the ${lost}`, press: () => this.#tell(`found ${lost}`, clock) });
      const where = story.whereIs(passenger);
      const isBeside = where === "aboard" || (where === "waiting" && waits === stop);
      if (isFound && !story.is(`gave ${lost}`) && isBeside) offer({ at: above(where === "aboard" ? RIDES[passenger] : WAITS[passenger], 1), verb: `Give ${NAMES[passenger]} the ${lost}`, press: () => this.#tell(`gave ${lost}`, clock) });
    }
  }
}

export default {
  lender: null,
  next: [],
  brief: () => "",
  furnish: () => ({
    arrivals: { start: { at: [1.2, 0, 0.1], turn: FACING_AHEAD }, saloon: { at: [-0.6, 0, 0.2], turn: FACING_AHEAD } },
    air: DARK,
    spaces: [{ from: [-17, -0.6, CAVITY.left + 0.5], to: [17, CAVITY.high - 2, CAVITY.right - 0.6], echo: 1.5 }],
    floors: FLOORS,
    walls: WALLS,
    gates: { door: DOOR, ...FURNITURE },
    footings: {},
    pieces: TRAM.map(whole),
    borrowed: [],
    moving,
    panes: [],
    seats: { tram_stool: [pose([0, 0.56, 0])], tram_bench: SEATS_ON_THE_BENCH, bench_place: SEATS_ON_THE_BENCH.slice(0, 1) },
    keys: {
      tram_stool: [
        { code: "KeyW", label: "W", verb: "Faster" },
        { code: "KeyS", label: "S", verb: "Brake" },
        { code: "KeyF", label: "F", verb: "Ring the gong" },
        { code: "KeyR", label: "R", verb: "Turn the sign" },
      ],
    },
    lights: [
      { at: [7.5, 1.6, 0], reach: 26, color: 0xffe6b8, strength: 9 },
      { at: [2.6, 2.2, 0], reach: 5, color: 0xffd090, strength: 2.4 },
      { at: [-1.4, 2.2, 0], reach: 6, color: 0xffd090, strength: 2.6 },
      { at: [-2.4, 2.9, 5.3], reach: 13, color: 0xffd9a0, strength: 0 },
      { at: [0, 5.4, 8], reach: 34, color: 0xffb45a, strength: 0 },
    ],
    shafts: [],
    voices: VOICES,
  }),
  run(live) {
    const line = new LineFour(live);
    return { step: (now) => line.step(now) };
  },
} satisfies Elsewhere;
