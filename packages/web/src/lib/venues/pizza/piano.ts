import type { Vec } from "../../world/sculptor.ts";
import type { KeeperPose } from "../../world/keeper.ts";
import { Easing, reachFor } from "../kitchen/reach.ts";
import { pluck } from "../kitchen/sounds.ts";
import { on } from "../kitchen/stand.ts";
import type { Guest, LiveRoom, Piece, SeatKey } from "../venue.ts";
import { PIANO } from "./sizes.ts";
import { press, readTune, secondsOf, writeTune } from "./tune.ts";

const SCALE = [0, 2, 4, 5, 7, 9, 11, 12] as const;
const NAMES = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si", "Do"] as const;
const LETTERS = ["A", "S", "D", "F", "G", "H", "J", "K"] as const;
const MIDDLE_C = 261.63;
const HEARD_AFTER = 0.7;
const DOWN = { for: 0.2, by: 0.07 } as const;
const LISTENS = { for: 4, notes: 6 } as const;
const HANDS_FROM = 4;

export type PianoKey = `key${number}`;
export const PIANO_KEYS: readonly SeatKey[] = LETTERS.map((label, i) => ({ code: `Key${label}`, label, verb: NAMES[i]! }));

const keyAt = (piano: Piece, key: number, pressed: number): Piece => on(piano, "piano_key", (key - (SCALE.length - 1) / 2) * PIANO.pitch, PIANO.depth / 2 - 0.34, PIANO.keys, { turn: piano.turn!, pitch: DOWN.by * pressed });
const fingertipOn = (piano: Piece, key: number, pressed: number): Vec => on(piano, "piano_key", (key - (SCALE.length - 1) / 2) * PIANO.pitch, PIANO.depth / 2 - 0.34 - PIANO.keyDeep * 0.8, PIANO.keys + 0.055 - 0.02 * pressed, {}).at;

export const pianoKeys = (piano: Piece): Readonly<Record<PianoKey, Piece>> => Object.fromEntries(SCALE.map((_, key) => [`key${key}`, keyAt(piano, key, 0)]));

export function playPiano({ notes, move, play, bend, inWorld }: LiveRoom<PianoKey>, piano: Piece): (clock: number, dt: number, guests: readonly Guest[], pressed: (code: string) => boolean) => KeeperPose | null {
  const easing = new Easing();
  let until = -Infinity;
  const sound = (key: number) => play(pluck(MIDDLE_C * 2 ** (SCALE[key]! / 12), false), piano.at);
  return (clock, dt, guests, pressed) => {
    const player = guests.find(({ seat }) => seat?.startsWith("piano_stool-"));
    const struck = player?.isYou ? LETTERS.flatMap((letter, key) => (pressed(`Key${letter}`) ? [key] : [])) : [];
    if (struck.length > 0) {
      notes.write("piano", writeTune(press(readTune(notes.read("piano")), struck, clock)));
      struck.forEach(sound);
    }
    const tune = readTune(notes.read("piano"));
    const now = player?.isYou ? clock : clock - HEARD_AFTER;
    if (!player?.isYou && until > -Infinity) for (const one of tune) if (secondsOf(one) > until && secondsOf(one) <= now) sound(one.key);
    until = now;
    const isDown = (key: number): number => (tune.some((one) => one.key === key && now >= secondsOf(one) && now - secondsOf(one) < DOWN.for) ? 1 : 0);
    for (const key of SCALE.keys()) move(`key${key}`, keyAt(piano, key, isDown(key)));
    if (player) {
      const share = easing.towards(player.id, 1, dt);
      const lastOf = (isRight: boolean) => tune.findLast((one) => one.key >= HANDS_FROM === isRight && secondsOf(one) <= now)?.key ?? (isRight ? 5 : 2);
      bend(player, (_, bearer) => {
        for (const side of [-1, 1] as const) {
          const key = lastOf(side > 0);
          reachFor(inWorld, bearer, side, fingertipOn(piano, key, isDown(key)), share, 0.35);
        }
      });
    }
    const recent = tune.filter((one) => now - secondsOf(one) < LISTENS.for && secondsOf(one) <= now);
    if (recent.length < LISTENS.notes) return null;
    const sway = Math.sin(clock * 4.4);
    return { yaw: 0.25 * sway, headYaw: -0.15 * sway, headPitch: 0.06 + 0.07 * Math.abs(sway), isWaving: false, right: [-0.9 - 0.25 * sway, 0.1, -1.5], left: [-0.9 + 0.25 * sway, -1.5] };
  };
}
