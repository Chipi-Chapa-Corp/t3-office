import type { Carver } from "./carver.ts";
import { blend, type Vec } from "./sculptor.ts";
import { BRASS, CREAM, SIDES, TAU, TOYS, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const [PINE, INK, RED, BLUE, YELLOW, GREEN] = [0xdcb27a, 0x33302e, 0xc8473c, 0x3f7fa8, 0xeebb4a, 0x5a9a62];

export function stackingRings(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => a.good("block", () => {
    a.lathe([[0.075, 0], [0.08, 0.006], [0.078, 0.016], [0.02, 0.022]], [0, 0, 0], PINE, 26, { smooth: 45 });
    a.cylinder(0.011, 0.2, [0, 0, 0.012], PINE, 0.003, 10);
    for (const [i, r] of [0.072, 0.064, 0.056, 0.048, 0.04].entries()) a.lathe([[r - 0.026, 0.002], [r - 0.01, 0], [r, 0.014], [r - 0.01, 0.029], [r - 0.026, 0.027]], [i === 3 ? 0.004 : 0, 0, 0.021 + i * 0.03], TOYS[i]!, 24, { smooth: 80 });
    a.ball(0.025, [0, 0, 0.196], RED, 3);
  }));
}

export function spinningTop(a: Carver, at: Vec, lean: number): void {
  a.at(at, [0, 0, 0], () => a.good("toy_ball", () => a.at([0, 0, 0], [0, lean, 0], () => {
    for (const [i, [low, high]] of ([[0, 0.028], [0.028, 0.052], [0.052, 0.074], [0.074, 0.098]] as const).entries()) {
      const out = (z: number) => 0.006 + 0.072 * Math.sin((z / 0.104) * Math.PI) ** 0.72;
      a.lathe([low, (low + high) / 2, high].map((z) => [out(z), z] as const), [0, 0, 0.012], [RED, CREAM, BLUE, YELLOW][i]!, 28, { smooth: 80, isOpen: true });
    }
    a.lathe([[0, 0], [0.004, 0.004], [0.008, 0.014]], [0, 0, 0], BRASS, 12, { isOpen: true });
    a.tube([[0, 0, 0.1], [0, 0, 0.15]], 0.004, BRASS, 8);
    a.lathe([[0.005, 0], [0.011, 0.006], [0.011, 0.018], [0.005, 0.024], [0, 0.025]], [0, 0, 0.148], WALNUT, 12, { smooth: 70 });
  })));
}

export function duckOnWheels(a: Carver, at: Vec, turn: number, string = true): void {
  const [body, wing] = [0xf2c648, 0xe0a63a];
  a.at(at, [0, 0, turn], () => a.good("plush", () => {
    a.box([0.15, 0.062, 0.014], [0, 0, 0.035], BLUE, 0.005);
    for (const x of SIDES) for (const y of SIDES) a.at([x * 0.05, y * 0.038, 0.022], [UP, 0, 0], () => {
      a.cylinder(0.022, 0.012, [0, 0, -0.006], RED, 0.003, 18);
      a.cylinder(0.007, 0.018, [0, 0, -0.009], CREAM, 0.002, 10);
    });
    a.ball(0.052, [-0.012, 0, 0.082], body, 3, { stretch: [1.3, 0.86, 0.86] });
    a.lathe([[0.026, 0], [0.02, 0.03], [0.022, 0.05]], [0.04, 0, 0.095], body, 16, { smooth: 80, turn: [0, 0.2, 0] });
    a.ball(0.034, [0.055, 0, 0.156], body, 3);
    a.lathe([[0.0145, 0], [0.013, 0.01], [0.006, 0.026], [0, 0.03]], [0.084, 0, 0.15], 0xe07a35, 12, { turn: [0, UP, 0], stretch: [0.55, 1.15, 1], smooth: 70 });
    a.lathe([[0.02, 0], [0.012, 0.02], [0, 0.036]], [-0.07, 0, 0.1], body, 12, { turn: [0, -0.9, 0], smooth: 80 });
    for (const side of SIDES) {
      a.ball(0.036, [-0.016, side * 0.042, 0.088], wing, 2, { stretch: [1.15, 0.24, 0.66], turn: [0, 0.18, 0] });
      a.ball(0.0055, [0.076, side * 0.021, 0.168], INK, 2);
      a.ball(0.0016, [0.0805, side * 0.0215, 0.1705], WHITE, 1);
    }
    if (string) {
      a.tube([[0.075, 0, 0.036], [0.1, -0.01, 0.012], [0.12, -0.05, 0.005], [0.09, -0.085, 0.005], [0.05, -0.08, 0.005]], 0.0022, CREAM, 5);
      a.ball(0.009, [0.046, -0.079, 0.009], RED, 2);
    }
  }));
}

