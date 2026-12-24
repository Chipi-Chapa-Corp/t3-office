import * as THREE from "three";
import { FILM_TITLE } from "./houseRow.ts";
import { seeded } from "./random.ts";

export const FILM = { width: 320, height: 152 } as const;
const INTERVAL = 18;
const LIGHTS = { down: 3, up: 3, least: 0.05 } as const;

type Pen = CanvasRenderingContext2D;
type Scene = readonly [seconds: number, light: number, draw: (pen: Pen, time: number, share: number) => void];

const { width: W, height: H } = FILM;
const INK = "#171a2c";
const CREAM = "#f6e7c4";
const GOLD = "#f3bf52";
const RED = "#d2503f";
const TAU = Math.PI * 2;
const RAILS = 118;

const rnd = seeded(1927);
const STARS = Array.from({ length: 70 }, () => ({ x: rnd() * W, y: rnd() * H, size: 0.5 + rnd() * 1.1, phase: rnd() * TAU }));
const HOUSES = Array.from({ length: 16 }, () => ({ height: 34 + rnd() * 34, isGabled: rnd() < 0.5, lit: Math.floor(rnd() * 64) }));
const CRATERS = Array.from({ length: 9 }, (_, i) => ({ x: (i + rnd()) * (W / 9), y: 122 + rnd() * 24, size: 5 + rnd() * 9 }));

function fill(pen: Pen, color: string, draw: () => void): void {
  pen.fillStyle = color;
  pen.beginPath();
  draw();
  pen.fill();
}

const disc = (pen: Pen, color: string, x: number, y: number, radius: number) => fill(pen, color, () => pen.arc(x, y, radius, 0, TAU));
const shape = (pen: Pen, color: string, points: readonly (readonly [number, number])[]) => fill(pen, color, () => points.forEach(([x, y]) => pen.lineTo(x, y)));

function block(pen: Pen, color: string, x: number, y: number, w: number, h: number): void {
  pen.fillStyle = color;
  pen.fillRect(x, y, w, h);
}

function placed(pen: Pen, x: number, y: number, turn: number, size: number, draw: () => void): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.scale(size, size);
  draw();
  pen.restore();
}

function caption(pen: Pen, text: string, y: number, size: number, color = CREAM): void {
  pen.fillStyle = color;
  pen.font = `700 ${size}px Georgia, serif`;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText(text, W / 2, y);
}

function starry(pen: Pen, time: number, drift: number): void {
  block(pen, "#1f2850", 0, 0, W, H);
  for (const { x, y, size, phase } of STARS) {
    pen.globalAlpha = 0.65 + 0.35 * Math.sin(time * 2 + phase);
    disc(pen, CREAM, (((x - drift) % W) + W) % W, y, size);
  }
  pen.globalAlpha = 1;
}

function street(pen: Pen, drift: number, step: number, scale: number, wall: string, light: string): void {
  const first = Math.floor(drift / step);
  for (let i = first; i <= first + Math.ceil(W / step); i += 1) {
    const { height, isGabled, lit } = HOUSES[((i % HOUSES.length) + HOUSES.length) % HOUSES.length]!;
    const [x, top] = [i * step - drift, RAILS - height * scale];
    block(pen, wall, x, top, step - 2, height * scale);
    if (isGabled) shape(pen, wall, [[x - 2, top], [x + step / 2 - 1, top - 14 * scale], [x + step, top]]);
    for (let k = 0; k < 6; k += 1) if ((lit >> k) & 1) block(pen, light, x + 5 + (k % 2) * (step * 0.42), top + 6 + Math.floor(k / 2) * 13 * scale, step * 0.2, 7 * scale);
  }
}

