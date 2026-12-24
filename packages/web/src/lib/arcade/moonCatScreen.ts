import { CAT_AT, MoonCat, SIGHT } from "@t3-office/protocol";
import { seeded } from "../world/random.ts";
import { block, INKS, moon, type Page, type Pen, silhouette, type Sprite, stamp, write, writeChampions } from "./pixels.ts";

export const SKY = { width: SIGHT, height: 128 } as const;
const GROUND = 116;
const { width: W, height: H } = SKY;
const SHARE_OF_FARTHEST = 0.12;

const rnd = seeded(1969);
const STARS = Array.from({ length: 46 }, () => ({ x: rnd() * W, y: rnd() * H * 0.75, phase: rnd() * 6 }));
const TOWERS = Array.from({ length: 24 }, () => ({ height: 16 + rnd() * 34, lit: Math.floor(rnd() * 256) }));
const DUSKS = [["#2b3f9e", "#ff9d86"], ["#3a2f8f", "#ff7fa8"], ["#1f5a96", "#8ff0d0"], ["#5a2f7a", "#ffc46a"]] as const;
const DUSK_EVERY = 2400;

const RUNNING: readonly Sprite[] = [
  [
    ".............n..n.",
    "n............nnnn.",
    "nn..........nnnnnn",
    ".nn.........ngnngn",
    "..n..nnnnnnnnnnnnn",
    "..nnnnnnnnnnnnnnn.",
    "...nnnnnnnnnnnn...",
    "...nnnnnnnnnnnn...",
    "..nnn.nn..nn.nnn..",
    ".nn....n..n....nn.",
    "nn...............n",
  ],
  [
    ".............n..n.",
    ".............nnnn.",
    "nnn.........nnnnnn",
    "..nn........ngnngn",
    "...n.nnnnnnnnnnnnn",
    "...nnnnnnnnnnnnnn.",
    "...nnnnnnnnnnnn...",
    "...nnnnnnnnnnnn...",
    "....nnnn..nnnn....",
    ".....nn....nn.....",
    "......n....n......",
  ],
];
const LEAPING: Sprite = [
  ".............n..n.",
  ".............nnnn.",
  "............nnnnnn",
  "............ngnngn",
  "nnn..nnnnnnnnnnnnn",
  "..nnnnnnnnnnnnnnn.",
  "...nnnnnnnnnnnnnnn",
  "..nnnnnnnnnnnn..nn",
  ".nnnn.............",
  "nnn...............",
  "..................",
];
const SITTING: Sprite = [
  "......n..n",
  "......nnnn",
  ".....nnnnn",
  ".....ngngn",
  ".....nnnnn",
  "....nnnnn.",
  "...nnnnnn.",
  "..nnnnnnn.",
  "n.nnnnnnn.",
  "nnnnnnnnnn",
];
const RIM = "#fff1cc";
const STAR: Sprite = ["..c..", ".ccg.", "cccgg", ".cgg.", "..g.."];
const PIGEON: Sprite = [".....ss.", ".....sng", "sssssss.", ".wsssss.", "..ssss..", "...r.r.."];
const FLYING: Sprite = ["ss....ss", ".ss..ss.", "..ssssng", "...sss.."];

function drawSky(pen: Pen, x: number, seconds: number): void {
  const [above, below] = DUSKS[Math.floor(x / DUSK_EVERY) % DUSKS.length]!;
  const sky = pen.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, above);
  sky.addColorStop(1, below);
  pen.fillStyle = sky;
  pen.fillRect(0, 0, W, H);
  for (const { x: at, y, phase } of STARS) if (Math.sin(seconds * 2 + phase) > -0.6) block(pen, INKS.c!, (((at - x * 0.02) % W) + W) % W, y, 1, 1);
  moon(pen, 126, 28, 17);
}

function drawRimmed(pen: Pen, sprite: Sprite, x: number, y: number): void {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]] as const) silhouette(pen, sprite, x + dx, y + dy, RIM);
  stamp(pen, sprite, x, y);
}

function drawTown(pen: Pen, x: number, share: number, step: number, color: string, light: string): void {
  const drift = x * share;
  const first = Math.floor(drift / step);
  for (let i = first; i <= first + Math.ceil(W / step); i += 1) {
    const { height, lit } = TOWERS[((i % TOWERS.length) + TOWERS.length) % TOWERS.length]!;
    const [left, top] = [i * step - drift, GROUND - height * (0.5 + share * 1.6)];
    block(pen, color, left, top, step - 1, H - top);
    for (let k = 0; k < 6; k += 1) if ((lit >> k) & 1) block(pen, light, left + 3 + (k % 2) * (step * 0.4), top + 4 + Math.floor(k / 2) * 8, 3, 4);
  }
}

