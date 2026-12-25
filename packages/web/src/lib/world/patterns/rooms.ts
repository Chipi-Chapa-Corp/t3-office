import { box, covers, distance, fract, hash, oval, smoothstep } from "./shapes.ts";
import { type Color, type Ink, picture, PICTURES, ROOMS } from "./sheet.ts";

export const ROOM = { width: 3, height: 2.66, depth: 2.8, focus: 4.2 } as const;

const BACK_SHARE = ROOM.focus / (ROOM.focus + ROOM.depth);
const TEXEL = 6.1 / PICTURES.size;
const HALF = ROOM.width / 2;

const OAK: Color = [0.36, 0.22, 0.12];
const WALNUT: Color = [0.17, 0.1, 0.06];
const CREAM: Color = [0.8, 0.75, 0.65];
const PLASTER: Color = [0.82, 0.79, 0.72];
const INK: Color = [0.09, 0.09, 0.1];
const BRASS: Color = [0.72, 0.5, 0.2];
const LEAF: Color = [0.15, 0.31, 0.12];
const SPINES: readonly Color[] = [[0.55, 0.16, 0.12], [0.18, 0.27, 0.36], [0.62, 0.5, 0.3], [0.2, 0.32, 0.24], [0.7, 0.64, 0.52], [0.36, 0.2, 0.26]];

type Wall = (ink: Ink, x: number, up: number) => void;

interface Room {
  readonly wall: Color;
  readonly paper: "stripes" | "dots" | "panels" | "plain";
  readonly rug: Color;
  readonly lamp: readonly [x: number, up: number];
  readonly back: Wall;
}

function books(ink: Ink, x: number, up: number, left: number, right: number, top: number): void {
  const inside = covers(box(x - (left + right) / 2, up - top / 2, (right - left) / 2, top / 2), TEXEL);
  if (inside === 0) return;
  ink.over(OAK, inside);
  const shelf = Math.floor(up / 0.36);
  const above = up - shelf * 0.36 - 0.035;
  const bay = box(fract((x - left) / 0.75) * 0.75 - 0.375, above - 0.15, 0.355, 0.15);
  ink.over(WALNUT, inside * covers(bay, TEXEL));
  const slot = Math.floor(x / 0.05);
  const id = hash(slot + 50, shelf);
  if (id < 0.12) return;
  const spine = box(x - (slot + 0.5) * 0.05, above - 0.1 - 0.06 * id, 0.021, 0.1 + 0.06 * id);
  const color = SPINES[Math.floor(fract(id * 13.7) * SPINES.length)]!;
  ink.over(color, inside * covers(Math.max(spine, bay), TEXEL), 0.75 + 0.5 * fract(id * 7.3));
}

function canvas(ink: Ink, x: number, y: number, halfWidth: number, halfHeight: number, motif: Color, sky: Color): void {
  const edge = box(x, y, halfWidth, halfHeight);
  if (edge > 0.06) return;
  ink.shade(1 - 0.25 * smoothstep(0.06, 0, box(x - 0.02, y + 0.03, halfWidth, halfHeight)));
  ink.over(WALNUT, covers(edge, TEXEL));
  ink.over(CREAM, covers(edge + 0.03, TEXEL));
  ink.over(sky, covers(edge + 0.075, TEXEL));
  ink.over(motif, covers(Math.max(edge + 0.075, y - 0.05 * Math.sin(x * 14) - 0.02), TEXEL));
}

function pot(ink: Ink, x: number, y: number, size: number, seed: number): void {
  const turn = Math.atan2(x, y - size * 0.7);
  const leaves = distance(x, y - size * 0.85) - size * (0.62 + 0.2 * Math.cos(turn * 7 + seed));
  ink.over(LEAF, covers(leaves, TEXEL), 1.1 + 0.5 * Math.cos(turn * 7 + seed + 1.6));
  ink.over([0.6, 0.29, 0.17], covers(Math.max(Math.abs(x) - size * (0.2 + 0.14 * (y / size)), Math.abs(y - size * 0.17) - size * 0.17), TEXEL));
}

