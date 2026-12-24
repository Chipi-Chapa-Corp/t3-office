import { ARROWS, LANES, MoonStep, STEP_EVENTS, TICKS_PER_BEAT, type Verdict } from "@t3-office/protocol";
import { block, INKS, moon, type Page, type Pen, write, writeChampions } from "./pixels.ts";

export const STAGE = { width: 208, height: 120 } as const;
const { width: W, height: H } = STAGE;
const GOAL = 20;
const PIXELS_PER_TICK = 0.95;
const LANE = { first: 32, step: 25, size: 9 } as const;
const COLORS = ["#f0487a", "#4ad0d8", "#f3bf52", "#8ae07a"] as const;
const TURNS = [Math.PI, Math.PI / 2, -Math.PI / 2, 0] as const;
const LANE_ORDER = Object.values(LANES);
const WORDS: Readonly<Record<Verdict, readonly [word: string, color: string]>> = {
  perfect: ["PURRFECT", "#f3bf52"],
  good: ["GOOD", "#4ad0d8"],
  missed: ["MISS", "#8a90b8"],
};
const FLASH = 9;
const WORD_STAYS = 26;
const GRADES = [[0.95, "S"], [0.85, "A"], [0.7, "B"], [0.5, "C"], [0, "D"]] as const;

function arrow(pen: Pen, lane: number, y: number, size: number, color: string, isHollow: boolean): void {
  pen.save();
  pen.translate(LANE.first + lane * LANE.step, y);
  pen.rotate(TURNS[lane]!);
  pen.beginPath();
  for (const [x, dy] of [[1, 0], [0, -1], [0, -0.42], [-1, -0.42], [-1, 0.42], [0, 0.42], [0, 1]] as const) pen.lineTo(x * size, dy * size);
  pen.closePath();
  pen.fillStyle = isHollow ? "#10122a" : color;
  pen.fill();
  pen.lineWidth = 1.6;
  pen.strokeStyle = isHollow ? color : "#fff1cc";
  pen.stroke();
  pen.restore();
}

function drawFloor(pen: Pen, beat: number): void {
  block(pen, "#1a1440", 0, 0, W, H);
  const tile = 16;
  for (let x = 0; x < W / tile; x += 1) for (let y = 0; y < H / tile; y += 1) if ((x * 7 + y * 5 + Math.floor(beat)) % 6 === 0) block(pen, ["#33265e", "#2b2a6a", "#4a2a62"][(x + y) % 3]!, x * tile, y * tile, tile - 1, tile - 1);
  moon(pen, 168, 30, 15 + (1 - (beat % 1)) * 2.5);
}

export function drawMoonStep(pen: Pen, game: MoonStep, { champions, seconds }: Page): void {
  drawFloor(pen, game.tick / TICKS_PER_BEAT);
  block(pen, "rgba(16,18,42,0.78)", LANE.first - 15, 0, LANE.step * 3 + 30, H);
  const since = game.tick - game.last.tick;
  for (const [i, lane] of LANE_ORDER.entries()) {
    const isStruck = since < FLASH && (game.last.lanes & lane) !== 0;
    arrow(pen, i, GOAL, LANE.size + (isStruck ? 2 : 0), isStruck ? "#ffffff" : "#6a6f9c", !isStruck);
  }
  for (const [i, { tick, lane }] of ARROWS.entries()) {
    const y = GOAL + (tick - game.tick) * PIXELS_PER_TICK;
    if (y > H + LANE.size) break;
    const verdict = game.verdicts[i];
    if (y < -LANE.size || verdict === "perfect" || verdict === "good") continue;
    const at = LANE_ORDER.indexOf(lane as (typeof LANE_ORDER)[number]);
    pen.globalAlpha = verdict === "missed" ? 0.3 : 1;
    arrow(pen, at, y, LANE.size, COLORS[at]!, false);
  }
  pen.globalAlpha = 1;
  write(pen, String(game.score), 168, 58, 15, INKS.c!);
  if (game.combo > 3) write(pen, `${game.combo} STEPS`, 168, 74, 10, INKS.t!);
  if (game.multiplier > 1) write(pen, `x${game.multiplier}`, 168, 30, 14, INKS.r!);
  const verdict = game.events & STEP_EVENTS.missed ? "missed" : game.last.verdict;
  if (verdict && since < WORD_STAYS) write(pen, WORDS[verdict][0], LANE.first + LANE.step * 1.5, 60 - since * 0.3, 14, WORDS[verdict][1]);
  if (!game.isOver) return;
  pen.globalAlpha = 0.85;
  block(pen, INKS.n!, 10, 8, W - 20, H - 16);
  pen.globalAlpha = 1;
  write(pen, GRADES.find(([least]) => game.share >= least)![1], 46, 44, 46, INKS.g!);
  write(pen, String(game.score), 46, 76, 13, INKS.c!);
  writeChampions(pen, { champions, seconds }, 134, 28, 11);
  if (seconds % 1 < 0.6) write(pen, "ANY ARROW", W / 2, 101, 10, INKS.t!);
}

export function drawMoonStepTitle(pen: Pen, page: Page): void {
  const beat = page.seconds * 2;
  drawFloor(pen, beat);
  write(pen, "MOON STEP", 78, 22, 22, INKS.g!);
  for (const lane of LANE_ORDER.keys()) arrow(pen, lane, 98 - Math.abs(Math.sin((beat / 2 + lane / 4) * Math.PI)) * 6, LANE.size, COLORS[lane]!, false);
  writeChampions(pen, page, 78, 42, 9);
  if (page.seconds % 1 < 0.65) write(pen, "STEP!", 168, 98, 13, INKS.c!);
}
