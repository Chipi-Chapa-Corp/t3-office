import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { farCarver, moon, onDome, scatterStars, star, vault } from "../night.ts";
import { SEA } from "./ship.ts";

const TAU = Math.PI * 2;
const HOLE = { x: 2.4, y: 11.5 } as const;
const EDGE = 150;
const MOON: Vec = [-74, 14, 34];
const HORIZON = 0x2c4a6a;
const ZENITH = 0x050b1c;
const FLAT = { turn: [-Math.PI / 2, 0, 0] } as const;
const THE_WHALE = [[0, 0.3], [0.07, 0.36], [0.2, 0.4], [0.36, 0.38], [0.5, 0.3], [0.62, 0.24], [0.7, 0.33], [0.78, 0.36], [0.7, 0.33], [0.76, 0.24], [0.62, 0.24], [0.44, 0.2], [0.2, 0.2], [0.05, 0.22], [0, 0.3]] as const;

function sea(): Carver {
  const a = farCarver(1531, 0);
  const [rings, spokes] = [15, 48];
  const rows = Array.from({ length: rings }, (_, ring) => {
    const share = (ring / (rings - 1)) ** 2.1;
    return Array.from({ length: spokes + 1 }, (__, i): Vec => {
      const angle = (i / spokes) * TAU;
      const [x, y] = [Math.cos(angle) * (HOLE.x + (EDGE - HOLE.x) * share), 0.5 + Math.sin(angle) * (HOLE.y + (EDGE - HOLE.y) * share)];
      const swell = ring === 0 ? 0 : 0.22 * Math.sin(x * 0.31 + y * 0.17) + 0.14 * Math.sin(y * 0.43 - x * 0.2);
      return [x, y, SEA + swell];
    });
  });
  a.sheet(rows, [0, 0, -400], (row) => ({ color: blend(0x17384e, 0x2b5670, row / rings) }), 80);
  for (let i = 0; i < 110; i += 1) {
    const far = 12 + a.random() ** 1.4 * 90;
    const angle = Math.atan2(MOON[1], MOON[0]) + (a.random() - 0.5) * 0.42;
    a.quad(0.3 + far * 0.02 * a.random(), 0.06 + far * 0.004, [Math.cos(angle) * far, Math.sin(angle) * far, SEA + 0.42], blend(0x6f93a8, 0xe9f2ea, a.random()), { ...FLAT, glow: true });
  }
  return a;
}

function sky(): Carver {
  const a = farCarver(1532, 0);
  vault(a, HORIZON, ZENITH);
  scatterStars(a, 230);
  const whale = THE_WHALE.map(([along, up]) => onDome(2.4 - along * 1.1, 0.25 + up));
  for (const at of whale) star(a, at, 0.95, 0xf6fbff);
  a.tube(whale, 0.045, 0x5f7f9c, 4, { glow: true });
  moon(a, MOON, 5.2, 0xfff3d2, HORIZON);
  return a;
}

function deep(): Carver {
  const a = new Carver(1533, 0);
  const rows = Array.from({ length: 8 }, (_, ring) => {
    const share = ring / 7;
    return Array.from({ length: 25 }, (__, i): Vec => {
      const angle = (i / 24) * TAU;
      return [Math.cos(angle) * (0.5 + share * 25), Math.sin(angle) * (0.5 + share * 30), -19 + share ** 3 * 13];
    });
  });
  a.sheet(rows, [0, 0, -300], (row, column) => ({ color: blend(0x0f4a5c, 0x061a28, row / 7 + ((column * 5) % 7) / 40) }), 80);
  for (let i = 0; i < 90; i += 1) {
    const at: Vec = [(a.random() - 0.5) * 18, (a.random() - 0.5) * 26, -4.5 - a.random() * 12];
    a.quad(0.05, 0.05, at, blend(0x66e0d0, 0xd8fff0, a.random()), { ...FLAT, glow: true });
  }
  return a;
}

export const NIGHT_MODELS = { ish_sea: sea, ish_sky: sky, ish_deep: deep };
