import { Carver } from "../carver.ts";
import { CHROME_CODE } from "../sculptor.ts";
import { BRASS, IRON, LIT, SIDES, UP, WALNUT } from "../shopJoinery.ts";
import { legs } from "./stands.ts";

const TOP = 0.76;
const [WIDE, DEEP, BASE, LID, GAP] = [0.52, 0.35, 0.074, 0.05, 0.007] as const;
const [LEATHER, WORN, THREAD, LIGHT] = [0x3b241a, 0x553526, 0x8d6a45, 0xffcf4a] as const;

function pulpBriefcase(): Carver {
  const a = new Carver(892, 0.2);
  legs(a, [[-0.25, -0.16], [0.25, -0.16], [-0.25, 0.16], [0.25, 0.16]], TOP - 0.03, 0.03, WALNUT);
  a.box([0.62, 0.44, 0.03], [0, 0, TOP - 0.015], WALNUT, 0.009);
  for (const side of SIDES) {
    a.box([0.46, 0.018, 0.07], [0, side * 0.166, TOP - 0.064], 0x5f3f2b, 0.004);
    a.box([0.018, 0.28, 0.07], [side * 0.256, 0, TOP - 0.064], 0x5f3f2b, 0.004);
  }
  a.box([0.52, 0.34, 0.02], [0, 0, 0.2], 0x7a5339, 0.006);
  a.at([0, 0.005, TOP], [0, 0, 0], () => {
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.011, 0.006, [x * 0.225, y * 0.14, 0], BRASS, 0.002, 8);
    const seam = 0.005 + BASE;
    a.box([WIDE, DEEP, BASE], [0, 0, 0.005 + BASE / 2], LEATHER, 0.016);
    a.box([WIDE, DEEP, LID], [0, 0, seam + GAP + LID / 2], LEATHER, 0.016);
    a.box([WIDE - 0.022, DEEP - 0.022, 0.03], [0, 0, seam + GAP / 2], LIGHT, 0, LIT);
    for (const [z, tall] of [[seam - 0.0068, 0.012], [seam + GAP + 0.0068, 0.012]] as const) a.box([WIDE + 0.004, DEEP + 0.004, tall], [0, 0, z], 0x94692a, 0.003);
    for (const x of SIDES) for (const y of SIDES) {
      for (const [z, tall] of [[0.0225, 0.032], [seam + GAP + LID - 0.0165, 0.03]] as const) a.box([0.052, 0.052, tall], [x * (WIDE / 2 - 0.0235), y * (DEEP / 2 - 0.0235), z], WORN, 0.013);
    }
    for (const side of SIDES) {
      a.tube([[side * 0.2, -0.12, seam + GAP + LID], [side * 0.2, 0.12, seam + GAP + LID]], 0.0014, THREAD, 4);
      a.tube([[-0.2, side * 0.12, seam + GAP + LID], [0.2, side * 0.12, seam + GAP + LID]], 0.0014, THREAD, 4);
    }
    const front = -DEEP / 2;
    for (const side of SIDES) {
      const x = side * 0.17;
      a.box([0.044, 0.008, 0.03], [x, front - 0.004, seam - 0.021], BRASS, 0.002, { code: CHROME_CODE });
      a.box([0.03, 0.007, 0.046], [x, front - 0.0095, seam + 0.0035], BRASS, 0.003, { code: CHROME_CODE });
      a.box([0.038, 0.008, 0.016], [x, front - 0.004, seam + GAP + 0.019], BRASS, 0.002, { code: CHROME_CODE });
      a.box([0.024, 0.014, 0.024], [side * 0.072, front - 0.007, 0.045], BRASS, 0.004);
    }
    a.tube([[-0.072, front - 0.012, 0.045], [-0.071, front - 0.034, 0.036], [-0.054, front - 0.052, 0.027], [0.054, front - 0.052, 0.027], [0.071, front - 0.034, 0.036], [0.072, front - 0.012, 0.045]], 0.0095, WORN, 8);
    a.at([0, front - 0.0005, seam + GAP + 0.0275], [0, 0, 0], () => {
      a.box([0.086, 0.01, 0.034], [0, -0.004, 0], IRON, 0.003);
      for (const x of [-0.0245, 0, 0.0245]) {
        a.cylinder(0.0125, 0.0185, [x - 0.00925, -0.005, 0], 0xe8d9b0, 0.0015, 14, { turn: [0, UP, 0] });
        a.write("6", 0.0145, [x, -0.0178, 0], 0x1a1512, [0, 0, 0], 0.0014);
      }
    });
  });
  return a;
}

export const BRIEFCASE = { pulp_briefcase: pulpBriefcase } as const;
