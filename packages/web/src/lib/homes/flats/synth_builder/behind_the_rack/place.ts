import * as THREE from "three";
import type { Air, Companion, Elsewhere, LiveElsewhere, Now, Prop } from "../../../../elsewhere/elsewhere.ts";
import { capture, strikePose } from "../../../../people/skeleton.ts";
import type { Piece, RoomLight } from "../../../../venues/venue.ts";
import type { Vec } from "../../../../world/sculptor.ts";
import { hiss, ringOf, tone } from "../../../../audio/rings.ts";
import { JUNO_AGAIN, playAlong } from "./herEcho.ts";
import { UNISON } from "./name.ts";
import { BANK, GAUGES, HER_PADS, PLATES, type PlateName, REELS, SCENERY } from "./scenery.ts";
import { VOICES } from "./score.ts";
import { BARS, DECK, DELAY_KNOB, DOOR, FLOOR_BELOW, FLOORS, GATES, HALL, HER_PLACE, PLATE, RATE_KNOB, STEP_FLOORS, STEP_SPOTS, STUDIO, WALLS, WAY_BACK } from "./sizes.ts";
import { Tape } from "./tape.ts";
import { ASKED, besides, edgeTowards, type Footing, footingAt, isAnswered, readVoices, STEPS, strike } from "./voices.ts";
import { heightOf, phaseAt, readRate, turnRate } from "./wave.ts";

type Fact = "door" | "exit" | typeof UNISON;

const INSIDE: Air = { dark: 1, moon: 0.4, colour: 1, fog: { color: 0x07101c, from: 14, to: 46 }, ambient: { color: 0x5b7bb0, strength: 0.85 }, edge: { color: 0x7fe8ff, strength: 0.5 } };
const WAVES: Air = { ...INSIDE, fog: { color: 0x1a0f22, from: 14, to: 44 }, ambient: { color: 0x9a6ab8, strength: 1 }, edge: { color: 0xff9ad0, strength: 0.5 } };
const ON_TAPE: Air = { ...INSIDE, fog: { color: 0x1c120b, from: 10, to: 34 }, ambient: { color: 0xb08a68, strength: 0.6 }, edge: { color: 0xffc890, strength: 0.4 } };
const HER_ROOM: Air = { ...INSIDE, fog: { color: 0x141026, from: 9, to: 30 }, ambient: { color: 0x8a80c8, strength: 1.15 }, edge: { color: 0x40e0c8, strength: 0.6 } };

const STEP_LASTS = 0.3;
const HERS = [0, 2, 4, 6] as const;
const RETRY = 5;
const FALLEN = -3;
const SINKS = 0.9;
const RISES = { door: 2.45, shutter: 2.5, exit: 2.5 } as const;
const OPENS_IN = 0.9;
const STAYS_CLEAR = { half: 1.1, before: 0.75, beyond: 1.6 } as const;
const HEARD_BEYOND = HALL.from + 0.3;
const SPIN = 1.4;
const KNOB_TURNS = 2.1;
const HUSHED = 0.001;

const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33] as const;
const TONES = SCALE.map((pitch) => ringOf([tone(pitch, 0.13, 0.5, { shape: "triangle" }), tone(pitch / 2, 0.09, 0.6), tone(pitch * 2.01, 0.03, 0.2, { shape: "square" })]));
const HER_TONES = SCALE.map((pitch) => ringOf([tone(pitch * 1.5, 0.07, 0.5, { shape: "triangle" }), tone(pitch * 3, 0.02, 0.3)]));
const LIT = ringOf([tone(880, 0.06, 0.12, { to: 1320 }), tone(110, 0.14, 0.2, { shape: "triangle" })]);
const FALL = ringOf([tone(620, 0.12, 1.1, { shape: "triangle", to: 70 })], [hiss(700, 0.08, 0.9)]);
const GATE = ringOf([tone(70, 0.16, 1.1, { shape: "sawtooth", to: 120 }), tone(240, 0.1, 0.12, { after: 0.95 })], [hiss(900, 0.06, 1)]);
const DETENT = ringOf([tone(1400, 0.06, 0.03, { shape: "square", to: 700 }), tone(180, 0.12, 0.08, { after: 0.03 })]);
const PLATE_DOWN = ringOf([tone(150, 0.16, 0.14, { shape: "triangle", to: 90 }), tone(660, 0.05, 0.3)]);