function windowAt(ink: Ink, x: number, y: number): void {
  const edge = box(x, y, 0.42, 0.56);
  ink.over(CREAM, covers(edge - 0.05, TEXEL));
  ink.over([0.5 + 0.14 * y, 0.62 + 0.1 * y, 0.72], covers(edge, TEXEL));
  ink.over(CREAM, covers(Math.max(edge, Math.min(Math.abs(x), Math.abs(y - 0.18)) - 0.02), TEXEL));
}

function cupboards(ink: Ink, x: number, up: number, color: Color): void {
  const tile = Math.min(fract(x / 0.16), fract(up / 0.16)) * 0.16;
  ink.over([0.84, 0.83, 0.77], covers(Math.abs(up - 1.2) - 0.32, TEXEL), tile < 0.012 ? 0.88 : 1);
  const door = Math.abs(fract(x / 0.5) - 0.5) * 0.5;
  for (const [middle, half] of [[0.44, 0.44], [1.94, 0.36]] as const) {
    const front = Math.max(Math.abs(up - middle) - half, Math.abs(x) - 1.35);
    ink.over(color, covers(front, TEXEL), 0.62 + 0.38 * smoothstep(0.235, 0.215, door));
    ink.over(BRASS, covers(Math.max(front, box(door - 0.17, up - middle, 0.012, 0.06)), TEXEL));
  }
  ink.over(OAK, covers(box(x, up - 0.92, 1.38, 0.035), TEXEL));
}

const FURNISHED: readonly Room[] = [
  { wall: [0.52, 0.44, 0.33], paper: "plain", rug: [0.5, 0.17, 0.12], lamp: [0.95, 1.5], back: (ink, x, up) => books(ink, x, up, -1.35, 0.62, 2.2) },
  {
    wall: [0.36, 0.45, 0.41], paper: "panels", rug: [0.62, 0.52, 0.36], lamp: [1, 1.5],
    back(ink, x, up) {
      canvas(ink, x + 0.72, up - 1.72, 0.28, 0.36, [0.2, 0.32, 0.26], [0.72, 0.7, 0.58]);
      canvas(ink, x, up - 1.62, 0.24, 0.24, [0.62, 0.3, 0.16], [0.8, 0.66, 0.44]);
      canvas(ink, x - 0.66, up - 1.76, 0.22, 0.3, [0.16, 0.24, 0.36], [0.6, 0.7, 0.74]);
    },
  },
  { wall: [0.7, 0.66, 0.56], paper: "plain", rug: [0.34, 0.42, 0.44], lamp: [0, 1.95], back: (ink, x, up) => cupboards(ink, x, up, [0.34, 0.45, 0.42]) },
  {
    wall: [0.62, 0.42, 0.32], paper: "panels", rug: [0.24, 0.34, 0.42], lamp: [0, 1.95],
    back(ink, x, up) {
      windowAt(ink, x + 0.35, up - 1.55);
      pot(ink, x - 0.95, up, 0.75, 2);
    },
  },
  {
    wall: [0.4, 0.45, 0.56], paper: "stripes", rug: [0.66, 0.56, 0.4], lamp: [0.9, 1.5],
    back(ink, x, up) {
      canvas(ink, x + 0.1, up - 1.7, 0.5, 0.34, [0.34, 0.4, 0.3], [0.78, 0.62, 0.4]);
      books(ink, x, up, -1.45, -0.7, 1.85);
    },
  },
  {
    wall: [0.68, 0.55, 0.36], paper: "dots", rug: [0.3, 0.4, 0.3], lamp: [0, 1.95],
    back(ink, x, up) {
      const door = box(x - 0.75, up - 1.02, 0.42, 1.02);
      ink.over(CREAM, covers(door - 0.06, TEXEL));
      ink.over(CREAM, covers(door, TEXEL), 0.8);
      ink.over(CREAM, covers(Math.max(door + 0.09, 0.03 - Math.abs(up - 0.95)), TEXEL), 0.95);
      ink.over(BRASS, covers(distance(x - 0.42, up - 1) - 0.028, TEXEL));
      canvas(ink, x + 0.6, up - 1.65, 0.34, 0.26, [0.52, 0.2, 0.16], [0.78, 0.72, 0.58]);
    },
  },
  { wall: [0.72, 0.62, 0.5], paper: "plain", rug: [0.58, 0.3, 0.2], lamp: [0, 1.95], back: (ink, x, up) => cupboards(ink, x, up, [0.2, 0.28, 0.4]) },
  {
    wall: [0.44, 0.52, 0.4], paper: "dots", rug: [0.7, 0.62, 0.5], lamp: [1, 1.5],
    back(ink, x, up) {
      for (const [shelf, seed] of [[1.25, 1], [1.8, 5]] as const) {
        ink.over(OAK, covers(box(x, up - shelf + 0.02, 0.95, 0.02), TEXEL));
        for (const spot of [-0.7, -0.15, 0.45]) pot(ink, x - spot, up - shelf, 0.26 + 0.1 * hash(seed, spot * 100), seed + spot * 9);
      }
    },
  },
];

