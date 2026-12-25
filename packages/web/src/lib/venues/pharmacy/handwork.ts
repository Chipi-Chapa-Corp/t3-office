import type { Carver, Finish } from "../../world/carver.ts";
import { advanceOf, STROKES } from "../../world/lettering.ts";
import { blend, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { along, BRASS, PAINTED, TAU, turned, UP, WHITE } from "../../world/shopJoinery.ts";
import { GILT, INK, LABEL, POLISHED } from "./palette.ts";

type Spot = readonly [across: number, up: number];
type Surface = (across: number, up: number) => Vec;

export interface Sheet {
  readonly spotOf: Surface;
  readonly behind: Vec;
  readonly isRound: boolean;
}

export const LIFT = 0.002;
const LETTER_GAP = 0.22;
const BEND = 0.016;
const HERBS = ["SAGE", "RUE", "DILL", "ANISE", "CLOVE", "MYRRH", "SENNA", "THYME", "FENNEL", "ORRIS", "SORREL", "BORAGE", "HYSSOP", "ARNICA", "TANSY", "BALM", "LOVAGE", "MALLOW", "LINDEN", "YARROW", "CUBEB", "GINGER", "MACE", "NETTLE"] as const;

export const flatAt = ([x, y, z]: Vec): Sheet => ({ spotOf: (across, up) => [x + across, y, z + up], behind: [x, y + 1, z], isRound: false });
export const lyingAt = ([x, y, z]: Vec): Sheet => ({ spotOf: (across, up) => [x + across, y + up, z], behind: [x, y, z - 1], isRound: false });
export const roundAt = (radiusAt: (up: number) => number, middle: number): Sheet => ({
  spotOf: (across, up) => {
    const radius = radiusAt(up);
    return [Math.sin(across / radius) * radius, -Math.cos(across / radius) * radius, up];
  },
  behind: [0, 0, middle],
  isRound: true,
});

export function radiusOf(profile: readonly (readonly [radius: number, up: number])[], lift: number): (up: number) => number {
  return (up) => {
    const above = Math.max(1, profile.findIndex(([, height]) => height >= up));
    const [[r0, z0], [r1, z1]] = [profile[above - 1]!, profile[above]!];
    return r0 + ((r1 - r0) * (up - z0)) / (z1 - z0) + lift;
  };
}

export function stroke(a: Carver, line: readonly Spot[], thick: number, color: number, { spotOf, behind }: Sheet): void {
  const sides = line.map(([across, up], i): readonly [Vec, Vec] => {
    const [from, to] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [aside, over] = [((to[1] - from[1]) / length) * (thick / 2), ((from[0] - to[0]) / length) * (thick / 2)];
    return [spotOf(across - aside, up - over), spotOf(across + aside, up + over)];
  });
  a.sheet([sides.map(([left]) => left), sides.map(([, right]) => right)], behind, () => ({ color }), 60);
}

export function dot(a: Carver, radius: number, [across, up]: Spot, color: number, { spotOf, behind }: Sheet, finish: Pick<Finish, "code"> = {}): void {
  const half = (side: number): Vec[] => Array.from({ length: 4 }, (_, i) => spotOf(across - Math.cos((i / 3) * Math.PI) * radius, up + side * Math.sin((i / 3) * Math.PI) * radius));
  a.sheet([half(1), half(-1)], behind, () => ({ color, ...finish }), 60);
}

export function print(a: Carver, text: string, size: number, sheet: Sheet, up = 0, color = INK): void {
  const width = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0) - LETTER_GAP;
  let from = -width / 2;
  for (const letter of text) {
    for (const line of letter === " " ? [] : STROKES[letter]!) stroke(a, line.map(([x, z]) => [(from + x) * size, up + (z - 0.5) * size]), size * 0.17, color, sheet);
    from += advanceOf(letter);
  }
}

export function paper(a: Carver, [width, height]: readonly [number, number], sheet: Sheet, up = 0, { edge = 0.004, frame = GILT, face = LABEL }: { readonly edge?: number; readonly frame?: number; readonly face?: number } = {}): void {
  const inner = width - edge * 2;
  const steps = sheet.isRound ? Math.round(inner / BEND) : 1;
  const columns = [-width / 2, ...Array.from({ length: steps + 1 }, (_, i) => (i / steps - 0.5) * inner), width / 2];
  const rows = [-height / 2, edge - height / 2, height / 2 - edge, height / 2];
  a.sheet(
    rows.map((row) => columns.map((column) => sheet.spotOf(column, up + row))),
    sheet.behind,
    (row, column) => ({ color: row === 1 && column > 0 && column <= steps ? face : frame }),
    60,
  );
}

