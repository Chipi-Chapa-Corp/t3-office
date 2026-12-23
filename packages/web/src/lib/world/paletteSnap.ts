import * as THREE from "three";
import { THEME } from "./theme.ts";

type Lab = readonly [number, number, number];

function toLab(r: number, g: number, b: number): Lab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromLab([L, a, b]: Lab): readonly [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    Math.max(0, Math.min(1, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    Math.max(0, Math.min(1, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    Math.max(0, Math.min(1, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ];
}

const color = new THREE.Color();

function labOf(hex: number): Lab {
  color.set(hex);
  return toLab(color.r, color.g, color.b);
}

function mixLab(a: Lab, b: Lab, t: number): Lab {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export class PaletteSnap {
  readonly #palette: readonly Lab[];
  readonly #dark: Lab;
  readonly #deep: Lab;
  readonly #light: Lab;
  readonly #strength: number;
  readonly #cache = new Map<number, readonly [number, number, number]>();
  readonly #seen = new WeakSet<object>();
  readonly #undo: (() => void)[] = [];

  constructor() {
    this.#palette = THEME.palette.map(labOf);
    this.#dark = labOf(THEME.dark);
    this.#deep = labOf(THEME.deep);
    this.#light = labOf(THEME.light);
    this.#strength = THEME.snap;
  }

  map(r: number, g: number, b: number): readonly [number, number, number] {
    const key = (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
    const hit = this.#cache.get(key);
    if (hit) return hit;
    const lab = toLab(r, g, b);
    const chroma = Math.hypot(lab[1], lab[2]);
    const isSkin = lab[0] > 0.74 && chroma > 0.03 && chroma < 0.1 && lab[1] > 0.014 && lab[2] > lab[1];
    if (isSkin) return [r, g, b];
    let target: Lab;
    if (chroma < 0.045) {
      target = mixLab(this.#deep, this.#light, Math.max(0, Math.min(1, (lab[0] - 0.34) / 0.54)));
    } else {
      let best = this.#palette[0]!;
      let bestDistance = Infinity;
      for (const candidate of this.#palette) {
        const hue = 1 - (candidate[1] * lab[1] + candidate[2] * lab[2]) / Math.max(1e-4, Math.hypot(candidate[1], candidate[2]) * chroma);
        const distance = hue + Math.abs(candidate[0] - lab[0]) * 0.35;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = candidate;
        }
      }
      target = [Math.max(best[0] * 0.55 + lab[0] * 0.45, this.#dark[0]), best[1], best[2]];
    }
    const mixed = mixLab(lab, target, this.#strength);
    const out = fromLab([Math.max(mixed[0], this.#dark[0] * 0.94), mixed[1], mixed[2]]);
    this.#cache.set(key, out);
    return out;
  }

  applyGeometry(geometry: THREE.BufferGeometry): void {
    const attribute = geometry.attributes.color;
    if (!(attribute instanceof THREE.BufferAttribute) || this.#seen.has(geometry)) return;
    this.#seen.add(geometry);
    const next = new Float32Array(attribute.count * 3);
    for (let i = 0; i < attribute.count; i += 1) {
      const c = this.map(attribute.getX(i), attribute.getY(i), attribute.getZ(i));
      next.set(c, i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(next, 3));
    this.#undo.push(() => geometry.setAttribute("color", attribute));
  }

  applyMaterial(material: THREE.MeshStandardMaterial): void {
    if (this.#seen.has(material)) return;
    this.#seen.add(material);
    const { r, g, b } = material.color;
    material.color.setRGB(...this.map(r, g, b));
    this.#undo.push(() => material.color.setRGB(r, g, b));
  }

  restore(): void {
    for (const undo of this.#undo) undo();
  }
}