function paper(ink: Ink, { wall, paper: pattern }: Room, along: number, up: number): void {
  const isStripe = pattern === "stripes" && fract(along * 5) < 0.5;
  const isDot = pattern === "dots" && distance(fract(along * 5) - 0.5, fract(up * 5) - 0.5) < 0.2;
  ink.lay(wall, 0, isStripe ? 1.12 : isDot ? 1.2 : 1.02);
  if (pattern === "panels") {
    ink.over(CREAM, covers(up - 0.95, TEXEL), 0.88 + 0.12 * smoothstep(0.03, 0.06, Math.abs(fract(along / 0.6) - 0.5) * 0.6));
    ink.over(CREAM, covers(Math.abs(up - 0.97) - 0.03, TEXEL));
  }
  ink.over(CREAM, covers(up - 0.12, TEXEL));
  ink.over(PLASTER, covers(ROOM.height - 0.07 - up, TEXEL));
}

function floor(ink: Ink, { rug }: Room, x: number, away: number): void {
  const board = Math.floor(x * 7);
  const tone = 0.8 + 0.3 * hash(board + 40, Math.floor(away * 0.9 + hash(board + 40, 7)));
  ink.lay(OAK, 0, tone * (fract(x * 7) < 0.05 ? 0.7 : 1));
  const edge = box(x, away - 1.5, HALF * 0.66, 0.75);
  ink.over(rug, covers(edge, TEXEL));
  ink.over(CREAM, covers(Math.abs(edge + 0.12) - 0.025, TEXEL));
}

function paintRoom(room: Room): (u: number, v: number, ink: Ink) => void {
  const halfHeight = ROOM.height / 2;
  return (u, v, ink) => {
    const [px, py] = [u * 2 - 1, v * 2 - 1];
    const reach = Math.max(Math.abs(px), Math.abs(py));
    const isBack = reach <= BACK_SHARE;
    const share = isBack ? BACK_SHARE : reach;
    const away = Math.min(ROOM.depth, ROOM.focus / share - ROOM.focus);
    const [x, y] = [(px / share) * HALF, (py / share) * halfHeight];
    const up = y + halfHeight;
    if (isBack) {
      paper(ink, room, x, up);
      room.back(ink, x, up);
    } else if (Math.abs(px) >= Math.abs(py)) paper(ink, room, away, up);
    else if (py > 0) ink.lay(PLASTER, 0);
    else floor(ink, room, x, away);
    const [side, ceiling, back] = [HALF - Math.abs(x), Math.min(up, ROOM.height - up), ROOM.depth - away];
    const nook = Math.max(Math.min(side, ceiling), Math.min(Math.max(side, ceiling), back));
    const deep = away / ROOM.depth;
    ink.shade((1 - 0.36 * deep) * (0.68 + 0.32 * smoothstep(0, 0.5, nook)));
    const [lampX, lampUp] = room.lamp;
    ink.alpha = Math.exp(-0.7 * ((x - lampX) ** 2 + (up - lampUp) ** 2)) * (0.4 + 0.6 * deep);
  };
}