const LAMPS = { valve: 0, deck: 1, wave: 2, far: 3, head: 4, hall: 5, studio: 6, neon: 7 } as const;
const LIGHTS: readonly RoomLight[] = [
  { at: [0, 1.6, 3], color: 0xffa45c, strength: 9, reach: 14 },
  { at: [0, 2.3, -2.6], color: 0x40e0c8, strength: 2.4, reach: 6 },
  { at: [-3.4, 3.4, 16], color: 0xff5fb0, strength: 8, reach: 14 },
  { at: [3.2, 4.6, 23.5], color: 0x7f8cff, strength: 5, reach: 11 },
  { at: [0, 5.4, 30], color: 0xffb870, strength: 5.5, reach: 10 },
  { at: [0, 5.2, 35], color: 0xff7a4a, strength: 4.6, reach: 8 },
  { at: [0, 4.6, 42.6], color: 0x40e0c8, strength: 6.5, reach: 9 },
  { at: [-2.6, 4.3, 40.8], color: 0xff4fa0, strength: 6, reach: 8 },
];

const lowest = (guests: readonly Companion[]): string => guests.map(({ id }) => id).toSorted()[0]!;
const whole = (piece: Piece): Prop => ({ ...piece, isWhole: true });
const raised = ([x, y, z]: Vec): Vec => [x, y + 1, z];
const barName = (i: number) => `bar${i}`;
const stepName = (i: number) => `step${i}`;
const barAt = (i: number, height: number): Vec => [0, height, BARS.from + (i + 0.5) * BARS.deep];
const barQuad = (i: number) => ({ x0: -BARS.half, x1: BARS.half, z0: BARS.from + i * BARS.deep, z1: BARS.from + (i + 1) * BARS.deep });
const ALL_BARS = Array.from({ length: BARS.count }, (_, i) => i);
const ALL_STEPS = Array.from({ length: STEPS }, (_, i) => i);
const leaf = (gate: keyof typeof RISES, share: number): Piece => ({
  asset: gate === "door" ? "fader_door" : "shutter",
  at: [0, (gate === "door" ? 0 : BARS.top) + share * RISES[gate], (GATES[gate].from[2] + GATES[gate].to[2]) / 2],
});

const moving: Readonly<Record<string, Prop>> = {
  ...Object.fromEntries(ALL_STEPS.map((i) => [stepName(i), whole({ asset: "step_off", at: STEP_SPOTS[i]! })])),
  ...Object.fromEntries(ALL_STEPS.map((i) => [`digit${i}`, whole({ asset: `digit_${i}`, at: STEP_SPOTS[i]! })])),
  ...Object.fromEntries(ALL_BARS.map((i) => [barName(i), whole({ asset: "bar", at: barAt(i, 0) })])),
  ...Object.fromEntries(GAUGES.map((at, i) => [`gauge${i}`, { asset: "gauge_dark", at }])),
  ...Object.fromEntries(REELS.map((reel, i) => [`reel${i}`, reel])),
  ...Object.fromEntries(Object.entries(PLATES).map(([name, at]) => [name, { asset: "plate_up", at }])),
  ...Object.fromEntries(HER_PADS.map((pad, i) => [`pad${i}`, pad])),
  ...Object.fromEntries(BANK.map((lamp, i) => [`bank${i}`, lamp])),
  door: leaf("door", 0),
  shutter: leaf("shutter", 0),
  exit: leaf("exit", 0),
  rate: { asset: "knob", at: raised(RATE_KNOB) },
  delay: { asset: "knob", at: raised(DELAY_KNOB) },
};

class BehindTheRack {
  readonly #live: LiveElsewhere;
  readonly #tape = new Tape<{ readonly joints: Float32Array; readonly size: THREE.Vector3 }>();
  readonly #askedAt = new Map<Fact, number>();
  readonly #openness = { door: 0, shutter: 0, exit: 0 };
  readonly #isDown = new Map<PlateName, boolean>();
  #nth: number | null = null;
  #stood: Footing | null = null;
  #laid: readonly number[] = [];
  #heard: { readonly voices: string | null; readonly rate: string | null } | null = null;
  #rated: string | null = "";
  readonly #sunk = ALL_STEPS.map(() => 0);
  #knob = 0;
  #delayAt = KNOB_TURNS;

  constructor(live: LiveElsewhere) {
    this.#live = live;
  }

