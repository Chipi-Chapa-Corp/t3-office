import { framesOf, PIN_SPOTS, PINS } from "@t3-office/protocol/bowling";
import * as THREE from "three";
import type { Fixture } from "../../world/kitBatch.ts";
import type { Vec } from "../../world/sculptor.ts";

const SCREEN_PIXELS = { width: 768, height: 414 } as const;
const [NIGHT, INK, CREAM, CORAL, AMBER, SOFT] = ["#16233d", "#22355a", "#fbeed3", "#ff8a63", "#ffc65c", "#8fa7c9"] as const;
const FRAMES = 10;
const [LEFT, CELL, TOP, ROW, GAP] = [118, 57, 34, 82, 14] as const;

export interface Bowler {
  readonly name: string;
  readonly rolls: readonly number[];
}

export interface LanePage {
  readonly bowlers: readonly (Bowler | null)[];
  readonly due: number;
  readonly standing: ReadonlySet<number>;
  readonly call: string | null;
}

function marksOf(rolls: readonly number[]): string[] {
  let left = PINS;
  return rolls.map((down, i) => {
    const isSpare = left < PINS && down === left;
    const isStrike = left === PINS && down === PINS;
    left = isSpare || isStrike || (i === 1 && rolls.length === 2) ? PINS : left - down;
    if (isStrike) return "X";
    if (isSpare) return "/";
    return down === 0 ? "–" : String(down);
  });
}

type Write = (text: string, x: number, y: number, size: number, color: string, widest?: number) => void;

function drawBowler(pen: CanvasRenderingContext2D, write: Write, { name, rolls }: Bowler, y: number, isDue: boolean): void {
  const frames = framesOf(rolls);
  pen.fillStyle = isDue ? CORAL : INK;
  pen.beginPath();
  pen.roundRect(10, y + 3, LEFT - 18, ROW - 6, 14);
  pen.fill();
  write(name, 10 + (LEFT - 18) / 2, y + ROW / 2, 24, isDue ? NIGHT : CREAM, LEFT - 32);
  for (let frame = 0; frame < FRAMES; frame += 1) {
    const x = LEFT + frame * CELL;
    const played = frames[frame];
    const isNow = isDue && (played ? played.total === null && frame === frames.length - 1 : frame === frames.length);
    pen.fillStyle = isNow ? "#33507f" : INK;
    pen.beginPath();
    pen.roundRect(x + 2, y + 3, CELL - 4, ROW - 6, 9);
    pen.fill();
    if (!played) continue;
    const marks = marksOf(played.rolls);
    marks.forEach((mark, i) => write(mark, x + CELL - 13 - (marks.length - 1 - i) * 17, y + 22, 21, mark === "X" || mark === "/" ? AMBER : CREAM));
    if (played.total !== null) write(String(played.total), x + CELL / 2, y + 56, 26, CREAM);
  }
}

function drawLane(pen: CanvasRenderingContext2D, write: Write, { bowlers, due, standing, call }: LanePage, y: number, seconds: number): void {
  bowlers.forEach((bowler, row) => {
    if (bowler) drawBowler(pen, write, bowler, y + row * ROW, row === due);
  });
  if (!bowlers.some((bowler) => bowler)) write("TAKE A BALL", LEFT + 5 * CELL, y + ROW, 40, SOFT);
  PIN_SPOTS.forEach(([across, along], spot) => {
    pen.beginPath();
    pen.arc(728 - across * 62, y + ROW + 32 - (along - PIN_SPOTS[0]![1]) * 66, 7, 0, Math.PI * 2);
    pen.fillStyle = standing.has(spot) ? CREAM : "#2c4064";
    pen.fill();
  });
  if (!call) return;
  pen.fillStyle = "rgba(22, 35, 61, 0.86)";
  pen.fillRect(LEFT, y, FRAMES * CELL, ROW * 2);
  write(call, LEFT + 5 * CELL, y + ROW, 84 * (1 + 0.05 * Math.sin(seconds * 9)), AMBER);
}

export class ScoreScreen implements Fixture {
  readonly root: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #pen: CanvasRenderingContext2D;
  #shown = "";

  constructor(width: number, height: number, [across, up, out]: Vec) {
    const canvas = Object.assign(document.createElement("canvas"), SCREEN_PIXELS);
    this.#pen = canvas.getContext("2d")!;
    this.#pen.textAlign = "center";
    this.#pen.textBaseline = "middle";
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.root = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    this.root.position.set(across, up, out);
  }

  show(lanes: readonly LanePage[], seconds: number): void {
    const key = JSON.stringify(lanes.map(({ standing, ...lane }) => [lane, [...standing], lane.call && Math.floor(seconds * 12)]));
    if (key === this.#shown) return;
    this.#shown = key;
    const pen = this.#pen;
    pen.fillStyle = NIGHT;
    pen.fillRect(0, 0, SCREEN_PIXELS.width, SCREEN_PIXELS.height);
    const write: Write = (text, x, y, size, color, widest) => {
      pen.font = `800 ${size}px "Helvetica Neue", Arial, sans-serif`;
      pen.fillStyle = color;
      pen.fillText(text, x, y, widest);
    };
    for (let frame = 0; frame < FRAMES; frame += 1) write(String(frame + 1), LEFT + (frame + 0.5) * CELL, 18, 17, SOFT);
    lanes.forEach((lane, i) => drawLane(pen, write, lane, TOP + i * (ROW * 2 + GAP), seconds));
    this.root.material.map!.needsUpdate = true;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.root.material.map!.dispose();
    this.root.material.dispose();
  }
}
