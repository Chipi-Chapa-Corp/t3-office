import { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { GLOW_CODE } from "../sculptor.ts";
import { BRASS, LIT, TAU, UP } from "../shopJoinery.ts";
import { ribbon } from "./joinery.ts";

const [SLATE, NIGHT, STEP, GILT] = [0x3c4654, 0x333e4e, 0x5b6777, BRASS] as const;
const TEAL: Skin = { color: 0x2fcfc4, code: GLOW_CODE };
const SIDES = 8;
const EIGHTH = TAU / SIDES;
const CRADLE_TOP = 1;

const facet = (radius: number): number => radius * Math.cos(EIGHTH / 2);

export function deadlockUrn(): Carver {
  const a = new Carver(899, 0);
  a.at([0, 0, 0], [0, 0, EIGHTH / 2], () => {
    a.lathe([[0.56, 0], [0.56, 0.075], [0.545, 0.09], [0.48, 0.09]], [0, 0, 0], STEP, SIDES, { isOpen: true });
    a.lathe([[0.48, 0.09], [0.48, 0.155], [0.465, 0.17], [0.36, 0.17]], [0, 0, 0], SLATE, SIDES, { isOpen: true });
    a.lathe([[0.36, 0.17], [0.36, 0.2], [0.3, 0.235]], [0, 0, 0], GILT, SIDES, { isOpen: true });
    a.lathe([[0.3, 0.235], [0.235, 0.3], [0.2, 0.5], [0.21, 0.68], [0.29, 0.79]], [0, 0, 0], NIGHT, SIDES, { isOpen: true });
    a.lathe([[0.29, 0.79], [0.345, 0.8], [0.355, 0.815], [0.355, 0.84], [0.34, 0.855], [0.27, 0.86]], [0, 0, 0], GILT, SIDES, { isOpen: true });
    a.lathe([[0.27, 0.86], [0.255, 0.885], [0.2, 0.885], [0.17, 0.862], [0.0001, 0.852]], [0, 0, 0], SLATE, SIDES, { isOpen: true });
  });
  a.lathe([[0.15, 0.8635], [0.0001, 0.857]], [0, 0, 0], TEAL.color, 12, { ...LIT, isOpen: true });
  for (let i = 0; i < SIDES; i += 1) {
    a.at([0, 0, 0], [0, 0, i * EIGHTH], () => {
      inlay(a, i);
      if (i % 2 === 0) claw(a);
      else fin(a);
    });
  }
  return a;
}

function inlay(a: Carver, i: number): void {
  a.at([0, -facet(0.48) - 0.003, 0.127], [0, 0, 0], () => ribbon(a, i % 2 ? [[-0.1, 0], [0.1, 0]] : [[-0.12, -0.014], [-0.05, 0.014], [0, -0.014], [0.05, 0.014], [0.12, -0.014]], 0.012, TEAL));
}

function fin(a: Carver): void {
  a.plate([[0.15, 0.24], [0.33, 0.215], [0.33, 0.26], [0.262, 0.34], [0.235, 0.52], [0.262, 0.7], [0.32, 0.79], [0.15, 0.79]], 0.04, [0.02, 0, 0], STEP, 0, { turn: [UP, 0, -UP] });
}

function claw(a: Carver): void {
  a.at([0, -facet(0.212) - 0.004, 0.5], [0, 0, 0], () => {
    ribbon(a, [[0, 0.15], [0.036, 0.05], [0, -0.05], [-0.036, 0.05], [0, 0.15]], 0.01, TEAL);
    ribbon(a, [[0, -0.05], [0, -0.16]], 0.01, TEAL);
  });
  a.plate([[0.22, 0.85], [0.3, 0.85], [0.32, 0.91], [0.3, 0.965], [0.258, CRADLE_TOP], [0.234, CRADLE_TOP - 0.01], [0.264, 0.93]], 0.05, [0.025, 0, 0], GILT, 0.004, { turn: [UP, 0, -UP] });
}