export function knob(a: Carver, at: Vec, size = 1): void {
  a.at(at, [UP, 0, 0], () => turned(a, ([[0.014, 0], [0.005, 0.004], [0.011, 0.014], [0.01, 0.021], [0, 0.0245]] as const).map(([r, z]) => [r * size, z * size] as const), [0, 0, 0], BRASS, 10, POLISHED));
}

export function spun(a: Carver, profile: readonly (readonly [radius: number, up: number, color: number])[], sides: number, code: number): void {
  const rows = profile.map(([radius, up]) => Array.from({ length: sides + 1 }, (_, i): Vec => [Math.cos((i / sides) * TAU) * radius, Math.sin((i / sides) * TAU) * radius, up]));
  a.sheet(rows, [0, 0, 0], (row) => ({ color: profile[row + 1]![2], code }), 60);
}

export function hoop(a: Carver, radius: number, thick: number, up: number): void {
  a.tube(Array.from({ length: 28 }, (_, i): Vec => [Math.cos((i / 28) * TAU) * radius, Math.sin((i / 28) * TAU) * radius, up]), thick, BRASS, 5, { ...POLISHED, isClosed: true });
}

interface Chest {
  readonly columns: number;
  readonly rows: number;
  readonly width: number;
  readonly from: number;
  readonly to: number;
  readonly front: number;
  readonly herb: number;
  readonly ajar?: number;
}

export function drawers(a: Carver, { columns, rows, width, from, to, front, herb, ajar }: Chest): void {
  const [wide, tall] = [width / columns, (to - from) / rows];
  for (let row = 0; row < rows; row += 1) along(columns, width, (x, column) => {
    const number = row * columns + column;
    const z = from + (row + 0.5) * tall;
    const pulled = number === ajar ? 0.045 : 0;
    const face = front - 0.019 - pulled;
    a.quad(wide - 0.006, tall - 0.006, [x, front - LIFT, z], INK);
    if (pulled) a.box([wide - 0.05, pulled + 0.01, tall - 0.05], [x, front - pulled / 2, z], blend(LABEL, INK, 0.45));
    a.box([wide - 0.02, 0.022, tall - 0.02], [x, face + 0.011, z], WHITE, 0.006, PAINTED);
    a.box([wide - 0.058, 0.006, tall - 0.058], [x, face - 0.001, z], WHITE, 0.0028, { ...PAINTED, foot: 0xe2e2e2 });
    const card = flatAt([x, face - 0.004 - LIFT, z + tall * 0.13]);
    paper(a, [0.118, 0.036], card, 0, { edge: 0.0045, frame: BRASS });
    print(a, HERBS[(herb + number) % HERBS.length]!, 0.0155, flatAt([x, face - 0.004 - LIFT * 2, z + tall * 0.13]));
    knob(a, [x, face - 0.004, z - tall * 0.2]);
  });
}

export function boards(a: Carver, width: number, [from, to]: readonly [number, number], y: number, count: number, color: number): void {
  for (let i = 1; i < count; i += 1) a.quad(0.004, to - from, [(i / count - 0.5) * width, y, (from + to) / 2], color);
}

export function grain(a: Carver, [length, width]: readonly [number, number], at: Vec, wood: number, lines: number): void {
  const dark = blend(wood, INK, 0.3);
  const sheet = lyingAt([at[0], at[1], at[2] + LIFT]);
  for (let i = 0; i < lines; i += 1) {
    const [aside, reach, start] = [((i + 0.2 + a.random() * 0.6) / lines - 0.5) * width, length * (0.35 + a.random() * 0.5), a.random()];
    const from = -length / 2 + start * (length - reach);
    stroke(a, Array.from({ length: 6 }, (_, k) => [from + (k / 5) * reach, aside + Math.sin(k * 1.3 + i) * width * 0.012] as const), 0.0022 + a.random() * 0.002, dark, sheet);
  }
}

export function cutGlass(a: Carver, profile: readonly (readonly [radius: number, up: number])[], sides: number, tones: readonly number[]): void {
  const corner = (ring: number, i: number): Vec => {
    const [radius, up] = profile[ring]!;
    const angle = ((i + (ring % 2) / 2) / sides) * TAU;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, up];
  };
  for (let ring = 1; ring < profile.length; ring += 1) {
    const isAhead = ring % 2 === 1;
    const steps = Array.from({ length: sides * 2 + 1 }, (_, i) => [Math.ceil(i / 2), Math.floor(i / 2)] as const);
    const row = (at: number, isWide: boolean) => steps.map(([wide, narrow]) => corner(at, isWide ? wide : narrow));
    a.sheet([row(ring - 1, isAhead), row(ring, !isAhead)], [0, 0, (profile[ring - 1]![1] + profile[ring]![1]) / 2], (_, column) => ({ color: tones[(column + ring) % tones.length]!, code: LACQUER_CODE }), 1);
  }
}
