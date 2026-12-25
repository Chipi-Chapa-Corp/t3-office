import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { along, bent, CHROME, circle, SIDES, type Spot, TAU, UP } from "./forms.ts";
import { TIMBER, TONE } from "./palette.ts";

const FACING = { turn: [UP, 0, 0] } as const;
const KRAFT = 0xb98d5e;
const NEON = { radius: 0.44, proud: 0.06 } as const;

type Tube = (path: readonly Spot[], color: number, isClosed?: boolean) => void;

function hangSign(a: Carver): void {
  a.ring(0.4, 0.012, [0, 0.012, 0], TONE.steel, 30, 5, [UP, 0, 0]);
  for (const side of SIDES) {
    a.box([0.045, 0.024, 0.9], [side * 0.21, 0.034, 0], TONE.steel, 0.004);
    a.box([0.62, 0.01, 0.045], [0, 0.05, side * 0.24], TONE.steel, 0.003);
    for (const up of SIDES) a.cylinder(0.013, 0.012, [side * 0.21, 0.065, up * 0.24], TONE.ink, 0.002, 6, FACING);
    a.cylinder(0.014, 0.03, [side * 0.075, 0.075, -0.105], TONE.ink, 0.003, 8, { turn: [Math.PI, 0, 0] });
    a.tube([[side * 0.075, 0.075, -0.13], [side * 0.085, 0.07, -0.24], [side * 0.05, 0.05, -0.36], [side * 0.03, 0.01, -0.43]], 0.006, 0x8f3b33, 6);
  }
  a.box([0.25, 0.055, 0.17], [0, 0.084, -0.02], 0x39414d, 0.01);
  for (let i = 0; i < 5; i += 1) a.box([0.008, 0.012, 0.12], [-0.1 + i * 0.016, 0.112, -0.02], TONE.ink, 0.002);
  a.box([0.13, 0.003, 0.09], [0.045, 0.112, -0.02], TONE.cream);
  a.at([0.045, 0.115, -0.02], [0, 0, Math.PI], () => {
    a.write("6 KV", 0.03, [0, 0, 0.018], TONE.coral, [0, 0, 0], 0.0022);
    for (const up of [-0.012, -0.026]) a.box([0.09, 0.001, 0.004], [0, 0, up], TONE.ink);
  });
  a.tube([[-0.1, 0.085, 0.06], [-0.1, 0.085, 0.2], [-0.03, 0.085, 0.34], [0, 0.09, 0.5], [0.01, 0.1, 0.72]], 0.008, TONE.ink, 6);
}

const lightUp = (a: Carver): Tube => (path, color, isClosed = false) => a.tube(path.map(([x, z]): Vec => [x, -NEON.proud, z]), 0.011, color, 7, { glow: true, isClosed });

function neonDisc(): Carver {
  const a = new Carver(1339, 0.1);
  a.cylinder(0.5, 0.034, [0, 0, 0], TONE.night, 0.008, 72, FACING);
  a.ring(0.494, 0.012, [0, -0.034, 0], TONE.brass, 72, 6, [UP, 0, 0]);
  lightUp(a)(circle(NEON.radius, 72), 0x58d0d8, true);
  for (const [x, z] of circle(NEON.radius, 7)) {
    a.trim.cylinder(0.005, NEON.proud - 0.036, [x, -0.034, z], TONE.cream, 0, 6, FACING);
    a.trim.ring(0.0135, 0.002, [x, -NEON.proud, z], TONE.steel, 8, 3, [UP, 0, Math.atan2(z, x)]);
  }
  for (const side of SIDES) a.cylinder(0.0145, 0.05, [side * 0.03, -NEON.proud, -NEON.radius], TONE.ink, 0.004, 9, { turn: [0, side * UP, 0] });
  hangSign(a);
  return a;
}

function neon(seed: number, draw: (tube: Tube) => void): () => Carver {
  return () => {
    const a = new Carver(seed, 0.1);
    draw(lightUp(a));
    return a;
  };
}

const neonPin = neon(1344, (tube) => {
  const side = [[0.05, -0.3], [0.1, -0.16], [0.11, -0.05], [0.07, 0.07], [0.042, 0.15], [0.055, 0.22], [0.045, 0.27], [0, 0.295]] as const;
  tube(bent([...side, ...side.slice(0, -1).toReversed().map(([x, z]) => [-x, z] as const)]), 0xffe9c8, true);
  for (const z of [0.12, 0.16]) tube([[-0.045, z], [0, z - 0.004], [0.045, z]], 0xff6a4d);
});