  step(now: Now): void {
    const you = now.guests.find(({ isYou }) => isYou);
    const told = this.#live.log.read();
    const facts = new Set(told.map(({ what }) => what));
    const nth = Math.floor(now.clock / STEP_LASTS);
    const isBeat = this.#nth !== null && nth !== this.#nth;
    this.#nth = nth;
    this.#listen();
    this.#playRing(now, facts, you, nth % STEPS, isBeat);
    this.#rollWave(now, you);
    this.#runTape(now, facts, you);
    const heardAt = told.find(({ what }) => what === UNISON)?.at ?? null;
    this.#answerHer(now, you, nth % STEPS, isBeat, heardAt === null ? null : heardAt / 1000);
    this.#light(you, facts);
  }

  #tell(fact: Fact, clock: number): void {
    if (clock - (this.#askedAt.get(fact) ?? -Infinity) < RETRY) return;
    this.#askedAt.set(fact, clock);
    this.#live.log.tell(fact);
  }

  #join(clock: number): void {
    this.#tell(UNISON, clock);
    this.#live.notes.write(UNISON, "yes");
  }

  #listen(): void {
    const { notes, play } = this.#live;
    const [voices, rate] = [notes.read("voices")?.work ?? null, notes.read("rate")?.work ?? null];
    if (this.#heard && voices !== this.#heard.voices) play(LIT, STEP_SPOTS[readVoices(notes.read("voices")).at(-1)!]!);
    if (this.#heard && rate !== this.#heard.rate) play(DETENT, RATE_KNOB);
    this.#heard = { voices, rate };
  }

  #slide(gate: keyof typeof RISES, isOpen: boolean, dt: number): void {
    const before = this.#openness[gate];
    const share = Math.min(1, Math.max(0, before + (isOpen ? dt : -dt) / OPENS_IN));
    if ((before === 0 && share > 0) || (before === 1 && share < 1)) this.#live.play(GATE, leaf(gate, 0).at);
    this.#openness[gate] = share;
    this.#live.move(gate, leaf(gate, share * share * (3 - 2 * share)));
    this.#live.bar(gate, share < 0.5);
  }

