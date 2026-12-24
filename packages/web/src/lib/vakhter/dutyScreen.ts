import * as THREE from "three";
import type { VakhterPhase, VakhterStatus } from "@t3-office/protocol";
import { SCREEN } from "../world/vakhterPlan.ts";

const SIZE = { width: 512, height: 300 } as const;
const WORDS: Readonly<Record<VakhterPhase, string>> = { offline: "OFF DUTY", idle: "ON DUTY", listening: "LISTENING", thinking: "ONE MOMENT", speaking: "SPEAKING", error: "NO CONNECTION" };
const LIVELY: ReadonlySet<VakhterPhase> = new Set(["listening", "thinking", "speaking"]);
const FRAMES = 8;
const BARS = 34;
const FONT = "'Inter', system-ui, sans-serif";

export class DutyScreen {
  readonly mesh: THREE.Mesh;
  readonly #ink: CanvasRenderingContext2D;
  readonly #texture: THREE.CanvasTexture;
  #shown = "";

  constructor() {
    this.#ink = Object.assign(document.createElement("canvas"), SIZE).getContext("2d")!;
    this.#texture = new THREE.CanvasTexture(this.#ink.canvas);
    this.#texture.colorSpace = THREE.SRGBColorSpace;
    this.#texture.anisotropy = 4;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
      new THREE.MeshStandardMaterial({ map: this.#texture, emissiveMap: this.#texture, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.25 }),
    );
  }

  show({ phase, activeSpeakers }: VakhterStatus, color: number, seconds: number): void {
    const clock = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const frame = LIVELY.has(phase) ? Math.floor(seconds * FRAMES) : 0;
    const shown = [phase, clock, frame, activeSpeakers.length].join();
    if (shown === this.#shown) return;
    this.#shown = shown;
    this.#paint(phase, `#${color.toString(16).padStart(6, "0")}`, clock, frame, activeSpeakers.length);
    this.#texture.needsUpdate = true;
  }

  dispose(): void {
    this.#texture.dispose();
  }

  #paint(phase: VakhterPhase, color: string, clock: string, frame: number, speakers: number): void {
    const ink = this.#ink;
    const { width, height } = SIZE;
    ink.fillStyle = "#0d1622";
    ink.fillRect(0, 0, width, height);
    ink.fillStyle = "#16263a";
    ink.fillRect(0, 0, width, 56);
    this.#write("FRONT DESK", 24, 37, 24, "#9fb6cf", 600);
    this.#write(clock, width - 24, 39, 30, "#eef4fb", 700, "right");
    ink.fillStyle = color;
    ink.beginPath();
    ink.arc(38, 108, 12, 0, Math.PI * 2);
    ink.fill();
    this.#write(WORDS[phase], 64, 122, 40, "#f4f7fb", 700);
    this.#write(speakers > 0 ? `${speakers} on the line` : "Letters, keys and good advice", 24, 166, 22, "#8da2ba", 500);
    for (let i = 0; i < BARS; i += 1) {
      const swell = Math.sin((i / (BARS - 1)) * Math.PI);
      const tall = LIVELY.has(phase) ? 8 + swell * 62 * Math.abs(Math.sin(i * 1.7 + frame * 1.9) * Math.cos(i * 0.6 - frame * 0.8)) : 5;
      ink.fillStyle = color;
      ink.globalAlpha = 0.45 + swell * 0.5;
      ink.fillRect(24 + i * 13.8, 240 - tall / 2, 7, tall);
    }
    ink.globalAlpha = 1;
  }

  #write(text: string, x: number, y: number, size: number, color: string, weight: number, align: CanvasTextAlign = "left"): void {
    this.#ink.font = `${weight} ${size}px ${FONT}`;
    this.#ink.fillStyle = color;
    this.#ink.textAlign = align;
    this.#ink.fillText(text, x, y);
  }
}
