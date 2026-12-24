import { expect, it } from "vitest";
import { LAMPLIGHT_GLSL } from "./paintPass.ts";

type Lamplight = (col: number, bright: number, glow: number, amber: number, lit: number) => number;

function runOnGrey(glsl: string): Lamplight {
  const script = glsl
    .replace(/const float/g, "const")
    .replace(/vec3 lamplight\([^)]*\)/, "function lamplight(col, bright, glow, amber, lit)");
  const { max } = Math;
  const vec3 = (value: number) => value;
  const mix = (from: number, to: number, share: number) => from + (to - from) * share;
  return new Function("max", "vec3", "mix", `${script}; return lamplight;`)(max, vec3, mix) as Lamplight;
}

const WHITE_FLOOR = 0.8;
const MOONLIT = 0.06;

it("adds the light of a lamp once, however brightly the sun and other lamps light the floor", () => {
  const lamplight = runOnGrey(LAMPLIGHT_GLSL);
  const addedAt = (lit: number) => lamplight(WHITE_FLOOR * lit, WHITE_FLOOR * lit, 1, 0.5, lit);
  for (const lit of [0.12, 0.25, 0.5, 1]) expect(addedAt(lit), `lit ${lit}`).toBeLessThan(addedAt(MOONLIT) * 2);
});
