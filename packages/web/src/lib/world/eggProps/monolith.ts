import { Carver } from "../carver.ts";
import { LACQUER_CODE } from "../sculptor.ts";

const UNIT = 0.29;

export function monolith2001(): Carver {
  const a = new Carver(884, 0);
  a.box([UNIT * 4, UNIT, UNIT * 9], [0, 0, UNIT * 4.5], 0x08090c, 0.004, { code: LACQUER_CODE });
  return a;
}
