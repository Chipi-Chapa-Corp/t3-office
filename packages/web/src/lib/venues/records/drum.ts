import * as THREE from "three";
import type { Guest, LiveRoom, Moment, Piece } from "../venue.ts";
import { offerSleeve } from "./digging.ts";
import type { Hands } from "./hands.ts";
import { before, DRUM, MADE_HERE, standsAt, TOOTH_AT } from "./layout.ts";
import { pluckTooth, setPin, stampRecord } from "./noises.ts";
import { hasPin, type Pins, readPins, STEP_SECONDS, STEPS, TEETH, togglePin, writePins } from "./pins.ts";
import { readRecording, sleeveFor, writeRecording } from "./recording.ts";
import { BARREL } from "./sizes.ts";

const STEP_ANGLE = (Math.PI * 2) / STEPS;
const AT_THE_COMB = Math.PI / 2;
const BEFORE_YOUR_EYES = 0.75;
const ROUNDS = 2;
const TURNS_PER_SECOND = 9;
const SETTLED = 0.0005;
const LATEST = 0.5;
const PAPER = 0xd8c6a4;
const FIRST_TUNE = "2004100440041004200410084004010g";
const NOTES = { drum: "drum", crank: "crank" } as const;
const KEYS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as const satisfies Readonly<Record<string, readonly [step: number, tooth: number]>>;

const pinNames = Array.from({ length: STEPS * TEETH.length }, (_, i) => ({ name: `pin_${i}`, step: Math.floor(i / TEETH.length), tooth: i % TEETH.length }));
const inTheMiddle = (asset: string): Piece => ({ asset, at: [DRUM.at[0], BARREL.axle, DRUM.at[2]], turn: DRUM.turn });

export const ON_THE_DRUM: Record<string, Piece> = {
  barrel: inTheMiddle("barrel"),
  cursor: inTheMiddle("cursor"),
  ...Object.fromEntries(pinNames.map(({ name }) => [name, inTheMiddle("pin")])),
  ...Object.fromEntries(MADE_HERE.map((at, i) => [`made_${i}`, { asset: "sleeve_own", at, turn: Math.PI / 2, pitch: -0.07, tint: PAPER }])),
};

interface Sheet {
  readonly pins: Pins;
  readonly step: number;
  readonly tooth: number;
}

function readSheet(work: string): Sheet {
  return { pins: readPins(work.slice(0, STEPS * 2))!, step: parseInt(work.at(-2)!, STEPS), tooth: Number(work.at(-1)) };
}

const writeSheet = ({ pins, step, tooth }: Sheet): string => `${writePins(pins)}${step.toString(STEPS)}${tooth}`;
const wrap = (value: number, count: number) => (value + count) % count;

export class Drum {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #axle = new THREE.Matrix4().makeRotationY(DRUM.turn).setPosition(DRUM.at[0], BARREL.axle, DRUM.at[2]);
  readonly #turned = new THREE.Matrix4();
  readonly #spot = new THREE.Matrix4();
  #pressed: ReadonlySet<string> = new Set();
  #drawn: Pins | null = null;
  #angle = BEFORE_YOUR_EYES;
  #heardUntil = Infinity;

  constructor(room: LiveRoom, hands: Hands) {
    this.#room = room;
    this.#hands = hands;
    room.show("cursor", false);
    for (const i of MADE_HERE.keys()) room.show(`made_${i}`, false);
  }

