import { framesOf, PIN_SPOTS, PINS } from "@t3-office/protocol/bowling";
import * as THREE from "three";

export const SCREEN_PIXELS = { width: 768, height: 317 } as const;
const [NIGHT, INK, CREAM, CORAL, AMBER, SOFT] = ["#16233d", "#22355a", "#fbeed3", "#ff8a63", "#ffc65c", "#8fa7c9"] as const;
const FRAMES = 10;
const LEFT = 118;
const CELL = 58;

export interface Bowler {
  readonly name: string;
  readonly rolls: readonly number[];
}

export interface ScorePage {
  readonly bowlers: readonly Bowler[];
  readonly turn: number;
  readonly standing: ReadonlySet<number>;
  readonly call: string | null;
  readonly seconds: number;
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

export function drawScores(pen: CanvasRenderingContext2D, { bowlers, turn, standing, call, seconds }: ScorePage): void {
  const { width, height } = SCREEN_PIXELS;
  const write = (text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 700) => {
    pen.font = `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`;
    pen.fillStyle = color;
    pen.textAlign = align;
    pen.fillText(text, x, y);
  };
  pen.textBaseline = "middle";
  pen.fillStyle = NIGHT;
  pen.fillRect(0, 0, width, height);
  for (let frame = 0; frame < FRAMES; frame += 1) write(String(frame + 1), LEFT + (frame + 0.5) * CELL, 20, 18, SOFT);
  bowlers.forEach(({ name, rolls }, row) => {
    const y = 38 + row * 88;
    const frames = framesOf(rolls);
    const isUp = row === turn;
    pen.fillStyle = isUp ? CORAL : INK;
    pen.beginPath();
    pen.roundRect(10, y + 4, LEFT - 18, 76, 14);
    pen.fill();
    write(name, 10 + (LEFT - 18) / 2, y + 43, 23, isUp ? NIGHT : CREAM);
    for (let frame = 0; frame < FRAMES; frame += 1) {
      const x = LEFT + frame * CELL;
      const played = frames[frame];
      const isNow = isUp && (played ? played.total === null && frame === frames.length - 1 : frame === frames.length);
      pen.fillStyle = isNow ? "#33507f" : INK;
      pen.beginPath();
      pen.roundRect(x + 2, y + 4, CELL - 4, 76, 9);
      pen.fill();
      if (!played) continue;
      const marks = marksOf(played.rolls);
      marks.forEach((mark, i) => write(mark, x + CELL - 13 - (marks.length - 1 - i) * 17, y + 22, 21, mark === "X" || mark === "/" ? AMBER : CREAM));
      if (played.total !== null) write(String(played.total), x + CELL / 2, y + 57, 25, CREAM);
    }
  });
  PIN_SPOTS.forEach(([across, along], spot) => {
    pen.beginPath();
    pen.arc(730 - across * 66, 236 - (along - PIN_SPOTS[0]![1]) * 70 + 42, 7.5, 0, Math.PI * 2);
    pen.fillStyle = standing.has(spot) ? CREAM : "#2c4064";
    pen.fill();
  });
  if (call) {
    const pulse = 1 + 0.05 * Math.sin(seconds * 9);
    pen.save();
    pen.translate(LEFT + 260, 262);
    pen.scale(pulse, pulse);
    write(call, 0, 0, 62, AMBER, "center", 900);
    pen.restore();
  }
}

export class ScoreScreen {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #pen: CanvasRenderingContext2D;
  #shown = "";

  constructor(width: number, height: number) {
    const canvas = Object.assign(document.createElement("canvas"), SCREEN_PIXELS);
    this.#pen = canvas.getContext("2d")!;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  }

  show(page: ScorePage): void {
    const key = JSON.stringify([page.bowlers, page.turn, [...page.standing], page.call, page.call ? Math.floor(page.seconds * 12) : 0]);
    if (key === this.#shown) return;
    this.#shown = key;
    drawScores(this.#pen, page);
    this.mesh.material.map!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.map!.dispose();
    this.mesh.material.dispose();
  }
}