  #playRing({ clock, dt, guests }: Now, facts: ReadonlySet<string>, you: Companion | undefined, playing: number, isBeat: boolean): void {
    const { notes, move, lay, play, offer, wake } = this.#live;
    const voices = readVoices(notes.read("voices"));
    if (voices.join() !== this.#laid.join()) for (const i of ALL_STEPS) lay(stepName(i), voices.includes(i) ? STEP_FLOORS[i]! : null);
    this.#laid = voices;
    for (const i of ALL_STEPS) {
      const isLit = voices.includes(i);
      const [x, , z] = STEP_SPOTS[i]!;
      this.#sunk[i]! += ((isLit ? 0 : SINKS) - this.#sunk[i]!) * Math.min(1, dt * 10);
      const at: Vec = [x, -this.#sunk[i]!, z];
      move(stepName(i), { asset: isLit ? (i === playing ? "step_now" : "step_on") : "step_off", at });
      move(`digit${i}`, { asset: `digit_${i}`, at });
    }
    if (isBeat && voices.includes(playing)) play(TONES[playing]!, STEP_SPOTS[playing]!);
    ASKED.forEach((step, i) => move(`gauge${i}`, { asset: voices.includes(step) ? "gauge_lit" : "gauge_dark", at: GAUGES[i]! }));
    this.#slide("door", facts.has("door"), dt);
    if (!you) return;
    if (isAnswered(voices) && !facts.has("door") && lowest(guests) === you.id) this.#tell("door", clock);
    const footing = footingAt(you.at);
    const hasLostIt = typeof footing === "number" && !voices.includes(footing);
    if (hasLostIt || you.at[1] < FALLEN) {
      play(FALL, you.at);
      wake("start");
      return;
    }
    const write = (step: number) => notes.write("voices", strike(voices, step).join(" "));
    if (typeof footing === "number" && footing !== this.#stood && voices.includes(footing) && voices.at(-1) !== footing) write(footing);
    this.#stood = footing;
    if (footing === null) return;
    for (const step of besides(footing)) if (!voices.includes(step)) offer({ at: edgeTowards(footing, step), verb: `Light step ${step + 1}`, press: () => write(step) });
  }

  #rollWave({ clock, dt }: Now, you: Companion | undefined): void {
    const { notes, lay, move, offer } = this.#live;
    const note = notes.read("rate");
    const rate = readRate(note);
    if ((note?.work ?? null) !== this.#rated) for (const i of ALL_BARS) lay(barName(i), { quad: barQuad(i), rise: [0, 0, 0, 0], lift: (at) => heightOf(i, phaseAt(rate, at)) });
    this.#rated = note?.work ?? null;
    const phase = phaseAt(rate, clock);
    for (const i of ALL_BARS) move(barName(i), { asset: "bar", at: barAt(i, heightOf(i, phase)) });
    this.#knob += (KNOB_TURNS * (1 - rate.nth) - this.#knob) * Math.min(1, dt * 9);
    move("rate", { asset: "knob", at: raised(RATE_KNOB), turn: Math.PI, roll: this.#knob });
    if (you) offer({ at: [RATE_KNOB[0] - 0.4, 0.9, RATE_KNOB[2]], verb: "Turn the rate", press: () => notes.write("rate", turnRate(rate, clock)) });
  }

  #runTape({ clock, dt, guests }: Now, facts: ReadonlySet<string>, you: Companion | undefined): void {
    const { move, bend, cast, play } = this.#live;
    const inHall = guests.filter(({ at }) => at[2] > HEARD_BEYOND && at[2] < STUDIO.from && at[1] > 1);
    for (const guest of inHall) {
      const take = this.#tape.record(guest.id, clock, guest.at, guest.turn);
      bend(guest, (skeleton) => (take.pose = { joints: capture(skeleton), size: skeleton.root.scale.clone() }));
    }
    const bodies: Vec[] = inHall.map(({ at }) => at);
    for (const id of this.#tape.voices) {
      const take = this.#tape.replay(id, clock);
      const isHere = guests.some((guest) => guest.id === id);
      const pose = take?.pose;
      cast(`echo-${id}`, take && pose && isHere ? { like: id, place: new THREE.Matrix4().makeRotationY(take.turn).scale(pose.size).setPosition(...take.at), bend: (skeleton) => strikePose(skeleton, pose.joints) } : null);
      if (take && isHere) bodies.push(take.at);
      if (!isHere) this.#tape.forget(id);
    }
    const isPressed = (name: PlateName): boolean => {
      const [x, , z] = PLATES[name];
      const isDown = bodies.some((at) => Math.hypot(at[0] - x, at[2] - z) < PLATE.reach);
      if (isDown && this.#isDown.get(name) === false) play(PLATE_DOWN, PLATES[name]);
      this.#isDown.set(name, isDown);
      move(name, { asset: isDown ? "plate_down" : "plate_up", at: PLATES[name] });
      return isDown;
    };
    const [isRecorded, isLeft, isRight] = [isPressed("record"), isPressed("left"), isPressed("right")];
    const isLeaving = inHall.some(({ at }) => Math.abs(at[0]) < STAYS_CLEAR.half && at[2] > HALL.middle - STAYS_CLEAR.before * this.#openness.shutter && at[2] < HALL.middle + STAYS_CLEAR.beyond);
    this.#slide("shutter", isRecorded || isLeaving, dt);
    if (isLeft && isRight && you && !facts.has("exit")) this.#tell("exit", clock);
    this.#slide("exit", facts.has("exit"), dt);
    REELS.forEach((reel, i) => move(`reel${i}`, { ...reel, roll: -clock * SPIN * (i === 0 ? 1 : 0.8) }));
  }

  #answerHer({ clock, dt }: Now, you: Companion | undefined, playing: number, isBeat: boolean, heardAt: number | null): void {
    const { move, play, cast, offer, show } = this.#live;
    const isNear = you !== undefined && you.at[2] > HALL.middle;
    const late = heardAt === null ? 1 : 0;
    const hers = (playing + STEPS - late) % STEPS;
    const isHers = HERS.some((step) => step === hers);
    HER_PADS.forEach((pad, i) => move(`pad${i}`, { ...pad, asset: HERS.some((step) => step === i) ? (i === hers ? "synth_pad_now" : "synth_pad_on") : "synth_pad" }));
    BANK.forEach((_, i) => show(`bank${i}`, HERS.some((step) => step === playing) ? i < BANK.length / 2 : isHers && i >= BANK.length / 2));
    if (isBeat && isNear && HERS.some((step) => step === playing)) play(TONES[playing]!, [0, HER_PLACE[1] + 1, STUDIO.to]);
    if (isBeat && isNear && isHers) play(HER_TONES[hers]!, HER_PLACE);
    const tapped = isHers ? 1 - ((clock / STEP_LASTS) % 1) : 0;
    cast("her", isNear ? { wears: JUNO_AGAIN, place: new THREE.Matrix4().setPosition(...HER_PLACE), bend: (skeleton) => playAlong(skeleton, clock, hers >> 1, tapped, heardAt) } : null);
    this.#delayAt += ((heardAt === null ? KNOB_TURNS : -KNOB_TURNS) - this.#delayAt) * Math.min(1, dt * 4);
    move("delay", { asset: "knob", at: raised(DELAY_KNOB), turn: Math.PI, roll: this.#delayAt });
    if (!isNear) return;
    if (heardAt === null) offer({ at: [DELAY_KNOB[0], DELAY_KNOB[1] + 0.9, DELAY_KNOB[2] - 0.3], verb: "Turn the delay to nothing", press: () => this.#join(clock) });
    else offer({ at: WAY_BACK, verb: "Climb back through the rack", press: () => this.#live.leave() });
  }

  #light(you: Companion | undefined, facts: ReadonlySet<string>): void {
    if (!you) return;
    const { breathe, shine, sing } = this.#live;
    const along = you.at[2];
    const zone = along < DOOR.at ? "ring" : along < HALL.from ? "wave" : along < HALL.to ? "tape" : "studio";
    breathe({ ring: INSIDE, wave: WAVES, tape: ON_TAPE, studio: HER_ROOM }[zone], 1.4);
    const near = (from: number, to: number) => Math.max(0, 1 - Math.max(0, from - along, along - to) / 7);
    const [ring, wave, tape, studio] = [near(-DECK.deep, DOOR.at), near(DOOR.at, HALL.from), near(HALL.from, HALL.to), near(STUDIO.from, STUDIO.to)];
    const pulse = 0.82 + 0.18 * Math.exp(-((this.#nth ?? 0) % 2));
    for (const [lamp, share] of [["valve", ring * pulse], ["deck", ring], ["wave", wave], ["far", wave], ["head", tape], ["hall", tape], ["studio", studio], ["neon", studio]] as const) shine(LAMPS[lamp], LIGHTS[LAMPS[lamp]]!.strength * share);
    sing("mains", HUSHED + 0.9 * Math.max(ring, wave * 0.5));
    sing("wave", HUSHED + 0.8 * wave);
    const isTogether = facts.has(UNISON);
    sing("tape", HUSHED + 0.9 * Math.max(tape, isTogether ? 0 : studio * 0.7));
    sing("together", HUSHED + (isTogether ? studio : 0));
  }
}

export default {
  lender: null,
  next: [],
  brief: () => "",
  furnish: () => ({
    arrivals: { start: { at: [0, 0, -2], turn: 0 } },
    air: INSIDE,
    spaces: [
      { from: [-14, FLOOR_BELOW, -DECK.deep], to: [14, 9, HALL.from], echo: 0.7 },
      { from: [-HALL.half, BARS.top, HALL.from], to: [HALL.half, BARS.top + HALL.high, HALL.to], echo: 0.45 },
      { from: [-STUDIO.half, BARS.top, HALL.to], to: [STUDIO.half, BARS.top + 3, STUDIO.to], echo: 0.15 },
    ],
    floors: FLOORS,
    walls: WALLS,
    gates: GATES,
    footings: { ...Object.fromEntries(ALL_STEPS.map((i) => [stepName(i), STEP_FLOORS[i]!])), ...Object.fromEntries(ALL_BARS.map((i) => [barName(i), { quad: barQuad(i), rise: [0, 0, 0, 0] }])) },
    pieces: SCENERY,
    borrowed: [],
    moving,
    panes: [],
    seats: {},
    keys: {},
    lights: LIGHTS,
    shafts: [{ from: [0, 5.5, -DECK.deep + 0.3], to: [0, 0, 1.4], wide: 1.1, color: 0x40e0c8, strength: 0.1 }],
    voices: VOICES,
  }),
  run(live) {
    const running = new BehindTheRack(live);
    return { step: (now) => running.step(now) };
  },
} satisfies Elsewhere;
