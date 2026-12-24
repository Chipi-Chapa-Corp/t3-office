import { hiss, ringOf, tone } from "../../audio/rings.ts";
import type { Piece, Ring } from "../../venues/venue.ts";
import { type Fitting, STILL } from "../fittings/fitting.ts";
import { beside } from "../fittings/household.ts";
import { eased, Glide, whenRung } from "../fittings/switches.ts";
import { TAPES } from "../props/sizes.ts";
import { PENTATONIC } from "./synthHome.ts";

const COUNT = TAPES.rows * TAPES.row;
const NOTES = 9;
const STICKS_OUT = 0.05;

function recorded(nth: number): Ring {
  const [stride, first, beat] = [1 + (nth % 4), nth % PENTATONIC.length, 0.16 + (nth % 3) * 0.05];
  const played = Array.from({ length: NOTES }, (_, i) => ({ i, pitch: PENTATONIC[(first + i * stride + (i >> 2)) % PENTATONIC.length]! })).filter(({ i }) => (i + nth) % 5 !== 3);
  return ringOf(
    played.flatMap(({ i, pitch }) => [tone(pitch, 0.07, 0.34, { shape: "triangle", after: 0.3 + i * beat }), tone(pitch / 2, 0.035, 0.3, { after: 0.3 + i * beat })]),
    [hiss(3800, 0.02, NOTES * beat + 0.5), hiss(900, 0.07, 0.05)],
  );
}

export function tapeShelf(shelf: Piece): Fitting {
  const tape = (nth: number, share: number): Piece => ({
    asset: "synth_tape",
    at: beside(shelf, [((nth % TAPES.row) + 0.5) * (TAPES.wide / TAPES.row) - TAPES.wide / 2, Math.floor(nth / TAPES.row) * TAPES.tall + 0.063, 0.075 + share * STICKS_OUT]),
    turn: shelf.turn ?? 0,
  });
  return {
    ...STILL,
    pieces: [shelf],
    moving: { tape: tape(0, 1) },
    run(live) {
      const [glide, chosen] = [new Glide(), whenRung(live, "nth")];
      let out = 0;
      return ({ dt }) => {
        const nth = Number(live.notes.read("nth")?.work ?? 0);
        chosen(() => live.play(recorded(nth), shelf.at));
        const share = glide.toward(out === nth ? 1 : 0, dt, 0.2);
        if (share === 0) out = nth;
        live.move("tape", tape(out, eased(share)));
        live.offer({ at: beside(shelf, [0, 0, 0.6]), verb: "Play another tape", press: () => live.notes.write("nth", String((nth * 11 + 37) % COUNT)) });
      };
    },
  };
}
