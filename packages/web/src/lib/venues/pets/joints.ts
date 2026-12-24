import type { Vec } from "../../world/sculptor.ts";

export type Joints = Readonly<Record<string, Vec>>;

export const JOINTS = {
  pig: { body: [0, 0.092, 0], head: [0, 0.112, 0.12], ears: [0, 0.148, 0.112], eyes: [0, 0.126, 0.168], snout: [0, 0.112, 0.12], fore: [0, 0.05, 0.085], hind: [0, 0.05, -0.095] },
  rabbit: { body: [0, 0.075, -0.06], head: [0, 0.175, 0.125], left_ear: [-0.024, 0.24, 0.092], right_ear: [0.024, 0.24, 0.092], eyes: [0, 0.213, 0.161], snout: [0, 0.175, 0.125], fore: [0, 0.09, 0.09], hind: [0, 0.05, -0.05] },
  hamster: { body: [0, 0.052, 0], ears: [0, 0.098, 0.052], eyes: [0, 0.074, 0.0855], paws: [0, 0.036, 0.074], feet: [0, 0.018, 0] },
  tortoise: { body: [0, 0.075, 0], head: [0, 0.07, 0.13], eyes: [0, 0.1, 0.188], fore: [0, 0.055, 0.09], hind: [0, 0.055, -0.09] },
  bird: { body: [0, 0.062, 0], head: [0, 0.12, 0.02], eyes: [0, 0.1365, 0.0335], folded: [0, 0.062, 0], left: [-0.026, 0.085, 0.012], right: [0.026, 0.085, 0.012] },
  parrot: { body: [0, 0.15, 0], head: [0, 0.265, 0.03], eyes: [0, 0.295, 0.056] },
  moss: { body: [0, 0.13, 0], eyes: [0, 0.16, 0.115], ears: [0, 0.235, 0.01], feet: [0, 0.035, 0] },
  comet: { body: [0, 0, 0], tail: [0, 0, -0.062], veil: [0, 0, -0.132] },
} as const satisfies Readonly<Record<string, Joints>>;

export type Creature = keyof typeof JOINTS;