const neonStar = neon(1340, (tube) => {
  const star = Array.from({ length: 10 }, (_, i): Spot => {
    const [angle, radius] = [(i / 10) * TAU + UP, i % 2 ? 0.13 : 0.33];
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
  const corners = star.flatMap(([x, z], i): Spot[] => {
    const eased = [star[(i + 9) % 10]!, star[(i + 1) % 10]!].map(([nearX, nearZ]): Spot => [x + (nearX - x) * 0.14, z + (nearZ - z) * 0.14]);
    return [eased[0]!, [x, z], eased[1]!];
  });
  tube(bent(corners, 1), 0xffb83d, true);
  tube(circle(0.055, 28), 0xff6a4d, true);
});

function pennants(): Carver {
  const a = new Carver(1341, 0);
  const sag = (x: number) => 0.16 * (x / 0.9) ** 2 - 0.16;
  a.tube(Array.from({ length: 13 }, (_, i): Vec => [(i / 6 - 1) * 0.9, -0.012, sag((i / 6 - 1) * 0.9)]), 0.005, TONE.cream, 5);
  along(6, 1.74, (x, i) => {
    const color = [TONE.coral, TONE.mustard, TONE.cream, TONE.navy][i % 4]!;
    a.at([x, -0.008, sag(x)], [UP, 0, 0], () => a.plate([[-0.115, 0], [0, -0.32], [0.115, 0]], 0.006, [0, 0, 0], color));
    a.box([0.16, 0.004, 0.022], [x, -0.017, sag(x) - 0.05], i % 4 === 2 ? TONE.coral : TONE.cream);
  });
  return a;
}

function photo(seed: number, year: string, draw: (a: Carver) => void): () => Carver {
  return () => {
    const a = new Carver(seed, 0.1);
    a.box([0.5, 0.03, 0.4], [0, -0.015, 0], TIMBER.dark, 0.008);
    a.box([0.44, 0.006, 0.34], [0, -0.031, 0], TONE.cream);
    a.box([0.38, 0.006, 0.23], [0, -0.034, 0.03], 0xb99a70);
    a.box([0.38, 0.006, 0.06], [0, -0.0355, -0.055], 0x8b6d49);
    draw(a);
    a.write(year, 0.036, [0, -0.036, -0.122], TIMBER.dark, [0, 0, 0], 0.0028);
    a.box([0.45, 0.003, 0.35], [0, 0.001, 0], KRAFT);
    a.tube([[-0.2, 0.007, 0.09], [-0.02, 0.012, 0.15], [0.02, 0.012, 0.15], [0.2, 0.007, 0.09]], 0.0025, TONE.steel, 4);
    for (const side of SIDES) a.ring(0.01, 0.003, [side * 0.2, 0.006, 0.09], TONE.brass, 8, 4, [UP, 0, 0]);
    return a;
  };
}

function bowler(a: Carver, x: number, z: number, shirt: number, size = 1): void {
  a.box([0.05 * size, 0.006, 0.075 * size], [x, -0.039, z], shirt, 0.002);
  a.ball(0.019 * size, [x, -0.04, z + 0.057 * size], 0x4d3a28, 1, { stretch: [1, 0.3, 1] });
  a.ball(0.0165 * size, [x, -0.043, z + 0.053 * size], 0xe6c79c, 1, { stretch: [1, 0.3, 1] });
}

const leaguePhoto = photo(1342, "LEAGUE 1962", (a) => {
  along(5, 0.33, (x, i) => bowler(a, x, 0.03, i % 2 ? 0x6d5339 : 0xf0dfbd));
  along(4, 0.27, (x, i) => bowler(a, x, -0.035, i % 2 ? 0xf0dfbd : 0x6d5339));
});

const championPhoto = photo(1343, "300", (a) => {
  bowler(a, -0.06, 0, 0xf0dfbd, 1.7);
  a.lathe([[0.012, 0], [0.006, 0.02], [0.03, 0.05], [0.034, 0.085]], [0.07, -0.042, -0.03], TONE.brass, 10, { smooth: 60, stretch: [1, 0.3, 1] });
  for (const x of [0.13, 0.155]) a.lathe([[0.007, 0], [0.012, 0.018], [0.006, 0.05], [0.008, 0.066], [0.001, 0.075]], [x, -0.042, -0.03], TONE.pin, 8, { smooth: 60, stretch: [1, 0.3, 1] });
});

function clock(): Carver {
  const a = new Carver(1338, 0.1);
  a.cylinder(0.26, 0.05, [0, 0, 0], TIMBER.walnut, 0.012, 48, FACING);
  a.cylinder(0.225, 0.008, [0, -0.045, 0], TONE.cream, 0, 48, FACING);
  a.ring(0.229, 0.009, [0, -0.052, 0], TONE.brass, 48, 6, [UP, 0, 0]);
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * TAU;
    if (i % 5) a.trim.quad(0.003, 0.009, [Math.sin(angle) * 0.207, -0.0538, Math.cos(angle) * 0.207], TONE.ink, { turn: [0, angle, 0] });
    else if (i % 15) a.box([0.01, 0.004, 0.026], [Math.sin(angle) * 0.198, -0.055, Math.cos(angle) * 0.198], TONE.ink, 0, { turn: [0, angle, 0] });
  }
  for (const [hour, x, z] of [["12", 0, 0.168], ["3", 0.172, 0], ["6", 0, -0.168], ["9", -0.172, 0]] as const) a.write(hour, 0.05, [x, -0.055, z], TONE.ink, [0, 0, 0], 0.0042);
  a.box([0.012, 0.005, 0.13], [0.03, -0.06, 0.05], TONE.ink, 0.002, { turn: [0, 0.6, 0] });
  a.box([0.009, 0.005, 0.17], [-0.06, -0.066, 0.04], TONE.coral, 0.002, { turn: [0, -0.95, 0] });
  a.cylinder(0.012, 0.022, [0, -0.052, 0], TONE.brass, 0.003, 12, { ...FACING, ...CHROME });
  a.box([0.14, 0.03, 0.11], [0, 0.014, -0.02], TONE.ink, 0.008);
  return a;
}

export const SIGN_MODELS = { clock, pennants, league_photo: leaguePhoto, champion_photo: championPhoto, neon_disc: neonDisc, neon_pin: neonPin, neon_star: neonStar } as const;