  step({ dt, clock, guests, held }: Moment): void {
    const sheet = readSheet(this.#room.notes.read(NOTES.drum)?.work ?? `${FIRST_TUNE}04`);
    const you = guests.find(({ isYou }) => isYou);
    if (you?.seat?.startsWith("stool")) this.#work(sheet, held);
    this.#pressed = new Set(held);
    const crank = this.#room.notes.read(NOTES.crank);
    const elapsed = crank ? clock - crank.at / 1000 : Infinity;
    const isTurning = elapsed >= 0 && elapsed < STEPS * STEP_SECONDS * ROUNDS;
    if (isTurning) this.#ring(sheet.pins, elapsed);
    this.#heardUntil = isTurning ? elapsed : 0;
    this.#draw(sheet, isTurning ? AT_THE_COMB + (elapsed / STEP_SECONDS) * STEP_ANGLE : null, dt, guests.some(({ seat }) => seat?.startsWith("stool")));
    this.#hang(you);
  }

  #work(sheet: Sheet, held: ReadonlySet<string>): void {
    const { notes } = this.#room;
    const isNew = (code: string) => held.has(code) && !this.#pressed.has(code);
    for (const [code, [steps, teeth]] of Object.entries(KEYS)) {
      if (isNew(code)) notes.write(NOTES.drum, writeSheet({ ...sheet, step: wrap(sheet.step + steps, STEPS), tooth: wrap(sheet.tooth + teeth, TEETH.length) }));
    }
    if (isNew("KeyF")) {
      const pins = togglePin(sheet.pins, sheet.step, sheet.tooth);
      notes.write(NOTES.drum, writeSheet({ ...sheet, pins }));
      this.#room.play(hasPin(pins, sheet.step, sheet.tooth) ? pluckTooth(sheet.tooth) : setPin, DRUM.at);
    }
    if (isNew("KeyR")) notes.write(NOTES.crank, "1");
    if (isNew("KeyG")) this.#cut(sheet.pins);
  }

  #cut(pins: Pins): void {
    const { notes } = this.#room;
    const recording = { kind: "own", pins } as const;
    const slots = MADE_HERE.map((_, i) => ({ name: `made-${i}`, at: notes.read(`made-${i}`)?.at ?? 0 }));
    notes.write(slots.toSorted((one, other) => one.at - other.at)[0]!.name, writeRecording(recording));
    this.#hands.take(recording);
    this.#room.play(stampRecord, DRUM.at);
  }

  #ring(pins: Pins, elapsed: number): void {
    const from = elapsed - this.#heardUntil > LATEST ? elapsed : this.#heardUntil;
    for (let at = Math.ceil(from / STEP_SECONDS); at * STEP_SECONDS < elapsed; at += 1) {
      for (const tooth of TEETH.keys()) if (hasPin(pins, at % STEPS, tooth)) this.#room.play(pluckTooth(tooth), DRUM.at);
    }
  }

  #draw(sheet: Sheet, turning: number | null, dt: number, isWorked: boolean): void {
    const away = THREE.MathUtils.euclideanModulo(BEFORE_YOUR_EYES + sheet.step * STEP_ANGLE - this.#angle + Math.PI, Math.PI * 2) - Math.PI;
    const angle = turning ?? (Math.abs(away) < SETTLED ? this.#angle : this.#angle + away * (1 - Math.exp(-TURNS_PER_SECOND * dt)));
    const isStill = angle === this.#angle && this.#drawn !== null && writePins(this.#drawn) === writePins(sheet.pins);
    this.#angle = angle;
    this.#room.show("cursor", isWorked && turning === null);
    if (isWorked) this.#room.pose("cursor", this.#onBarrel(sheet.step, sheet.tooth));
    if (isStill) return;
    this.#drawn = sheet.pins;
    this.#room.pose("barrel", this.#turned.makeRotationX(angle).premultiply(this.#axle));
    for (const { name, step, tooth } of pinNames) {
      const isSet = hasPin(sheet.pins, step, tooth);
      this.#room.show(name, isSet);
      if (isSet) this.#room.pose(name, this.#onBarrel(step, tooth));
    }
  }

  #onBarrel(step: number, tooth: number): THREE.Matrix4 {
    return this.#spot.makeRotationX(this.#angle - step * STEP_ANGLE).setPosition(TOOTH_AT(tooth), 0, 0).premultiply(this.#axle);
  }

  #hang(you: Guest | undefined): void {
    for (const [i, at] of MADE_HERE.entries()) {
      const note = this.#room.notes.read(`made-${i}`);
      const recording = note && readRecording(note.work);
      this.#room.show(`made_${i}`, recording !== null);
      if (!recording) continue;
      this.#room.move(`made_${i}`, { ...ON_THE_DRUM[`made_${i}`]!, ...sleeveFor(recording) });
      if (you && !you.seat && Math.abs(you.at[2] - at[2]) < 0.2 && standsAt(you, before(at, Math.PI / 2, 0.6))) this.#room.offer({ at, ...offerSleeve(this.#hands, recording) });
    }
  }
}
