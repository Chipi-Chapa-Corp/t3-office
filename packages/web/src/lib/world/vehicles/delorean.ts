import { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { CHROME_CODE, LACQUER_CODE, mix, type Vec } from "../sculptor.ts";
import { type BodyPlan, CHROME, DARK, follow, lacquer, type Rail, RUBBER, spot } from "./bodyPlan.ts";
import { WINDOW_TINT } from "./cabin.ts";
import { between, Coachwork } from "./coachwork.ts";
import { dashboard, handles, seats, SIDES, slats, steeringWheel, wipers } from "./trim.ts";
import { carveFluxBand, fitTimeMachine } from "./timeMachine.ts";

const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const STEEL: Skin = { color: 0xb4bcc4, code: CHROME_CODE };
const FASCIA: Skin = { color: 0x59616c };
const ALLOY = 0xb9c1ca;
const TRIM = 0x2b313d;
const LEATHER = 0x3c4454;
const AMBER = lacquer(0xf09a2c);
const RED = lacquer(0xd8261c);
const CLEAR = lacquer(0xf4f1e4);
const LIT = { glow: true } as const;

const WHEEL = { radius: 0.325, width: 0.2, front: 1.24, rear: -1.17, track: 0.81 } as const;
const DOOR = { front: 0.7, rear: -0.42, low: 0.36, ajar: 1.36, thick: 0.06 } as const;
const HINGE = { side: 0.17, up: 1.125 } as const;
const BULKHEAD = -0.46;
const TAIL_LAMP = { from: 0.44, columns: 4, rows: 3, pitch: 0.105, low: 0.515, rise: 0.082 } as const;

const WEDGE: readonly Rail[] = [
  { at: 0, side: 0.075, front: 0.09, rear: 0.09 },
  { at: 0.1, side: 0.02, front: 0.03, rear: 0.03 },
  { at: 0.46, side: 0, front: 0, rear: 0 },
  { at: 0.5, side: 0.004, front: 0.004, rear: 0 },
  { at: 0.92, side: 0.052, front: 0.05, rear: 0.012 },
  { at: 1, side: 0.078, front: 0.085, rear: 0.03 },
];

const PLAN: BodyPlan = {
  length: 4.22,
  half: 0.94,
  nose: { depth: 0.2, square: 4.4 },
  tail: { depth: 0.13, square: 5 },
  waist: [[-2.1, 0.965], [-1, 1], [0.8, 1], [2.1, 0.95]],
  deck: [[-2.1, 0.83], [-1.7, 0.86], [-0.5, 0.835], [0.7, 0.8], [1.4, 0.7], [2.1, 0.57]],
  sill: [[-2.1, 0.3], [-1.6, 0.2], [1.6, 0.18], [2.1, 0.25]],
  rails: WEDGE,
  crown: 0.022,
  skinAt: (_, ahead) => (ahead > 1.93 || ahead < -1.99 ? FASCIA : STEEL),
  arches: [WHEEL.front, WHEEL.rear].map((at) => ({ at, radius: WHEEL.radius + 0.05, up: WHEEL.radius, skirt: Infinity })),
  doorways: { at: [(DOOR.front + DOOR.rear) / 2], half: (DOOR.front - DOOR.rear) / 2 },
  cabin: {
    foot: { front: 0.86, rear: -1.84, half: 0.8, halfRear: 0.78, bow: { depth: 0.16, square: 4 }, stern: { depth: 0.1, square: 4 } },
    top: { front: 0.09, rear: BULKHEAD - 0.04, half: 0.56, halfRear: 0.56, bow: { depth: 0.05, square: 4 }, stern: { depth: 0.04, square: 4 } },
    cant: [[BULKHEAD, 1.105], [0.09, 1.085]],
    windscreen: 0.8,
  },
};

type Outline = readonly [ahead: number, side: number, up: number][];

function doorProfile(shell: Coachwork, share: number): Outline {
  const { foot, top, cant } = PLAN.cabin;
  const panel = mix(DOOR.front, DOOR.rear, share);
  const roof = mix(top.front - 0.05, DOOR.rear, share);
  const flank = [DOOR.low, 0.48, 0.52, 0.68, follow(PLAN.deck, panel) - 0.004].map((up): Outline[number] => [panel, shell.flank(panel, up)[0], up]);
  const belt: Outline[number] = [panel, foot.half, follow(PLAN.deck, panel) + 0.01];
  const cantrail: Outline[number] = [roof, top.half, follow(cant, roof)];
  const pillar = [0.08, 0.9].map((v): Outline[number] => [mix(belt[0], cantrail[0], v), mix(belt[1], cantrail[1], v), mix(belt[2], cantrail[2], v)]);
  return [...flank, belt, ...pillar, cantrail, [roof, HINGE.side, HINGE.up]];
}

const PANE = 6;

function carveDoor(a: Carver, shell: Coachwork): void {
  const shares = [0, 0.07, 0.36, 0.64, 0.93, 1];
  const profiles = shares.map((share) => doorProfile(shell, share));
  const across = profiles[0]!.map((_, row) => row);
  const outer = across.map((row) => profiles.map((profile): Vec => spot(...inOrder(profile[row]!))));
  const depth = (row: number) => (row < PANE - 1 ? DOOR.thick : 0.028);
  const inner = across.map((row) =>
    profiles.map((profile): Vec => {
      const [ahead, side, up] = profile[row]!;
      return row > PANE + 1 ? spot(ahead, side, up - depth(row)) : spot(ahead, side - depth(row), up);
    }),
  );
  const isPane = (row: number, column: number) => row === PANE && column > 0 && column < shares.length - 2;
  a.sheet(outer, shell.inside, (row, column) => (isPane(row, column) ? WINDOW_TINT : row === PANE ? DARK : row === 1 ? DARK : STEEL), 38);
  a.sheet(inner.toReversed(), [4, 0, 0.6], (row, column) => (isPane(across.length - 2 - row, column) ? WINDOW_TINT : { color: across.length - 2 - row > PANE ? LEATHER : TRIM }), 38);
  const rim = (rows: readonly (readonly Vec[])[]): Vec[] => [...rows[0]!, ...rows.slice(1, -1).map((row) => row.at(-1)!), ...rows.at(-1)!.toReversed(), ...rows.slice(1, -1).toReversed().map((row) => row[0]!)];
  const [near, far] = [rim(outer), rim(inner)];
  a.sheet([[...near, near[0]!], [...far, far[0]!]], null, () => STEEL);
  a.sheet([[...far, far[0]!], [...near, near[0]!]], null, () => STEEL);
  carveFluxBand(a, shell, DOOR.front - 0.05, DOOR.rear + 0.05);
  a.closeUp(() => {
    a.tube(far, 0.013, RUBBER.color, 5, { isClosed: true });
    dressDoor(a, shell);
  });
}

const inOrder = ([ahead, side, up]: Outline[number]) => [ahead, side, up] as const;

function dressDoor(a: Carver, shell: Coachwork): void {
  const lining = (ahead: number, up: number, out = 0): Vec => {
    const [side, y, z] = shell.flank(ahead, up);
    return [side - DOOR.thick - out, y, z];
  };
  a.box([0.1, 0.62, 0.05], lining(0.12, 0.62, 0.04), LEATHER, 0.02);
  a.box([0.02, 0.5, 0.16], lining(0.1, 0.5, 0.006), 0x4a5366, 0.008);
  a.tube([lining(-0.05, 0.665, 0.03), lining(-0.02, 0.7, 0.08), lining(0.2, 0.7, 0.08), lining(0.23, 0.665, 0.03)], 0.014, CHROME.color, 6, { code: CHROME.code });
  a.cylinder(0.075, 0.016, lining(0.5, 0.52, 0.006), 0x161b26, 0.004, 16, { turn: [0, UP, 0] });
  for (const radius of [0.03, 0.055]) a.ring(radius, 0.004, lining(0.5, 0.52, 0.016), 0x7d8694, 14, 4, [0, UP, 0]);
  a.box([0.012, 0.1, 0.03], lining(-0.32, 0.42, 0.004), 0xff4a36, 0.004, LIT);
  for (const ahead of [-0.36, 0.64]) a.box([0.02, 0.035, 0.05], lining(ahead, 0.72, 0.002), CHROME.color, 0.004, { code: CHROME.code });
  const frame = ([[-0.24, 0.3], [0.2, 0.3], [0.2, 0.72], [-0.24, 0.72]] as const).map(([ahead, v]): Vec => {
    const { foot, top, cant } = PLAN.cabin;
    return spot(ahead, mix(foot.half, top.half, v) + 0.004, mix(follow(PLAN.deck, ahead), follow(cant, ahead), v));
  });
  a.tube(frame, 0.007, 0x11151e, 4, { isClosed: true });
  handles(shell, a, -0.3, 0.6, DARK);
}

const swung = (side: number, up: number): readonly [side: number, up: number] => {
  const [x, z] = [side - HINGE.side, up - HINGE.up];
  return [HINGE.side + x * Math.cos(DOOR.ajar) - z * Math.sin(DOOR.ajar), HINGE.up + x * Math.sin(DOOR.ajar) + z * Math.cos(DOOR.ajar)];
};

function hangDoor(a: Carver, shell: Coachwork): void {
  a.at([HINGE.side, 0, HINGE.up], [0, -DOOR.ajar, 0], () => a.at([-HINGE.side, 0, -HINGE.up], [0, 0, 0], () => carveDoor(a, shell)));
  a.closeUp(() => {
    const [side, up] = swung(0.6, 0.98);
    a.tube([spot(-0.37, 0.3, 1.07), spot(-0.37, mix(0.3, side, 0.55), mix(1.07, up, 0.55))], 0.013, DARK.color, 6);
    a.tube([spot(-0.37, mix(0.3, side, 0.5), mix(1.07, up, 0.5)), spot(-0.37, side, up)], 0.007, CHROME.color, 5, { code: CHROME.code });
    for (const ahead of [-0.3, -0.05]) a.cylinder(0.018, 0.09, spot(ahead, HINGE.side, HINGE.up), DARK.color, 0.004, 8, { turn: [UP, 0, 0] });
  });
}

function carveCabin(a: Carver, shell: Coachwork): void {
  const { top, cant, windscreen, foot } = PLAN.cabin;
  const screen = [0, 0.5, 1].map((v) => Array.from({ length: 9 }, (_, i) => shell.screenPoint(mix(-windscreen, windscreen, i / 8), v)));
  a.sheet(screen, shell.inside, () => WINDOW_TINT, 60);
  a.sheet(screen.map((row) => row.map(([x, y, z]): Vec => [x, y + 0.012, z - 0.012])).toReversed(), [0, -4, 3], () => WINDOW_TINT, 60);
  a.closeUp(() => a.tube([...screen[0]!, screen[1]!.at(-1)!, ...screen[2]!.toReversed(), screen[1]![0]!], 0.013, RUBBER.color, 5, { isClosed: true }));
  a.tube([spot(DOOR.front + 0.005, foot.half + 0.01, follow(PLAN.deck, DOOR.front)), spot(top.front - 0.03, top.half, follow(cant, 0))], 0.03, STEEL.color, 7, { code: STEEL.code });
  a.box([top.half * 2 + 0.03, 0.1, 0.045], spot(top.front - 0.03, 0, 1.092), STEEL.color, 0.018, { code: STEEL.code });
  a.box([HINGE.side * 2, top.front - BULKHEAD, 0.045], spot((top.front + BULKHEAD) / 2, 0, HINGE.up - 0.014), STEEL.color, 0.016, { code: STEEL.code });
  a.box([top.half * 2 + 0.05, 0.09, 0.05], spot(BULKHEAD, 0, 1.097), STEEL.color, 0.018, { code: STEEL.code });
  const ribs = [BULKHEAD - 0.03, -0.8, -1.2, -1.62, -1.84];
  const sail = ribs.map((ahead): readonly [Vec, Vec] => {
    const share = (BULKHEAD - 0.03 - ahead) / (BULKHEAD - 0.03 + 1.84);
    return [spot(ahead, mix(0.82, 0.78, share), follow(PLAN.deck, ahead)), spot(ahead, mix(0.56, 0.66, share), mix(1.1, follow(PLAN.deck, -1.84) + 0.02, share ** 1.25))];
  });
  a.sheet([sail.map(([low]) => low), sail.map(([, high]) => high)], shell.inside, () => STEEL, 40);
  a.sheet([sail.map(([, high]) => high), sail.map(([, [x, y, z]]): Vec => [-x, y, z])], shell.inside, () => DARK, 40);
  a.sheet([[sail[0]![0], sail[0]![1]], [[-sail[0]![0][0], sail[0]![0][1], sail[0]![0][2]], [-sail[0]![1][0], sail[0]![1][1], sail[0]![1][2]]]], [0, 4, 1], () => ({ color: TRIM }));
  const pane = ([[0.05, 0.2], [0.4, 0.2], [0.34, 0.62], [0.05, 0.84]] as const).map(([along, v]): Vec => {
    const at = along * 3;
    const i = Math.floor(at);
    const [x, y, z] = between(between(sail[i]![0], sail[i + 1]![0], at - i), between(sail[i]![1], sail[i + 1]![1], at - i), v);
    return [x + 0.006, y, z + 0.003];
  });
  a.sheet([[pane[0]!, pane[1]!], [pane[3]!, pane[2]!]], shell.inside, () => WINDOW_TINT);
  a.closeUp(() => a.tube(pane, 0.01, RUBBER.color, 4, { isClosed: true }));
  for (let i = 0; i < 6; i += 1) {
    const share = (i + 0.6) / 9;
    const ahead = mix(BULKHEAD - 0.03, -1.84, share);
    a.box([mix(0.54, 0.62, share) * 2, 0.13, 0.022], spot(ahead, 0, mix(1.1, follow(PLAN.deck, -1.84) + 0.02, share ** 1.25) + 0.045), DARK.color, 0.008, { turn: [-0.16, 0, 0] });
  }
}

function carveInside(a: Carver, shell: Coachwork): void {
  const half = PLAN.half - 0.05;
  const wall = (ahead: number, thick: number) => {
    const deck = follow(PLAN.deck, ahead);
    a.box([half * 2 - 0.06, thick, deck - 0.2], spot(ahead, 0, (deck + 0.2) / 2 - 0.006), TRIM, 0.01);
  };
  wall(DOOR.front + 0.03, 0.05);
  wall(DOOR.rear - 0.03, 0.05);
  a.box([half * 2 - 0.1, DOOR.front - DOOR.rear, 0.04], spot(0.14, 0, 0.23), 0x363d4b);
  a.box([0.17, DOOR.front - DOOR.rear + 0.02, 0.2], spot(0.14, half - 0.07, 0.27), STEEL.color, 0.03, { code: STEEL.code });
  a.box([0.12, DOOR.front - DOOR.rear - 0.06, 0.012], spot(0.14, half - 0.07, 0.374), DARK.color, 0.004);
  a.box([0.24, 0.86, 0.22], spot(0.14, 0, 0.36), TRIM, 0.04);
  seats(a, { rows: [0.02], hip: 0.45, side: 0.4, width: 0.46, back: 0.46, color: LEATHER });
  dashboard(a, 0.55, 0.86, 0.72, TRIM);
  a.closeUp(() => {
    steeringWheel(a, 0.33, 0.4, 0.78, -1.05, 0.17);
    a.mirrored(() => {
      a.box([0.3, 0.1, 0.13], spot(-0.27, 0.4, 0.93), LEATHER, 0.04, { turn: [-0.2, 0, 0] });
      for (const lean of [-0.1, 0, 0.1]) a.box([0.012, 0.4, 0.012], spot(0.08, 0.4 + lean, 0.445), 0x5d6880, 0.004);
    });
    a.tube([spot(0.24, 0, 0.47), spot(0.22, 0, 0.6)], 0.01, CHROME.color, 6, { code: CHROME.code });
    a.ball(0.026, spot(0.22, 0, 0.615), 0x141821, 1);
    a.at(spot(0.42, 0, 0.74), [0.5, 0, Math.PI], () => {
      a.box([0.34, 0.05, 0.21], [0, 0, 0], 0x9aa3ae, 0.008, { code: LACQUER_CODE });
      for (const [i, [text, color]] of ([["OCT 26 1985", 0xff4632], ["NOV 05 1955", 0x5dff8a], ["88 MPH", 0xffb43a]] as const).entries()) {
        const up = 0.06 - i * 0.06;
        a.box([0.31, 0.012, 0.045], [0, -0.028, up], 0x0d1018, 0.003);
        a.write(text, 0.026, [0, -0.036, up], color, [0, 0, 0], 0.003, LIT);
      }
    });
  });
  a.at(spot(BULKHEAD + 0.085, 0, 0.72), [0, 0, Math.PI], () => {
    a.box([0.23, 0.05, 0.3], [0, 0, 0], 0x8d96a2, 0.012, { code: LACQUER_CODE });
    a.box([0.17, 0.02, 0.24], [0, -0.022, 0], 0x0d1018, 0.006);
    a.closeUp(() => dressCapacitor(a));
  });
}

function dressCapacitor(a: Carver): void {
  for (const turn of [0, 1, 2]) {
    const [x, z] = [Math.sin((turn * TAU) / 3 + Math.PI) * 0.075, Math.cos((turn * TAU) / 3 + Math.PI) * 0.095];
    a.tube([[0, -0.036, 0], [x, -0.036, z]], 0.007, 0xffe08a, 5, LIT);
    a.ball(0.014, [x, -0.036, z], 0xfff3c4, 1, LIT);
  }
}

function carveFace(a: Carver, shell: Coachwork): void {
  slats(shell, "nose", 0.86, 0.4, 0.53, 4, FASCIA);
  shell.band("nose", 0.27, 0.345, 0.045, 0.1, FASCIA, 0.94);
  a.mirrored(() => {
    for (const side of [0.47, 0.67]) {
      a.at(shell.face("nose", side, 0.465, -0.002), [0, 0, side * 0.1], () => {
        a.closeUp(() => {
          a.box([0.185, 0.05, 0.125], [0, 0, 0], CHROME.color, 0.012, { code: CHROME.code });
          for (const x of [-0.04, 0, 0.04]) a.box([0.004, 0.006, 0.092], [x, -0.032, 0], 0xd8cfa8);
        });
        a.box([0.155, 0.03, 0.096], [0, -0.016, 0], 0xfff3c4, 0.012, LIT);
      });
    }
    const [x, y, z] = shell.face("nose", 0.8, 0.465, 0.02);
    a.box([0.05, 0.05, 0.12], [x, y, z], AMBER.color, 0.012, { code: AMBER.code, turn: [0, 0, 0.6] });
    a.box([0.014, 0.12, 0.05], shell.flank(1.72, 0.47, 0.004), AMBER.color, 0.004, { code: AMBER.code });
  });
  a.closeUp(() => {
    shell.bonnetSeam([[0.86, 0.86], [1.4, 0.84], [1.84, 0.8], [1.88, 0.4], [1.885, 0]]);
    shell.bonnetSeam([[0.95, 0.42], [1.4, 0.4], [1.84, 0.37]]);
    wipers(shell, a);
  });
}

function carveSegment(a: Carver, at: Vec, row: number, column: number): void {
  const { rows, pitch, rise } = TAIL_LAMP;
  const skin = row === rows - 1 ? AMBER : column === 0 ? CLEAR : RED;
  a.box([pitch - 0.016, 0.04, rise - 0.016], at, skin.color, 0.012, skin === RED && row === 1 ? LIT : { code: skin.code });
  a.box([pitch - 0.024, 0.006, 0.004], [at[0], at[1] + 0.021, at[2]], skin === CLEAR ? 0xcfcabb : 0x8c1a14);
}

function carveTail(a: Carver, shell: Coachwork): void {
  shell.patch("tail", [-0.78, 0.78], [0.47, 0.79], 0.006, DARK, 8);
  shell.band("tail", 0.33, 0.41, 0.05, 0.1, FASCIA, 0.94);
  const { from, columns, rows, pitch, low, rise } = TAIL_LAMP;
  const [width, height] = [columns * pitch, rows * rise];
  for (let i = 0; i < 6; i += 1) {
    const [, y, z] = shell.face("tail", 0, 0.52 + i * 0.045, 0.03);
    a.box([0.8, 0.05, 0.016], [0, y, z], i % 5 === 0 ? CHROME.color : 0x3b4352, 0.005, { turn: [0.5, 0, 0], code: i % 5 === 0 ? CHROME.code : LACQUER_CODE });
  }
  a.mirrored(() => {
    const [, y] = shell.face("tail", from + width / 2, low + height / 2, 0.012);
    const [x, z] = [from + width / 2 - 0.01, low + height / 2];
    a.box([width + 0.02, 0.12, height + 0.02], [x, y - 0.045, z], DARK.color, 0.01);
    a.closeUp(
      () => {
        for (const s of SIDES) {
          a.box([width + 0.03, 0.07, 0.016], [x, y, z + s * (height / 2 + 0.006)], CHROME.color, 0.005, { code: CHROME.code });
          a.box([0.016, 0.07, height + 0.02], [x + s * (width / 2 + 0.006), y, z], CHROME.color, 0.005, { code: CHROME.code });
        }
        for (let column = 0; column < columns; column += 1) for (let row = 0; row < rows; row += 1) carveSegment(a, [from + (column + 0.5) * pitch - 0.01, y + 0.008, low + (row + 0.5) * rise], row, column);
      },
      () => {
        for (const [row, { color }] of [RED, RED, AMBER].entries()) a.box([width - 0.02, 0.04, rise - 0.016], [x, y + 0.008, low + (row + 0.5) * rise], color, 0, row === 1 ? LIT : { code: LACQUER_CODE });
      },
    );
    a.tube([spot(-1.9, 0.52, 0.27), spot(-2.16, 0.52, 0.27)], 0.034, 0x6d7480, 8);
  });
  a.at(shell.face("tail", 0, 0.445, 0.075), [0, 0, Math.PI], () => {
    a.box([0.48, 0.018, 0.15], [0, 0, 0], CHROME.color, 0.006, { code: CHROME.code });
    a.box([0.45, 0.014, 0.126], [0, -0.006, 0], 0xf6f3ea, 0.004);
    a.closeUp(() => {
      a.write("OUTATIME", 0.066, [0, -0.015, -0.008], 0xd9581e, [0, 0, 0], 0.006);
      for (const s of SIDES) a.cylinder(0.007, 0.008, [s * 0.2, -0.015, 0.048], CHROME.color, 0.002, 8, { turn: [UP, 0, 0], code: CHROME.code });
      a.write("STATE OF MOTION", 0.014, [0, -0.0145, 0.049], 0x2b4a86, [0, 0, 0], 0.0014);
    });
  });
}

function turbineWheel(a: Carver): void {
  const { radius, width } = WHEEL;
  const half = width / 2;
  const sideways = [0, UP, 0] as const;
  a.closeUp(
    () => {
      a.lathe([[radius * 0.7, -half], [radius * 0.93, -half], [radius, -half * 0.55], [radius, half * 0.55], [radius * 0.93, half], [radius * 0.74, half * 0.96]], [0, 0, 0], RUBBER.color, 22, { turn: sideways, smooth: 40, isOpen: true });
      a.lathe([[radius * 0.76, half * 0.9], [radius * 0.74, half * 1.04], [radius * 0.68, half * 0.98], [radius * 0.66, half * 0.5]], [0, 0, 0], ALLOY, 22, { turn: sideways, code: LACQUER_CODE, smooth: 34, isOpen: true });
      a.lathe([[radius * 0.67, half * 0.45], [0, half * 0.5]], [0, 0, 0], TRIM, 22, { turn: sideways, isOpen: true });
      a.lathe([[radius * 0.22, half * 0.5], [radius * 0.2, half * 1.02], [0, half * 1.08]], [0, 0, 0], ALLOY, 16, { turn: sideways, code: LACQUER_CODE, smooth: 34, isOpen: true });
      for (let i = 0; i < 16; i += 1) a.at([half * 0.72, 0, 0], [(i / 16) * TAU, 0, 0], () => a.box([0.045, 0.014, radius * 0.42], [0, 0, radius * 0.45], ALLOY, 0.004, { code: LACQUER_CODE, turn: [0, 0, 0.5] }));
    },
    () => {
      a.lathe([[radius, -half], [radius, half], [radius * 0.76, half]], [0, 0, 0], RUBBER.color, 14, { turn: sideways, isOpen: true });
      a.lathe([[radius * 0.76, half], [radius * 0.6, half * 0.6], [0, half * 0.8]], [0, 0, 0], ALLOY, 14, { turn: sideways, code: LACQUER_CODE });
    },
  );
}

export function carveDelorean(): Carver {
  const a = new Carver(881, 0.5);
  const shell = new Coachwork(a, PLAN, false);
  shell.build();
  carveFace(a, shell);
  carveTail(a, shell);
  a.mirrored(() => {
    for (const ahead of [WHEEL.front, WHEEL.rear]) a.at(spot(ahead, WHEEL.track, WHEEL.radius), [0, 0, 0], () => turbineWheel(a));
    hangDoor(a, shell);
    carveCabin(a, shell);
  });
  carveInside(a, shell);
  fitTimeMachine(a, shell);
  return a;
}