export function jackInTheBox(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => a.good("robot", () => {
    a.box([0.13, 0.13, 0.12], [0, 0, 0.062], RED, 0.004);
    for (const x of SIDES) for (const y of SIDES) a.box([0.014, 0.014, 0.124], [x * 0.062, y * 0.062, 0.062], YELLOW, 0.002);
    a.at([0, -0.0665, 0.062], [UP, 0, 0], () => a.plate(Array.from({ length: 10 }, (_, i) => {
      const out = i % 2 ? 0.017 : 0.04;
      return [Math.sin((i / 10) * TAU) * out, Math.cos((i / 10) * TAU) * out] as const;
    }), 0.003, [0, 0, 0], YELLOW));
    a.box([0.132, 0.007, 0.132], [0, 0.082, 0.182], RED, 0.002, { turn: [0.25, 0, 0] });
    const spring = Array.from({ length: 45 }, (_, i): Vec => [Math.cos(i * 0.8) * 0.024, Math.sin(i * 0.8) * 0.024, 0.118 + i * 0.0019]);
    a.tube(spring, 0.0028, 0xb9c0c5, 5);
    a.lathe([[0.012, 0], [0.05, 0.004], [0.042, 0.016], [0.02, 0.024]], [0, 0, 0.2], GREEN, 9, { smooth: 25 });
    a.ball(0.036, [0, 0, 0.25], 0xf0d0b0, 3);
    a.ball(0.0095, [0, -0.036, 0.247], RED, 2);
    for (const side of SIDES) {
      a.ball(0.0045, [side * 0.013, -0.0325, 0.26], INK, 1);
      a.tube([[side * 0.012, 0, 0.275], [side * 0.04, 0, 0.318], [side * 0.062, -0.004, 0.29]], 0.0125, side < 0 ? BLUE : YELLOW, 9);
      a.ball(0.008, [side * 0.064, -0.004, 0.283], BRASS, 2);
    }
    a.tube([[-0.013, -0.034, 0.236], [0, -0.0365, 0.231], [0.013, -0.034, 0.236]], 0.0018, RED, 5);
    a.tube([[0.066, 0, 0.06], [0.082, 0, 0.06], [0.082, 0, 0.085]], 0.0035, BRASS, 6);
    a.ball(0.008, [0.082, 0, 0.09], WALNUT, 2);
  }));
}

export function drum(a: Carver, at: Vec, turn: number): void {
  const [radius, high] = [0.085, 0.11];
  a.at(at, [0, 0, turn], () => a.good("toy_ball", () => {
    a.cylinder(radius, high, [0, 0, 0], BLUE, 0.002, 30);
    for (const z of [0.004, high - 0.012]) a.lathe([[radius, 0], [radius + 0.005, 0.002], [radius + 0.005, 0.01], [radius, 0.012]], [0, 0, z], RED, 30, { isOpen: true, smooth: 40 });
    a.cylinder(radius - 0.003, 0.002, [0, 0, high], 0xf3ead6, 0, 30);
    for (let i = 0; i < 12; i += 1) {
      const [from, to] = [i, i + 1].map((k) => (k / 12) * TAU) as [number, number];
      const [low, up] = i % 2 ? [0.014, high - 0.012] : [high - 0.012, 0.014];
      a.tube([[Math.cos(from) * (radius + 0.002), Math.sin(from) * (radius + 0.002), low], [Math.cos(to) * (radius + 0.002), Math.sin(to) * (radius + 0.002), up]], 0.0024, CREAM, 5);
    }
    for (const side of SIDES) a.at([side * 0.02, -0.01, high + 0.008], [0, 0, 0.5 + side * 0.5], () => {
      a.tube([[-0.075, 0, 0], [0.06, 0, 0]], 0.0042, PINE, 7);
      a.ball(0.0085, [0.066, 0, 0], PINE, 2);
    });
  }));
}

