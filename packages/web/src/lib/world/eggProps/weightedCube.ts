import { Carver } from "../carver.ts";
import { GLOW_CODE, type Vec } from "../sculptor.ts";
import { SIDES, UP } from "../shopJoinery.ts";

const [CORE, ARMOUR, RIM, INLAY, PLATE, GROOVE] = [0x7d848e, 0xdfe3e7, 0xc3c9d0, 0xb4bbc4, 0xeceef0, 0x454b55] as const;
const PINK = 0xf27fb2;
const HALF = 0.36;
const HEART = [[0, -0.092], [0.052, -0.045], [0.084, -0.006], [0.094, 0.028], [0.084, 0.058], [0.058, 0.072], [0.026, 0.066], [0, 0.038], [-0.026, 0.066], [-0.058, 0.072], [-0.084, 0.058], [-0.094, 0.028], [-0.084, -0.006], [-0.052, -0.045]] as const;
const FACES: readonly Vec[] = [[0, 0, 0], [0, 0, UP], [0, 0, UP * 2], [0, 0, -UP], [-UP, 0, 0]];

function face(a: Carver): void {
  a.at([0, -HALF + 0.028, 0], [UP, 0, 0], () => {
    a.lathe([[0.194, -0.004], [0.168, 0.022], [0.144, 0.004]], [0, 0, 0], RIM, 16, { isOpen: true, smooth: 130 });
    a.lathe([[0.146, 0.005], [0, 0.0055]], [0, 0, 0], PLATE, 16, { isOpen: true, smooth: 90 });
    const outline = [...HEART, HEART[0]].map(([x, y]): Vec => [x, y - 0.004, 0.0095]);
    a.sheet([outline, outline.map((): Vec => [0, 0, 0.0095])], [0, 0, -1], () => ({ color: PINK }));
  });
  for (const turn of [0, UP, UP * 2, -UP]) {
    a.at([0, -HALF + 0.026, 0], [0, turn, 0], () => {
      a.quad(0.07, 0.15, [0, -0.004, 0.26], GROOVE);
      a.quad(0.022, 0.15, [0, -0.007, 0.26], PINK, { code: GLOW_CODE });
    });
  }
}

export function companionCube(): Carver {
  const a = new Carver(886, 0);
  a.at([0, 0, HALF], [0, 0, 0], () => {
    a.box([HALF * 2 - 0.05, HALF * 2 - 0.05, HALF * 2 - 0.05], [0, 0, 0], CORE, 0.02);
    for (const turn of FACES) a.at([0, 0, 0], turn, () => face(a));
    a.mirrored(() => {
      for (const y of SIDES) for (const z of SIDES) {
        a.box([0.235, 0.235, 0.235], [HALF - 0.1175, y * (HALF - 0.1175), z * (HALF - 0.1175)], ARMOUR, 0.05);
        const [middle, out] = [HALF - 0.1175, HALF + 0.002];
        a.quad(0.1, 0.1, [middle, y * out, z * middle], INLAY, { turn: [0, 0, y > 0 ? Math.PI : 0] });
        a.quad(0.1, 0.1, [out, y * middle, z * middle], INLAY, { turn: [0, 0, UP] });
        if (z > 0) a.quad(0.1, 0.1, [middle, y * middle, out], INLAY, { turn: [-UP, 0, 0] });
      }
    });
  });
  return a;
}
