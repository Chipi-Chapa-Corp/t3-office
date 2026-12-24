import { Carver } from "./carver.ts";
import { BRASS, IRON, LIT, SIDES } from "./shopJoinery.ts";

export const PHOTO_BOOTH: Readonly<Record<string, () => Carver>> = {
  photo_booth: () => {
    const a = new Carver(738, 0.25);
    const [shell, cream] = [0xc2486a, 0xfff1cc];
    a.box([1.64, 1.2, 0.09], [0, 0, 0.045], IRON, 0.012);
    a.box([1.64, 1.2, 0.16], [0, 0, 1.99], shell, 0.03);
    a.box([1.64, 0.05, 1.85], [0, 0.575, 1], shell);
    a.box([0.05, 1.2, 1.85], [-0.795, 0, 1], shell);
    a.box([0.34, 1.2, 1.85], [0.65, 0, 1], shell, 0.02);
    a.box([0.5, 1, 0.1], [-0.5, 0.02, 0.45], 0x5b4a8c, 0.04);
    a.box([0.42, 0.94, 0.34], [-0.53, 0.03, 0.25], IRON);
    a.box([0.012, 0.44, 0.34], [0.476, 0.02, 1.24], 0x1a1c24, 0, LIT);
    a.ball(0.045, [0.47, 0.02, 1.5], 0x2a3038, 2);
    for (const y of SIDES) a.box([0.012, 0.09, 0.62], [0.474, 0.02 + y * 0.32, 1.3], cream, 0, LIT);
    a.tube([[-0.77, -0.57, 1.86], [0.48, -0.57, 1.86]], 0.012, BRASS, 6);
    for (let i = 0; i < 9; i += 1) a.cylinder(0.042, 1.02, [-0.74 + i * 0.075, -0.57 + (i % 2) * 0.018, 0.83], i % 2 ? 0x5b4a8c : 0x6d5aa6, 0.01, 8);
    a.box([1.1, 0.03, 0.2], [0.05, -0.61, 1.99], cream, 0.02, LIT);
    a.box([0.09, 0.02, 0.24], [0.65, -0.605, 1.05], IRON, 0.01);
    for (let i = 0; i < 4; i += 1) a.box([0.1, 0.008, 0.1], [0.58, -0.604, 1.62 - i * 0.115], [0xf3bf52, 0x8ae07a, 0x4ad0d8, 0xf0487a][i]!, 0.004, { glow: true });
    return a;
  },
};