export function dollHouse(a: Carver, at: Vec, turn: number): void {
  const [wide, deep, floor] = [0.2, 0.13, 0.095];
  a.at(at, [0, 0, turn], () => {
    a.box([wide + 0.03, deep + 0.05, 0.01], [0, -0.008, 0.005], GREEN, 0.003);
    a.box([wide, deep, floor * 2], [0, 0, 0.01 + floor], 0xf0c9bd, 0.002);
    a.box([wide + 0.006, deep + 0.006, 0.006], [0, 0, 0.01 + floor], WHITE, 0.001);
    for (const side of SIDES) {
      a.box([wide + 0.024, 0.098, 0.008], [0, side * 0.035, 0.231], 0x4f6f86, 0.002, { turn: [side * -0.72, 0, 0] });
      a.at([side * (wide / 2 - 0.002), 0, 0.2], [UP, 0, UP], () => a.plate([[-0.063, 0], [0.063, 0], [0, 0.056]], 0.004, [0, 0, 0], 0xf0c9bd));
    }
    a.box([0.024, 0.024, 0.05], [0.055, 0.02, 0.268], 0xa9563f, 0.002);
    for (const [x, z] of [[-0.062, 0.062], [0.062, 0.062], [-0.062, 0.155], [0, 0.155], [0.062, 0.155]] as const) {
      a.box([0.036, 0.004, 0.044], [x, -deep / 2 - 0.001, z], 0x9fc9d6);
      for (const side of SIDES) a.box([0.01, 0.005, 0.048], [x + side * 0.0235, -deep / 2 - 0.002, z], 0x4f8a86, 0.001);
      a.box([0.003, 0.004, 0.044], [x, -deep / 2 - 0.003, z], WHITE);
      a.box([0.036, 0.004, 0.003], [x, -deep / 2 - 0.003, z], WHITE);
      a.box([0.046, 0.012, 0.005], [x, -deep / 2 - 0.006, z - 0.025], WHITE, 0.001);
    }
    a.box([0.034, 0.005, 0.066], [0, -deep / 2 - 0.0015, 0.045], RED, 0.001);
    a.ball(0.0028, [0.011, -deep / 2 - 0.006, 0.043], BRASS, 1);
    a.box([0.05, 0.03, 0.006], [0, -deep / 2 - 0.014, 0.013], CREAM, 0.001);
    a.box([0.056, 0.03, 0.005], [0, -deep / 2 - 0.014, 0.085], 0x4f6f86, 0.001, { turn: [0.3, 0, 0] });
  });
}

const GAMES = [["CATS", 0xb8473c, 0.25], ["SNAKES", 0x3f7f77, 0.27], ["TRAINS", 0x3d5a86, 0.24], ["MOLE", 0xd9973a, 0.22], ["MOON", 0x5a4a80, 0.26]] as const;

export function gameBoxes(a: Carver, at: Vec, count: number): void {
  a.at(at, [0, 0, 0], () => {
    let z = 0;
    for (const [i, [title, color, wide]] of GAMES.slice(0, count).entries()) {
      const [high, turn, out] = [0.042 + (i % 2) * 0.012, ((i * 5) % 3 - 1) * 0.05, wide * 0.36];
      a.at([(i % 2) * 0.008, 0, z], [0, 0, turn], () => a.good("box", () => {
        a.box([wide - 0.004, out * 2 - 0.004, high * 0.5], [0, 0, high * 0.25], blend(color, WHITE, 0.55), 0.001);
        a.box([wide, out * 2, high * 0.7], [0, 0, high * 0.65], color, 0.003);
        a.write(title, high * 0.38, [-wide * 0.12, -out - 0.0012, high * 0.64], CREAM, [0, 0, 0], 0.0016);
        a.box([high * 0.42, 0.003, high * 0.42], [wide * 0.36, -out - 0.0008, high * 0.64], YELLOW, 0.001);
        if (i === count - 1) {
          a.box([wide * 0.86, out * 1.66, 0.002], [0, 0, high + 0.0006], blend(color, WHITE, 0.22));
          a.cylinder(0.04, 0.003, [-0.03, 0.012, high + 0.0008], YELLOW, 0.001, 22);
          for (const [x, y] of [[0.05, 0.03], [0.07, -0.01], [0.03, -0.035]] as const) a.lathe([[0.008, 0], [0.004, 0.0028], [0, 0.003]], [x, y, high + 0.0012], CREAM, 5);
        }
      }));
      z += high;
    }
  });
}

export function marbleJar(a: Carver, at: Vec): void {
  const [radius, high] = [0.056, 0.13];
  a.at(at, [0, 0, 0], () => a.good("jar", () => {
    for (let i = 0; i < 46; i += 1) {
      const [layer, turn] = [Math.floor(i / 9), i * 2.39996];
      const out = i % 9 < 7 ? radius - 0.0095 : 0.018;
      a.ball(0.0118, [Math.cos(turn) * out, Math.sin(turn) * out, 0.014 + layer * 0.0185], TOYS[(i * 7) % 6]!, 1);
    }
    a.cylinder(radius, 0.006, [0, 0, 0], 0xc4dcda, 0.002, 24);
    for (const z of [0.034, 0.078, high - 0.012]) a.ring(radius, 0.0022, [0, 0, z], 0xd7e9e6, 24, 5);
    for (let i = 0; i < 8; i += 1) a.tube([[Math.cos((i / 8) * TAU) * radius, Math.sin((i / 8) * TAU) * radius, 0.004], [Math.cos((i / 8) * TAU) * radius, Math.sin((i / 8) * TAU) * radius, high]], 0.0016, 0xd7e9e6, 4);
    a.lathe([[radius + 0.003, 0], [radius + 0.004, 0.004], [radius + 0.003, 0.02], [radius - 0.004, 0.024], [0, 0.025]], [0, 0, high], RED, 24, { smooth: 40 });
  }));
}
