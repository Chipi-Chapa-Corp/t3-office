import type { Bench } from "@t3-office/protocol";
import type { Vec } from "../../world/sculptor.ts";
import { type Clay, readClay, writeClay } from "../pottery/clay.ts";
import { clayIn, isRaw, POT } from "../pottery/making.ts";
import { Ear, hertzOf, MISSING, OLD_POTS, PHRASE_SECONDS, singsLike, songOf, STEP_SECONDS } from "../pottery/song.ts";
import { singPot } from "../pottery/sounds.ts";
import type { Deed, LiveRoom, Running, WareRoom } from "../venue.ts";
import type { Chamber } from "./plan.ts";

export const GAP = "gap";
const LIT = { asleep: 0.3, awake: 1, whole: 0.8 } as const;
const WAKES = 0.4;
const FADES = 2.5;
const STANDS_WITHIN = 0.2;

type Sung = Pick<Bench, "at"> | null;

const isTheMissing = (clay: Clay) => singsLike(clay, OLD_POTS[MISSING]!);

export function isWhole(gap: Pick<Bench, "work"> | null): boolean {
  return gap !== null && isTheMissing(readClay(gap.work));
}

export function standingAt(niche: Vec, wares: Pick<WareRoom, "lying">): Clay | null {
  const pot = wares.lying(POT).find(({ at }) => Math.hypot(at[0] - niche[0], at[1] - niche[1], at[2] - niche[2]) < STANDS_WITHIN);
  return pot ? clayIn(pot.id) : null;
}

function secondsSince(sung: Sung, clock: number): number {
  return sung ? clock - sung.at / 1000 : Infinity;
}

export function phraseSecond(nth: number, sung: Sung, whole: Sung, clock: number): number | null {
  const [alone, together] = [secondsSince(sung, clock), secondsSince(whole, clock)];
  const inTurn = together - nth * PHRASE_SECONDS;
  const everybody = together - OLD_POTS.length * PHRASE_SECONDS;
  return [everybody, inTurn, alone].find((second) => second >= 0 && second < PHRASE_SECONDS) ?? null;
}

export function lightIn(nth: number, sung: Sung, whole: Sung, clock: number): number {
  const wakes = (second: number, stays: number) => {
    if (second < 0 || second === Infinity) return LIT.asleep;
    const after = Math.max(0, second - PHRASE_SECONDS) / FADES;
    return LIT.asleep + (LIT.awake - LIT.asleep) * Math.min(1, second / WAKES) - (LIT.awake - stays) * Math.min(1, after);
  };
  return Math.max(wakes(secondsSince(sung, clock), LIT.asleep), wakes(secondsSince(whole, clock) - nth * PHRASE_SECONDS, LIT.whole));
}

export function openChoir(live: LiveRoom, chambers: readonly Chamber[], brightness: number): Running {
  const ears = chambers.map(() => new Ear());
  const nameOf = (nth: number) => `old-${nth + 1}`;
  const blowAcross = (nth: number): Deed => ({ at: chambers[nth]!.niche, verb: "Blow across it", press: () => live.notes.write(nameOf(nth), "sings") });

  const fillTheGap = (niche: Vec) => {
    const held = live.wares.held(POT);
    if (!held || isRaw(held.made)) return;
    const press = () => {
      live.wares.put(held.id, niche);
      if (isTheMissing(clayIn(held.id))) live.notes.write(GAP, writeClay(clayIn(held.id)));
    };
    live.offer({ at: niche, verb: "Stand it in the gap", isWithHeld: true, press });
  };

  return {
    step({ clock }) {
      const gap = live.notes.read(GAP);
      const whole = isWhole(gap) ? gap : null;
      for (const [nth, { niche }] of chambers.entries()) {
        const standing = nth === MISSING ? standingAt(niche, live.wares) : null;
        const clay = standing ?? (nth !== MISSING || whole ? OLD_POTS[nth]! : null);
        if (!clay) fillTheGap(niche);
        const sung = clay ? live.notes.read(nameOf(nth)) : null;
        live.shine(nth, brightness * lightIn(nth, sung, whole, clock));
        const second = phraseSecond(nth, sung, whole, clock);
        const note = !clay || second === null ? null : ears[nth]!.catches(`${Math.round(clock - second)}`, songOf(clay), second);
        if (note) live.play(singPot(hertzOf(note.pitch), note.steps * STEP_SECONDS), niche);
        if (clay && second === null) live.offer(blowAcross(nth));
      }
    },
  };
}
