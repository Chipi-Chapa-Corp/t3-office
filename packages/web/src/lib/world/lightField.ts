import * as THREE from "three";
import type { Glow, Quad } from "./plan.ts";

const SIZE = 512;
const DARK_RIM = 8;
const REACH = 8;
const LAMP_HEAD = 0.6;

const FALLOFF = [
  [0, 1],
  [0.3, 0.5],
  [0.65, 0.14],
  [1, 0],
] as const;

const shade = new THREE.Color();

export class LightField {
  readonly texture: THREE.CanvasTexture;
  readonly area = new THREE.Vector4();
  readonly #context: CanvasRenderingContext2D;

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    this.#context = canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.flipY = false;
  }

  paint({ x0, z0, x1, z1 }: Quad, lamps: readonly Glow[], spills: readonly Glow[]): void {
    const context = this.#context;
    const area: Quad = { x0: x0 - REACH, z0: z0 - REACH, x1: x1 + REACH, z1: z1 + REACH };
    const sx = SIZE / (area.x1 - area.x0);
    const sz = SIZE / (area.z1 - area.z0);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "#000";
    context.fillRect(0, 0, SIZE, SIZE);
    context.setTransform(sx, 0, 0, sz, -area.x0 * sx, -area.z0 * sz);
    for (const [blend, glows] of [["lighten", lamps], ["lighter", spills]] as const) {
      context.globalCompositeOperation = blend;
      for (const glow of glows) {
        if (glow.x + glow.radius < area.x0 || glow.x - glow.radius > area.x1 || glow.z + glow.radius < area.z0 || glow.z - glow.radius > area.z1) continue;
        const gradient = context.createRadialGradient(glow.x, glow.z, 0, glow.x, glow.z, glow.radius);
        for (const [stop, level] of FALLOFF) {
          gradient.addColorStop(stop, shade.set(glow.color).multiplyScalar(level * glow.strength).getStyle());
        }
        context.save();
        if (glow.clip) {
          context.beginPath();
          context.rect(glow.clip.x0, glow.clip.z0, glow.clip.x1 - glow.clip.x0, glow.clip.z1 - glow.clip.z0);
          context.clip();
        }
        context.fillStyle = gradient;
        context.fillRect(glow.x - glow.radius, glow.z - glow.radius, glow.radius * 2, glow.radius * 2);
        if (glow.isLamp) {
          context.fillStyle = shade.set(glow.color).getStyle();
          context.beginPath();
          context.arc(glow.x, glow.z, LAMP_HEAD, 0, Math.PI * 2);
          context.fill();
        }
        context.restore();
      }
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = "source-over";
    context.strokeStyle = "#000";
    context.lineWidth = DARK_RIM;
    context.strokeRect(0, 0, SIZE, SIZE);
    this.area.set(area.x0, area.z0, 1 / (area.x1 - area.x0), 1 / (area.z1 - area.z0));
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
