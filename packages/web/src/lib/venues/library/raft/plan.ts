import type { Block } from "../../../elsewhere/elsewhere.ts";
import type { Vec } from "../../../world/sculptor.ts";

export const RAFT = { half: 2.3, long: 3.1 } as const;
export const WATER = -0.34;
export const WIGWAM = { at: [-0.35, 0, 1.55], half: 1.05, deep: 0.8, tall: 1.5 } as const;
export const HEARTH: Vec = [-1.25, 0, -0.65];
export const ROD: Vec = [1.1, 0.5, -2.75];
export const OAR: Vec = [1.65, 0.75, 2.95];
export const BLANKET: Vec = [1.25, 0, 0.1];
export const EDGE: Vec = [-0.7, 0, -2.7];
export const FLOAT: Vec = [2.1, WATER + 0.05, -5.4];

const TALL = 3;

export function raftWalls(): Block[] {
  const { half, long } = RAFT;
  const [x, , out] = WIGWAM.at;
  return [
    { from: [-half - 1, 0, -long - 1], to: [half + 1, TALL, -long] },
    { from: [-half - 1, 0, long], to: [half + 1, TALL, long + 1] },
    { from: [-half - 1, 0, -long], to: [-half, TALL, long] },
    { from: [half, 0, -long], to: [half + 1, TALL, long] },
    { from: [x - WIGWAM.half, 0, out - WIGWAM.deep], to: [x + WIGWAM.half, WIGWAM.tall, out + WIGWAM.deep] },
    { from: [HEARTH[0] - 0.4, 0, HEARTH[2] - 0.4], to: [HEARTH[0] + 0.4, 0.5, HEARTH[2] + 0.4] },
  ];
}