function cat(pen: Pen, time: number, isPlaying: boolean): void {
  const wag = Math.sin(time * 3) * 3;
  pen.strokeStyle = INK;
  pen.lineWidth = 2.4;
  pen.lineCap = "round";
  pen.beginPath();
  pen.moveTo(-6, -2);
  pen.quadraticCurveTo(-15, -3, -14 + wag, -13);
  pen.stroke();
  fill(pen, INK, () => pen.ellipse(0, -8, 7, 9, 0, 0, TAU));
  const nod = isPlaying ? Math.sin(time * TAU) * 0.12 : 0;
  placed(pen, 1, -19, nod, 1, () => {
    disc(pen, INK, 0, 0, 6);
    for (const side of [-1, 1]) {
      shape(pen, INK, [[side * 5.6, -2], [side * 5, -10], [side * 1, -5]]);
      disc(pen, GOLD, side * 2.4, -0.4, 1.3);
    }
  });
  if (!isPlaying) return;
  placed(pen, 1, -7, -0.35, 1, () => {
    block(pen, "#7a4a2a", 2, -1.2, 19, 2.4);
    disc(pen, "#c97f3a", -4, 0, 5.4);
    disc(pen, "#c97f3a", 2, 0, 4.2);
    disc(pen, INK, 0, 0, 1.6);
  });
  pen.beginPath();
  pen.moveTo(-3, -13);
  pen.lineTo(-1, -6 + Math.sin(time * TAU * 2) * 3);
  pen.stroke();
}

function tram(pen: Pen, time: number): void {
  block(pen, RED, -34, -30, 68, 24);
  block(pen, CREAM, -34, -20, 68, 3);
  fill(pen, "#8f2f2c", () => pen.roundRect(-36, -34, 72, 6, 3));
  for (let i = 0; i < 5; i += 1) block(pen, "#ffe3a0", -30 + i * 12.6, -28, 9, 8);
  disc(pen, "#fff3c8", 34, -13, 2.6);
  for (const x of [-20, 20]) {
    disc(pen, INK, x, -4, 5);
    placed(pen, x, -4, time * 6, 1, () => block(pen, "#8a90a8", -4, -0.7, 8, 1.4));
  }
  pen.strokeStyle = INK;
  pen.lineWidth = 1.4;
  pen.beginPath();
  pen.moveTo(-6, -34);
  pen.lineTo(2, -46);
  pen.stroke();
  placed(pen, 18, -34, 0, 0.8, () => cat(pen, time, false));
}

function iris(pen: Pen, openness: number): void {
  if (openness >= 1) return;
  fill(pen, INK, () => {
    pen.rect(0, 0, W, H);
    pen.arc(W / 2, H * 0.55, Math.max(0, openness) * W * 0.6, 0, TAU, true);
  });
}

function countdown(pen: Pen, time: number): void {
  block(pen, "#d9cba6", 0, 0, W, H);
  fill(pen, "#bfae86", () => {
    pen.moveTo(W / 2, H / 2);
    pen.arc(W / 2, H / 2, W, -TAU / 4, -TAU / 4 + (time % 1) * TAU);
  });
  pen.strokeStyle = INK;
  pen.lineWidth = 2;
  for (const radius of [44, 52]) {
    pen.beginPath();
    pen.arc(W / 2, H / 2, radius, 0, TAU);
    pen.stroke();
  }
  caption(pen, String(3 - Math.floor(time)), H / 2 + 3, 62, INK);
}

function title(pen: Pen, time: number): void {
  starry(pen, time, 0);
  disc(pen, CREAM, W / 2, H / 2, 58);
  FILM_TITLE.split(" ").forEach((word, line) => caption(pen, word, H / 2 - 15 + line * 32, 32, line === 0 ? INK : RED));
}

function town(pen: Pen, time: number, share: number): void {
  starry(pen, time, time * 2);
  disc(pen, CREAM, 256, 34, 17);
  street(pen, time * 14, 34, 1.15, "#2e3a68", "#7d7a86");
  street(pen, time * 34, 44, 0.85, "#3f3560", "#ffcf73");
  block(pen, "#262038", 0, RAILS, W, H - RAILS);
  block(pen, "#8a90a8", 0, RAILS + 5, W, 1.6);
  placed(pen, -50 + share * 230, RAILS + 5, Math.sin(time * 9) * 0.008, 1, () => tram(pen, time));
  iris(pen, time);
}

