import { PAGE } from "./page.ts";

const PAPER = "#fbf5e6";
const HEADING = "#7d5b2c";
const HEAD = { middle: PAGE.width / 2, line: 62 } as const;
const FOLDS = [PAGE.height / 3, (PAGE.height * 2) / 3] as const;
const FOLD_REACH = 34;
const SEAL = { x: 912, y: 1196, radius: 52 } as const;
const HOUSE_WAX = "#8e2430";

function shadeFolds(ink: CanvasRenderingContext2D): void {
  for (const at of FOLDS) {
    const bend = ink.createLinearGradient(0, at - FOLD_REACH, 0, at + FOLD_REACH);
    bend.addColorStop(0, "rgb(120 92 50 / 0%)");
    bend.addColorStop(0.47, "rgb(120 92 50 / 17%)");
    bend.addColorStop(0.5, "rgb(96 70 34 / 32%)");
    bend.addColorStop(0.53, "rgb(255 255 255 / 75%)");
    bend.addColorStop(1, "rgb(255 255 255 / 0%)");
    ink.fillStyle = bend;
    ink.fillRect(0, at - FOLD_REACH, PAGE.width, FOLD_REACH * 2);
  }
  const edge = ink.createRadialGradient(PAGE.width / 2, PAGE.height / 2, PAGE.width * 0.5, PAGE.width / 2, PAGE.height / 2, PAGE.width * 0.86);
  edge.addColorStop(0, "rgb(168 126 62 / 0%)");
  edge.addColorStop(1, "rgb(168 126 62 / 20%)");
  ink.fillStyle = edge;
  ink.fillRect(0, 0, PAGE.width, PAGE.height);
}

function drawKey(ink: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ink.beginPath();
  ink.ellipse(x, y - size * 0.55, size * 0.34, size * 0.34, 0, 0, Math.PI * 2);
  ink.moveTo(x, y - size * 0.2);
  ink.lineTo(x, y + size * 0.9);
  for (const down of [0.52, 0.84]) {
    ink.moveTo(x, y + size * down);
    ink.lineTo(x + size * 0.36, y + size * down);
  }
  ink.stroke();
}

function printHead(ink: CanvasRenderingContext2D): void {
  const { middle, line } = HEAD;
  ink.strokeStyle = ink.fillStyle = HEADING;
  ink.lineWidth = 3;
  drawKey(ink, middle, line - 26, 17);
  ink.font = "600 25px Georgia, 'Times New Roman', serif";
  ink.textAlign = "center";
  ink.fillText("T H E   F R O N T   D E S K", middle, line + 12);
  for (const side of [-1, 1]) {
    ink.beginPath();
    ink.moveTo(middle + side * 210, line + 4);
    ink.lineTo(middle + side * 400, line + 4);
    ink.stroke();
  }
}

function pressWax(ink: CanvasRenderingContext2D, wax: string): void {
  const { x, y, radius } = SEAL;
  const blob = new Path2D();
  for (let i = 0; i <= 60; i += 1) {
    const turn = (i / 60) * Math.PI * 2;
    const reach = radius * (1.08 + 0.05 * Math.sin(turn * 3 + 1) + 0.035 * Math.sin(turn * 7));
    blob.lineTo(x + Math.cos(turn) * reach, y + Math.sin(turn) * reach);
  }
  ink.save();
  ink.shadowColor = "rgb(60 30 14 / 45%)";
  ink.shadowBlur = 12;
  ink.shadowOffsetY = 6;
  ink.fillStyle = wax;
  ink.fill(blob);
  ink.restore();
  const shine = ink.createRadialGradient(x - 20, y - 24, 4, x, y, radius * 1.15);
  shine.addColorStop(0, "rgb(255 255 255 / 52%)");
  shine.addColorStop(0.35, "rgb(255 255 255 / 8%)");
  shine.addColorStop(1, "rgb(30 6 4 / 38%)");
  ink.fillStyle = shine;
  ink.fill(blob);
  for (const [shift, color] of [[2.5, "rgb(255 255 255 / 42%)"], [0, "rgb(40 8 6 / 55%)"]] as const) {
    ink.strokeStyle = color;
    ink.lineWidth = 5;
    ink.beginPath();
    ink.ellipse(x + shift, y + shift, radius * 0.78, radius * 0.78, 0, 0, Math.PI * 2);
    ink.stroke();
    drawKey(ink, x + shift - 3, y + shift - 4, 25);
  }
}

export function layPaper(ink: CanvasRenderingContext2D, wax: string | null): void {
  ink.fillStyle = PAPER;
  ink.fillRect(0, 0, PAGE.width, PAGE.height);
  shadeFolds(ink);
  ink.lineCap = ink.lineJoin = "round";
  printHead(ink);
  pressWax(ink, wax ?? HOUSE_WAX);
}
