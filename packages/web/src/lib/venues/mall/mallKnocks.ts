import type { Bench } from "@t3-office/protocol";
import { toWorldSpot } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import { hiss, ringOf, tone } from "../../audio/rings.ts";
import type { LiveRoom, Piece } from "../venue.ts";
import { assetOf, frontOf, standsAt } from "./mallFronts.ts";
import { type Unit, UNITS } from "./mallPlan.ts";
import { POSTER } from "./mallShutters.ts";
import { GRIP, SHEET, SLOT, type SLOT_PROPS } from "./mallSlots.ts";

type Part = "shutter" | "poster" | "grip" | "slot" | "flap" | "eyes";
export type ShutterPart = `${Part}_${number}`;
type Eyes = Extract<keyof typeof SLOT_PROPS, `shutter_eyes_${string}`>;

const RATTLES = 0.9;
const LOOKS = { opens: 0.25, sees: 0.7, leaves: 3.3, shuts: 3.8, over: 4.1 } as const;
const BLINKS = [1.35, 2.5, 2.72] as const;
const BLINK = 0.14;
const WIDE_OPEN = 1.25;
const BESIDE_THE_POSTER = 1.04;
const IN_FRONT = 0.2;

const WHO: Readonly<Partial<Record<string, Eyes>>> = { FLOWERS: "shutter_eyes_cat", BOOKS: "shutter_eyes_cat", ECHO: "shutter_eyes_screen", ARCADE: "shutter_eyes_screen", OH: "shutter_eyes_screen" };

const rattle = ringOf(
  [0, 0.07, 0.15, 0.24, 0.36, 0.52].flatMap((after, i) => [tone(212 + (i % 3) * 37, 0.05 / (1 + i * 0.5), 0.16, { after, shape: "triangle" }), tone(1180 + (i % 2) * 260, 0.012 / (1 + i * 0.5), 0.09, { after })]),
  [0, 0.07, 0.15, 0.24, 0.36, 0.52].map((after, i) => hiss(2300 - i * 120, 0.13 / (1 + i * 0.5), 0.11, { after, width: 0.8 })),
);
const lift = ringOf([tone(1450, 0.02, 0.12, { to: 1720 })], [hiss(3200, 0.03, 0.12)]);
const clack = ringOf([tone(930, 0.05, 0.14), tone(2210, 0.022, 0.09)], [hiss(2600, 0.06, 0.05)]);

const clamp = (share: number) => Math.min(1, Math.max(0, share));
const smooth = (share: number) => clamp(share) ** 2 * (3 - 2 * clamp(share));

export const besideDoor = (unit: Unit): number => (unit.name === "CLOTHES" ? frontOf(unit).wide / 12 : frontOf(unit).door);

function swing(since: number): number {
  return since < RATTLES ? 0.022 * Math.exp(-4 * since) * Math.sin(since * 46) : 0;
}

export function poseShutter(unit: Unit, i: number, work: string | null, since: number): Readonly<Record<ShutterPart, Piece>> {
  const stance = standsAt(unit);
  const door = besideDoor(unit);
  const shaken = work === "rattle" ? swing(since) : 0;
  const isLooking = work === "peek" && since < LOOKS.over;
  const open = isLooking ? smooth(since / LOOKS.opens) * (1 - smooth((since - LOOKS.shuts) / (LOOKS.over - LOOKS.shuts))) : 0;
  const seen = isLooking ? smooth((since - LOOKS.sees) / 0.2) * (1 - smooth((since - LOOKS.leaves) / 0.2)) : 0;
  const shut = Math.max(0, ...BLINKS.map((at) => 1 - Math.abs(since - at) / BLINK));
  const aside = Math.sin(clamp((since - 1.7) / 0.7) * Math.PI) * 0.012;
  const at = (across: number, up: number, out: number): Pick<Piece, "at" | "turn"> => {
    const { x, z } = toWorldSpot(stance, across, out + shaken);
    return { at: [x, stance.y + up + Math.abs(shaken) * 0.6, z], turn: stance.rotY };
  };
  const slot = door + BESIDE_THE_POSTER;
  const parts: Readonly<Record<Part, Piece>> = {
    shutter: { asset: assetOf("shutter", unit), ...at(0, 0, 0) },
    poster: { asset: "poster_soon", ...at(door, POSTER.up, POSTER.out) },
    grip: { asset: "shutter_grip", ...at(door - BESIDE_THE_POSTER, 0, 0) },
    slot: { asset: "shutter_slot", ...at(slot, 0, 0) },
    flap: { asset: "shutter_flap", ...at(slot, SLOT.up + SLOT.h / 2 + 0.002, 0.004 - SLOT.face), pitch: -open * WIDE_OPEN },
    eyes: { asset: WHO[unit.name] ?? "shutter_eyes_person", ...at(slot + aside, SLOT.up - (1 - seen) * 0.04, 0.018 - SHEET), scale: [seen, seen * (1 - 0.92 * shut), seen] },
  };
  return Object.fromEntries(Object.entries(parts).map(([part, piece]) => [`${part}_${i}`, piece]));
}

export const SHUT: Readonly<Record<ShutterPart, Piece>> = Object.assign({}, ...UNITS.map((unit, i) => poseShutter(unit, i, null, Infinity)));

export function answerKnocks({ notes, move, show, play, offer }: Pick<LiveRoom<ShutterPart>, "notes" | "move" | "show" | "play" | "offer">): (clock: number) => void {
  const known = UNITS.map((): { note: Bench | null; isOver: boolean } => ({ note: null, isOver: false }));
  let heardUntil: number | null = null;
  return (clock) => {
    for (const [i, unit] of UNITS.entries()) {
      const note = notes.read(`shutter_${i}`);
      const since = note ? clock - note.at / 1000 : Infinity;
      const state = known[i]!;
      if (note?.at !== state.note?.at) [state.note, state.isOver] = [note, false];
      if (!state.isOver) {
        const parts = poseShutter(unit, i, note?.work ?? null, since);
        for (const [part, piece] of Object.entries(parts)) move(part as ShutterPart, piece);
        show(`eyes_${i}`, parts[`eyes_${i}`]!.scale![0] > 0);
      }
      state.isOver = since > LOOKS.over;
      const stance = standsAt(unit);
      const spotOf = (across: number, up: number): Vec => {
        const { x, z } = toWorldSpot(stance, besideDoor(unit) + across, IN_FRONT);
        return [x, stance.y + up, z];
      };
      const [hand, eye] = [spotOf(-BESIDE_THE_POSTER, GRIP.up), spotOf(BESIDE_THE_POSTER, SLOT.up)];
      if (note && heardUntil !== null) {
        const before = heardUntil - note.at / 1000;
        const heard = note.work === "peek" ? [[0, lift, eye], [LOOKS.over, clack, eye]] as const : [[0, rattle, hand]] as const;
        for (const [time, ring, at] of heard) if (time > before && time <= since) play(ring, at);
      }
      offer({ at: hand, verb: "Rattle the shutter", press: () => notes.write(`shutter_${i}`, "rattle") });
      if (note?.work !== "peek" || state.isOver) offer({ at: eye, verb: "Peek through the letter slot", press: () => notes.write(`shutter_${i}`, "peek") });
    }
    heardUntil = clock;
  };
}
