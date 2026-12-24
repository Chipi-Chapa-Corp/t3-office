import { CAT_AT, MoonCat, SIGHT } from "@t3-office/protocol";
import { seeded } from "../world/random.ts";
import { block, INKS, moon, type Page, type Pen, type Sprite, stamp, write, writeChampions } from "./pixels.ts";

export const SKY = { width: SIGHT, height: 128 } as const;
const GROUND = 116;
const { width: W, height: H } = SKY;
const TAIL_FRAMES = 14;
const SHARE_OF_FARTHEST = 0.12;

const rnd = seeded(1969);
const STARS = Array.from({ length: 46 }, () => ({ x: rnd() * W, y: rnd() * H * 0.75, phase: rnd() * 6 }));
const TOWERS = Array.from({ length: 24 }, () => ({ height: 16 + rnd() * 34, lit: Math.floor(rnd() * 256) }));
const DUSKS = [["#1d2454", "#3a2f78"], ["#22204f", "#7a3a78"], ["#123a5a", "#2a6a7a"], ["#2a1a44", "#a04a5a"]] as const;
const DUSK_EVERY = 2400;

const RUNNING: readonly Sprite[] = [
  ["n.........n.n", "n.........nnn", ".n.......ngng", "..nnnnnnnnnnn", "..nnnnnnnnnn.", "..nnnnnnnnn..", ".nn.nn..nn.nn", "n.........n.."],
  ["..........n.n", "nn........nnn", "..n......ngng", "..nnnnnnnnnnn", "..nnnnnnnnnn.", "..nnnnnnnnn..", "...nnn.nnn...", "....n...n...."],
];
const LEAPING: Sprite = ["..........n.n", "..........nnn", "nnn......ngng", "...nnnnnnnnnn", "..nnnnnnnnnn.", ".nnnnnnnnnnnn", "nn.........nn", "............."];
const SITTING: Sprite = [".....n.n", ".....nnn", "....ngng", "....nnnn", "...nnnn.", "..nnnnn.", "n.nnnnn.", "nnnnnnnn"];
const STAR: Sprite = ["..g..", ".ggg.", "ggcgg", ".ggg.", "..g.."];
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
  moon(pen, 118, 30, 17);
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
    block(pen, "#171a3a", left, y, width, H - y);
    block(pen, "#e2574c", left - 2, y, width + 4, 4);
    block(pen, "#a83a42", left - 2, y + 4, width + 4, 2);
    for (let k = 10; k < width - 10; k += 18) block(pen, (Math.floor(x) + k) % 5 < 2 ? "#2c315e" : "#ffd98a", left + k, y + 14, 7, 9);
  }
  for (const { x, height } of cat.stars) stamp(pen, STAR, toScreen(x) - 2, GROUND - height - 2 + ((Math.floor(cat.tick / 12) + Math.floor(x)) % 2));
  for (const { x, height, leftAt } of cat.pigeons) {
    const gone = leftAt === null ? 0 : cat.tick - leftAt;
    stamp(pen, leftAt === null || Math.floor(gone / 5) % 2 ? PIGEON : FLYING, toScreen(x) - 4 + gone * 1.4, GROUND - height - 6 - gone * 1.1);
  }
}

function drawCat(pen: Pen, cat: MoonCat): void {
  const y = GROUND - cat.height - 8;
  const pose = cat.isGrounded ? RUNNING[Math.floor(cat.tick / 5) % 2]! : LEAPING;
  pen.save();
  if (cat.isDown) {
    pen.translate(CAT_AT, y + 4);
    pen.rotate(cat.climb * 0.5 - 1.2);
    pen.translate(-CAT_AT, -y - 4);
  }
  if (cat.multiplier > 1) for (let i = 1; i < cat.multiplier + 1; i += 1) block(pen, INKS[i % 2 ? "g" : "k"]!, CAT_AT - 8 - i * 4, y + 3 + Math.sin(cat.tick / 4 + i) * 2, 3, 2);
  stamp(pen, pose, CAT_AT - 7, y);
  pen.restore();
}

export function drawMoonCat(pen: Pen, cat: MoonCat, { champions, seconds }: Page): void {
  drawSky(pen, cat.x, seconds);
  drawTown(pen, cat.x, SHARE_OF_FARTHEST, 17, "#2a2d66", "#5a5a94");
  drawTown(pen, cat.x, 0.3, 25, "#20224e", "#c9a05a");
  drawStreet(pen, cat);
  drawCat(pen, cat);
  write(pen, String(cat.score), 5, 9, 12, INKS.c!, "left");
  if (cat.multiplier > 1) write(pen, `x${cat.multiplier}`, 5, 21, 10, INKS.g!, "left");
  const best = champions[0];
  if (best && !cat.isOver) write(pen, `TOP ${best.score}`, W - 4, 8, 8, INKS.c!, "right");
  if (!cat.isOver) return;
  pen.globalAlpha = 0.72;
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
  drawTown(pen, drift, SHARE_OF_FARTHEST, 17, "#2a2d66", "#5a5a94");
  drawTown(pen, drift, 0.3, 25, "#20224e", "#c9a05a");
  block(pen, "#171a3a", 0, 108, W, H - 108);
  block(pen, "#e2574c", 0, 108, W, 4);
  stamp(pen, SITTING, 114, 100);
  for (let i = 0; i < TAIL_FRAMES; i += 1) block(pen, INKS.n!, 113 - Math.abs(Math.sin(page.seconds * 2)) * (i < 4 ? 1 : 0), 106 - (i % 2), 1, 1);
  write(pen, "MOON CAT", 62, 20, 19, INKS.g!);
  writeChampions(pen, page, 58, 42, 9);
  if (page.seconds % 1 < 0.65) write(pen, "PRESS SPACE", W / 2, 120, 11, INKS.c!);
}