function drawStreet(pen: Pen, cat: MoonCat): void {
  const toScreen = (x: number) => x - cat.x + CAT_AT;
  for (const { x, width, top, kind } of cat.blocks) {
    const [left, y] = [toScreen(x), GROUND - top];
    if (left > W || left + width < 0) continue;
    if (kind === "chimney") {
      block(pen, "#9c4238", left, y, width, 14);
      block(pen, "#d9705c", left - 1, y, width + 2, 3);
      continue;
    }
    block(pen, "#2a2358", left, y, width, H - y);
    block(pen, "#e2574c", left - 2, y, width + 4, 4);
    block(pen, "#a83a42", left - 2, y + 4, width + 4, 2);
    for (let k = 10; k < width - 10; k += 18) block(pen, (Math.floor(x) + k) % 5 < 2 ? "#4a3a86" : "#ffd98a", left + k, y + 14, 7, 9);
  }
  for (const { x, height } of cat.stars) {
    const y = GROUND - height - 2 + ((Math.floor(cat.tick / 12) + Math.floor(x)) % 2);
    silhouette(pen, STAR, toScreen(x) - 1, y + 1, "#4a3a86");
    stamp(pen, STAR, toScreen(x) - 2, y);
  }
  for (const { x, height, leftAt } of cat.pigeons) {
    const gone = leftAt === null ? 0 : cat.tick - leftAt;
    stamp(pen, leftAt === null || Math.floor(gone / 5) % 2 ? PIGEON : FLYING, toScreen(x) - 4 + gone * 1.4, GROUND - height - 6 - gone * 1.1);
  }
}

function drawCat(pen: Pen, cat: MoonCat): void {
  const y = GROUND - cat.height - LEAPING.length;
  const pose = cat.isGrounded ? RUNNING[Math.floor(cat.tick / 5) % 2]! : LEAPING;
  pen.save();
  if (cat.isDown) {
    pen.translate(CAT_AT, y + 4);
    pen.rotate(cat.climb * 0.5 - 1.2);
    pen.translate(-CAT_AT, -y - 4);
  }
  if (cat.multiplier > 1) for (let i = 1; i < cat.multiplier + 1; i += 1) block(pen, INKS[i % 2 ? "g" : "k"]!, CAT_AT - 11 - i * 4, y + 4 + Math.sin(cat.tick / 4 + i) * 2, 3, 2);
  drawRimmed(pen, pose, CAT_AT - 9, y);
  pen.restore();
}

export function drawMoonCat(pen: Pen, cat: MoonCat, { champions, seconds }: Page): void {
  drawSky(pen, cat.x, seconds);
  drawTown(pen, cat.x, SHARE_OF_FARTHEST, 17, "#8a5fa8", "#e8a8c0");
  drawTown(pen, cat.x, 0.3, 25, "#4a3a86", "#ffd98a");
  drawStreet(pen, cat);
  drawCat(pen, cat);
  write(pen, String(cat.score), 5, 9, 12, INKS.c!, "left");
  if (cat.multiplier > 1) write(pen, `x${cat.multiplier}`, 5, 21, 10, INKS.g!, "left");
  const best = champions[0];
  if (best && !cat.isOver) write(pen, `TOP ${best.score}`, W - 4, 8, 8, INKS.c!, "right");
  if (!cat.isOver) return;
  pen.globalAlpha = 0.86;
  block(pen, INKS.n!, 12, 14, W - 24, H - 28);
  pen.globalAlpha = 1;
  write(pen, best && cat.score >= best.score ? "NEW RECORD" : "GOOD NIGHT", W / 2, 25, 14, INKS.g!);
  write(pen, String(cat.score), W / 2, 40, 14, INKS.c!);
  writeChampions(pen, { champions, seconds }, W / 2, 56, 9);
  if (seconds % 1 < 0.6) write(pen, "SPACE", W / 2, 107, 9, INKS.t!);
}

export function drawMoonCatTitle(pen: Pen, page: Page): void {
  const drift = page.seconds * 26;
  drawSky(pen, 0, page.seconds);
  drawTown(pen, drift, SHARE_OF_FARTHEST, 17, "#8a5fa8", "#e8a8c0");
  drawTown(pen, drift, 0.3, 25, "#4a3a86", "#ffd98a");
  block(pen, "#2a2358", 0, 108, W, H - 108);
  block(pen, "#e2574c", 0, 108, W, 4);
  drawRimmed(pen, SITTING, 122, 98 - (page.seconds % 3 < 0.2 ? 1 : 0));
  write(pen, "MOON CAT", 54, 20, 18, INKS.g!);
  writeChampions(pen, page, 54, 42, 9);
  if (page.seconds % 1 < 0.65) write(pen, "PRESS SPACE", W / 2, 120, 11, INKS.c!);
}
