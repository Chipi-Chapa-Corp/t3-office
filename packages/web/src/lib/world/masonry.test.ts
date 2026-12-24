import { expect, it } from "vitest";
import { FACADE } from "./facadeShader.ts";
import { Masonry } from "./masonry.ts";
import { PLAN_STEPS } from "./quadStore.ts";
import { Stance } from "./stance.ts";

const [WIDE, HIGH, DEEP] = [5, 2, 3];
const RED = 0xa8674f;

it.each(["brick", "stucco", "stone", "clapboard"] as const)("paints no windows on a parapet or a pier of %s", (kind) => {
  const stone = new Masonry(new Stance());
  stone.open();
  stone.box(0, 0, 0, WIDE, HIGH, DEEP, RED, kind);
  stone.relief(0, HIGH, WIDE, HIGH, 0.3, RED, 0, kind);
  const { plan, style, normal } = stone.pack();
  const bays = Array.from({ length: style.length / 4 }, (_, corner) => corner).flatMap((corner) => (style[corner * 4 + 3] === FACADE[kind] && normal[corner * 4 + 1] === 0 ? [plan[corner * 4]! / PLAN_STEPS] : []));
  expect(bays.length).toBeGreaterThanOrEqual(20);
  expect(Math.min(...bays)).toBeGreaterThan(WIDE);
});