export const SET_SIZE = 2.6;
const SHADE: Color = [1, 0.86, 0.6];

function sofa(color: Color): Wall {
  return (ink, x, up) => {
    const back = box(x + 0.12, up - 0.54, 0.74, 0.3) - 0.06;
    const arms = box(Math.abs(x + 0.12) - 0.82, up - 0.36, 0.06, 0.26) - 0.06;
    const legs = box(Math.abs(x + 0.12) - 0.7, up - 0.05, 0.02, 0.05);
    ink.over(WALNUT, covers(legs, TEXEL));
    ink.over(color, covers(back, TEXEL), 0.95 + 0.12 * smoothstep(0.5, 0.85, up));
    ink.over(color, covers(Math.max(back, up - 0.45), TEXEL), 0.72 + 0.1 * smoothstep(0.2, 0.42, up));
    ink.over(color, covers(Math.max(back, Math.min(Math.abs(x + 0.12), Math.abs(up - 0.45)) - 0.01), TEXEL), 0.6);
    ink.over(color, covers(arms, TEXEL), 0.86);
    ink.over(CREAM, covers(box(x + 0.5 + 0.1 * (up - 0.6), up - 0.6, 0.15, 0.13) - 0.03, TEXEL));
    ink.over(INK, covers(box(x - 1, up - 0.7, 0.012, 0.7), TEXEL));
    ink.over(INK, covers(box(x - 1, up - 0.015, 0.14, 0.015), TEXEL));
    ink.over(SHADE, covers(Math.max(Math.abs(x - 1) - 0.17 + (up - 1.45) * 0.28, Math.abs(up - 1.45) - 0.14), TEXEL));
  };
}

function table(color: Color, isRound: boolean): Wall {
  return (ink, x, up) => {
    for (const side of [-1, 1]) {
      const chair = (x - side * 0.86) * side;
      ink.over(color, covers(Math.min(box(chair - 0.08, up - 0.72, 0.025, 0.28), box(chair + 0.06, up - 0.46, 0.17, 0.025), box(Math.abs(chair + 0.05) - 0.14, up - 0.22, 0.02, 0.22)), TEXEL), 0.8);
    }
    ink.over(OAK, covers(box(x, up - 0.76, 0.62, 0.03), TEXEL));
    ink.over(OAK, covers(isRound ? Math.min(box(x, up - 0.38, 0.05, 0.36), box(x, up - 0.03, 0.3, 0.03)) : box(Math.abs(x) - 0.55, up - 0.38, 0.03, 0.38), TEXEL), 0.8);
    ink.over([0.35, 0.5, 0.6], covers(oval(x - 0.1, up - 0.87, 0.06, 0.09), TEXEL));
    ink.over(LEAF, covers(oval(x - 0.1, up - 1.03, 0.11, 0.1), TEXEL));
    ink.over(INK, covers(box(x, up - 2.4, 0.008, 0.25), TEXEL));
    ink.over(SHADE, covers(Math.max(Math.abs(x) - 0.24 + (up - 2.05) * 0.7, Math.abs(up - 2.05) - 0.1), TEXEL));
  };
}

const SETS = [sofa([0.56, 0.3, 0.22]), table([0.24, 0.34, 0.42], true), sofa([0.26, 0.4, 0.42]), table([0.5, 0.18, 0.14], false)] as const;

export function paintRooms(sheet: Uint8ClampedArray): void {
  for (let i = 0; i < ROOMS; i += 1) picture(sheet, PICTURES, i, { x: 0, y: 0, w: 1, h: 1 }, paintRoom(FURNISHED[i]!));
  SETS.forEach((draw, i) =>
    picture(sheet, PICTURES, PICTURES.furnishings, { x: (i % 2) / 2, y: Math.floor(i / 2) / 2, w: 0.5, h: 0.5 }, (u, v, ink) => {
      ink.lay(WALNUT, 0);
      draw(ink, (u - 0.5) * SET_SIZE, v * SET_SIZE);
    }),
  );
}