function ascent(pen: Pen, time: number, share: number): void {
  starry(pen, time, time * 10);
  const climb = share * share * (3 - 2 * share);
  disc(pen, "#dccb9c", 262, 46, 26 + climb * 16);
  disc(pen, CREAM, 259, 43, 24 + climb * 15);
  pen.globalAlpha = 0.5;
  for (let i = 1; i < 9; i += 1) disc(pen, GOLD, 40 + climb * 150 - i * 11, 122 - climb * 66 + i * 6 + Math.sin(time * 4 + i) * 2, 3 - i * 0.28);
  pen.globalAlpha = 1;
  placed(pen, 60 + climb * 150, 122 - climb * 66, -0.42 + Math.sin(time * 1.6) * 0.05, 0.9 - climb * 0.45, () => tram(pen, time));
}

function moonlight(pen: Pen, time: number, share: number): void {
  starry(pen, time, 0);
  const rise = 96 - share * 58;
  disc(pen, "#3f86b8", 70, rise, 20);
  for (const [x, y, size] of [[-6, -5, 8], [8, 5, 7], [-3, 11, 5]] as const) disc(pen, "#6ba66a", 70 + x, rise + y, size);
  fill(pen, "#e4d5a8", () => pen.ellipse(W / 2, 176, 220, 70, 0, 0, TAU));
  for (const { x, y, size } of CRATERS) fill(pen, "#cbb985", () => pen.ellipse(x, y, size, size * 0.35, 0, 0, TAU));
  placed(pen, 236, 118, -0.06, 0.8, () => tram(pen, 0));
  placed(pen, 150, 124, 0, 1.7, () => cat(pen, time, true));
  for (let i = 0; i < 4; i += 1) {
    const age = (time * 0.5 + i / 4) % 1;
    pen.globalAlpha = Math.sin(age * Math.PI);
    placed(pen, 172 + age * 34 + i * 4, 92 - age * 58, Math.sin(time * 2 + i) * 0.25, 1, () => {
      fill(pen, GOLD, () => pen.ellipse(0, 0, 3.6, 2.6, -0.3, 0, TAU));
      block(pen, GOLD, 2.4, -12, 1.4, 12);
      block(pen, GOLD, 2.4, -12, 6, 2.4);
    });
  }
  pen.globalAlpha = 1;
  iris(pen, (1 - share) * 9);
}

function ending(pen: Pen): void {
  block(pen, INK, 0, 0, W, H);
  caption(pen, "THE END", H / 2, 30);
}

function interval(pen: Pen, time: number): void {
  block(pen, "#7a2a2c", 0, 0, W, H);
  for (let i = 0; i < 24; i += 1) disc(pen, (i + Math.floor(time * 2)) % 3 ? "#a8583c" : GOLD, 14 + (i % 12) * 26.5, i < 12 ? 12 : H - 12, 3);
  caption(pen, "NEXT SHOW IN", H / 2 - 27, 20);
  caption(pen, String(Math.ceil(INTERVAL - time)), H / 2 + 13, 52, GOLD);
}

const REEL: readonly Scene[] = [
  [3, 0xd9cba6, countdown],
  [5, 0xb9b08f, title],
  [13, 0x6a78b8, town],
  [11, 0x5668ad, ascent],
  [16, 0x9c946f, moonlight],
  [4, 0x3a3f58, ending],
  [INTERVAL, 0xa8564a, interval],
];
const SHOW_SECONDS = REEL.reduce((sum, [seconds]) => sum + seconds, 0);
export const FILM_SECONDS = SHOW_SECONDS - INTERVAL;

export function showTime(clock: number): number {
  return clock % SHOW_SECONDS;
}

export function houseLightDuring(time: number): number {
  const lit = Math.max(1 - time / LIGHTS.down, 1 - (FILM_SECONDS - time) / LIGHTS.up);
  return THREE.MathUtils.clamp(lit, LIGHTS.least, 1);
}

export function screenLightDuring(time: number): number {
  let left = time;
  return REEL.find(([seconds]) => (left -= seconds) < 0)![1];
}

export function drawShow(pen: Pen, time: number): void {
  let since = time;
  for (const [seconds, , draw] of REEL) {
    if (since < seconds) return draw(pen, since, since / seconds);
    since -= seconds;
  }
}
