import type { Block } from "../../../elsewhere/elsewhere.ts";
import type { Quad } from "../../../world/plan.ts";

export const DECK = { half: 4, stern: 13, straight: -4, bow: 10.2, walkable: 9 } as const;
export const HATCH = { x: 1.3, out: 2.5 } as const;
export const RAIL = { height: 1, thick: 0.14 } as const;
export const SEA = -3;
export const MASTS = [-6.4, 6.6] as const;
export const HELM = 10.4;
export const LANTERN = { x: 0.62, up: 2.05 } as const;
export const NEST = { out: MASTS[1] - 0.86, up: 11.4, half: 0.3 } as const;
export const OVENS = { at: -4.1, x: 1.5, out: 0.9 } as const;
export const COMPANION = { at: 8.6, x: 0.95, out: 0.75 } as const;

const TALL = 3;
const STEPS = 6;

export function halfWidthAt(out: number): number {
  const ahead = Math.max(0, DECK.straight - out);
  return DECK.half * Math.sqrt(Math.max(0, 1 - (ahead / DECK.bow) ** 2));
}

const block = (x0: number, x1: number, out0: number, out1: number, up = TALL): Block => ({ from: [x0, 0, out0], to: [x1, up, out1] });

export function shipWalls(): Block[] {
  const bow = Array.from({ length: STEPS }, (_, i) => {
    const deep = (DECK.straight + DECK.walkable) / STEPS;
    const out = DECK.straight - i * deep;
    return { out, deep, half: halfWidthAt(out - deep) };
  });
  return [
    ...[-1, 1].flatMap((side) => [
      block(...sorted(side * DECK.half, side * (DECK.half + 1)), DECK.straight, DECK.stern),
      ...bow.map(({ out, deep, half }) => block(...sorted(side * half, side * (DECK.half + 1)), out - deep, out)),
    ]),
    block(-DECK.half, DECK.half, DECK.stern, DECK.stern + 1),
    block(-DECK.half, DECK.half, -DECK.walkable - 1, -DECK.walkable),
    ...MASTS.map((out) => block(-0.3, 0.3, out - 0.3, out + 0.3)),
    block(-OVENS.x, OVENS.x, OVENS.at - OVENS.out, OVENS.at + OVENS.out),
    block(-COMPANION.x, COMPANION.x, COMPANION.at - COMPANION.out, COMPANION.at + COMPANION.out),
    block(-0.75, 0.75, HELM - 0.25, HELM + 0.25),
    ...nestWalls(),
  ];
}

function sorted(a: number, b: number): [number, number] {
  return a < b ? [a, b] : [b, a];
}

export const WALKABLE: Quad = { x0: -DECK.half, x1: DECK.half, z0: -DECK.walkable, z1: DECK.stern };

function nestWalls(): Block[] {
  const { out, up, half } = NEST;
  const wall = (x0: number, x1: number, out0: number, out1: number): Block => ({ from: [x0, up, out0], to: [x1, up + TALL, out1] });
  return [
    wall(-2, 2, out - half - 1, out - half),
    wall(-2, 2, out + half, out + half + 1),
    wall(-2, -half, out - half, out + half),
    wall(half, 2, out - half, out + half),
  ];
}

export const NEST_FLOOR: Quad = { x0: -NEST.half, x1: NEST.half, z0: NEST.out - NEST.half, z1: NEST.out + NEST.half };
