import { GUITAR_MODELS, type GuitarKind, lengthOf, nutOf } from "./models.ts";

export const SLATS = -0.14;
export const HOOK = { high: 2.04, middle: 1.98, low: 1.5 } as const;
const OFF_WALL = 0.03;
const FACING_OUT = Math.PI / 2;

export interface HungGuitar {
  readonly kind: GuitarKind;
  readonly at: readonly [side: number, up: number, ahead: number];
  readonly rotY: number;
}

export function hang(kind: GuitarKind, side: number, hook: number): HungGuitar {
  const model = GUITAR_MODELS[kind];
  return { kind, at: [side, hook - nutOf(model) + lengthOf(model)[0], SLATS + OFF_WALL + model.depth], rotY: FACING_OUT };
}

function stand(kind: GuitarKind, side: number, up: number, ahead: number, turn = 0): HungGuitar {
  return { kind, at: [side, up, ahead], rotY: FACING_OUT + turn };
}

export const STAND_FOOT = 0.17;
export const PLINTH = 0.34;
export const CORNER_STANDS = [[-0.5, 0.16], [-0.12, 0.3]] as const;
export const WINDOW_STANDS = [-0.46, 0, 0.46] as const;

const row = (kinds: readonly GuitarKind[], hook: number): readonly HungGuitar[] => kinds.map((kind, i) => hang(kind, ((i + 0.5) / kinds.length - 0.5) * 1.26, hook));

export const GUITARS_ON: Readonly<Record<string, readonly HungGuitar[]>> = {
  guitar_wall_acoustic: row(["dreadnought", "classical_guitar", "dreadnought"], HOOK.high),
  guitar_wall_electric: row(["electric_guitar", "hollow_guitar", "electric_guitar"], HOOK.middle),
  guitar_wall_low: row(["bass_guitar", "electric_guitar", "bass_guitar"], HOOK.high),
  guitar_wall_small: [...row(["ukulele", "ukulele", "ukulele", "ukulele"], HOOK.high), ...row(["ukulele", "ukulele", "ukulele"], HOOK.low)],
  window_guitars: [stand("hollow_guitar", WINDOW_STANDS[0], PLINTH + STAND_FOOT, 0.02), stand("dreadnought", WINDOW_STANDS[1], PLINTH + STAND_FOOT, 0.06), stand("electric_guitar", WINDOW_STANDS[2], PLINTH + STAND_FOOT, 0.02)],
  guitar_corner: [stand("classical_guitar", CORNER_STANDS[0][0], STAND_FOOT, CORNER_STANDS[0][1], 0.25), stand("electric_guitar", CORNER_STANDS[1][0], STAND_FOOT, CORNER_STANDS[1][1], 0.1)],
};
