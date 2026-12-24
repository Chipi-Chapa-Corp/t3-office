import * as THREE from "three";
import type { GroundPainter, Quad, SurfaceKind } from "./plan.ts";
import { kitUniforms } from "./kitBatch.ts";
import { windUniforms } from "./wind.ts";

export const SURFACE = {
  flat: 0,
  lawn: 1,
  asphalt: 2,
  pavers: 3,
  herringbone: 4,
  gravel: 5,
  oak: 6,
  tile: 7,
  arcade: 8,
  rug: 9,
  deck: 10,
  water: 11,
  soil: 12,
  checker: 13,
  court: 14,
  skate: 15,
} as const satisfies Record<SurfaceKind, number>;

export const surfaceUniforms = { uWet: { value: 0 }, tGlow: { value: new THREE.Texture() }, uGlowArea: { value: new THREE.Vector4() } };

export class SurfaceBuilder implements GroundPainter {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #tone: number[] = [];
  readonly #local: number[] = [];
  readonly #index: number[] = [];
  readonly #color = new THREE.Color();
  readonly #drawOrder: number;

  constructor(drawOrder: number) {
    this.#drawOrder = drawOrder;
  }

  #vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, halfU: number, halfV: number, kind: SurfaceKind): number {
    this.#position.push(x, y, z);
    this.#normal.push(nx, ny, nz);
    this.#tone.push(this.#color.r, this.#color.g, this.#color.b, SURFACE[kind]);
    this.#local.push(u, v, halfU, halfV);
    return this.#position.length / 3 - 1;
  }

  rect(q: Quad, y: number, kind: SurfaceKind, color: number, curb = 0): this {
    this.#color.set(color);
    const cx = (q.x0 + q.x1) / 2;
    const cz = (q.z0 + q.z1) / 2;
    const hw = (q.x1 - q.x0) / 2;
    const hd = (q.z1 - q.z0) / 2;
    const corners = [[-hw, -hd], [-hw, hd], [hw, hd], [hw, -hd]] as const;
    const [a, b, c, d] = corners.map(([u, v]) => this.#vertex(cx + u, y, cz + v, 0, 1, 0, u, v, hw, hd, kind)) as [number, number, number, number];
    this.#index.push(a, b, c, a, c, d);
    if (curb === 0) return this;
    this.#color.multiplyScalar(0.78);
    corners.forEach(([u, v], i) => {
      const [nu, nv] = corners[(i + 1) % 4]!;
      const nx = Math.sign(nu + u);
      const nz = Math.sign(nv + v);
      const ring = [[u, v, y - curb], [nu, nv, y - curb], [nu, nv, y], [u, v, y]] as const;
      const [p, r, s, t] = ring.map(([lu, lv, ly]) => this.#vertex(cx + lu, ly, cz + lv, nx, 0, nz, 0, 0, 1, 1, "flat")) as [number, number, number, number];
      this.#index.push(p, r, s, p, s, t);
    });
    return this;
  }

  disc(x: number, z: number, rx: number, rz: number, y: number, kind: SurfaceKind, color: number, wobble = 0, turn = 0): this {
    this.#color.set(color);
    const center = this.#vertex(x, y, z, 0, 1, 0, 0, 0, rx, rz, kind);
    const steps = 44;
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const r = 1 + wobble * (Math.sin(a * 2 + turn) * 0.6 + Math.sin(a * 3 + turn * 2.3) * 0.4);
      const u = Math.cos(a) * rx * r;
      const v = Math.sin(a) * rz * r;
      const at = this.#vertex(x + u, y, z + v, 0, 1, 0, u / r, v / r, rx, rz, kind);
      if (i > 0) this.#index.push(center, at, at - 1);
    }
    return this;
  }

  path(points: readonly (readonly [number, number])[], width: number, y: number, kind: SurfaceKind, color: number): this {
    this.#color.set(color);
    let length = 0;
    points.forEach(([x, z], i) => {
      const [px, pz] = points[Math.max(0, i - 1)]!;
      const [qx, qz] = points[Math.min(points.length - 1, i + 1)]!;
      const span = Math.hypot(qx - px, qz - pz);
      const nx = -(qz - pz) / span;
      const nz = (qx - px) / span;
      if (i > 0) length += Math.hypot(x - px, z - pz);
      const left = this.#vertex(x + (nx * width) / 2, y, z + (nz * width) / 2, 0, 1, 0, length, -width / 2, 1000, width / 2, kind);
      this.#vertex(x - (nx * width) / 2, y, z - (nz * width) / 2, 0, 1, 0, length, width / 2, 1000, width / 2, kind);
      if (i > 0) this.#index.push(left - 2, left, left - 1, left - 1, left, left + 1);
    });
    return this;
  }

  strip(near: readonly (readonly [number, number])[], far: readonly (readonly [number, number])[], y: number, kind: SurfaceKind, color: number, curb = 0): this {
    this.#color.set(color);
    const rows = near.map(([x, z], i) => {
      const [fx, fz] = far[i]!;
      return [this.#vertex(x, y, z, 0, 1, 0, 0, 0, 1000, 1000, kind), this.#vertex(fx, y, fz, 0, 1, 0, 0, 0, 1000, 1000, kind)] as const;
    });
    for (let i = 1; i < rows.length; i += 1) {
      const [a, b] = rows[i - 1]!;
      const [c, d] = rows[i]!;
      this.#index.push(a, c, b, b, c, d);
    }
    if (curb === 0) return this;
    this.#color.multiplyScalar(0.78);
    for (const [line, side] of [[near, -1], [far, 1]] as const) {
      for (let i = 1; i < line.length; i += 1) {
        const [x0, z0] = line[i - 1]!;
        const [x1, z1] = line[i]!;
        const span = Math.hypot(x1 - x0, z1 - z0);
        const nx = (side * (z1 - z0)) / span;
        const nz = (-side * (x1 - x0)) / span;
        const [a, b, c, d] = ([[x0, z0, y], [x1, z1, y], [x1, z1, y - curb], [x0, z0, y - curb]] as const).map(([x, z, h]) =>
          this.#vertex(x, h, z, nx, 0, nz, 0, 0, 1, 1, "flat"),
        ) as [number, number, number, number];
        if (side === 1) this.#index.push(a, b, c, a, c, d);
        else this.#index.push(a, c, b, a, d, c);
      }
    }
    return this;
  }

  field(q: Quad, cell: number, heightAt: (x: number, z: number) => number, kind: SurfaceKind, color: number): this {
    this.#color.set(color);
    const first = this.#position.length / 3;
    const columns = Math.max(1, Math.round((q.x1 - q.x0) / cell));
    const rows = Math.max(1, Math.round((q.z1 - q.z0) / cell));
    for (let j = 0; j <= rows; j += 1) {
      for (let i = 0; i <= columns; i += 1) {
        const x = q.x0 + ((q.x1 - q.x0) * i) / columns;
        const z = q.z0 + ((q.z1 - q.z0) * j) / rows;
        const e = 0.8;
        const nx = heightAt(x - e, z) - heightAt(x + e, z);
        const nz = heightAt(x, z - e) - heightAt(x, z + e);
        const n = Math.hypot(nx, 2 * e, nz);
        this.#vertex(x, heightAt(x, z), z, nx / n, (2 * e) / n, nz / n, 0, 0, 1000, 1000, kind);
      }
    }
    const row = columns + 1;
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < columns; i += 1) {
        const a = first + j * row + i;
        this.#index.push(a, a + row, a + row + 1, a, a + row + 1, a + 1);
      }
    }
    return this;
  }

  build(): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.#position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.#normal, 3));
    geometry.setAttribute("tone", new THREE.Float32BufferAttribute(this.#tone, 4));
    geometry.setAttribute("local", new THREE.Float32BufferAttribute(this.#local, 4));
    geometry.setIndex(this.#index);
    const mesh = new THREE.Mesh(geometry, surfaceMaterial);
    mesh.renderOrder = this.#drawOrder;
    mesh.receiveShadow = true;
    mesh.userData.sharedMaterial = true;
    return mesh;
  }
}

export const NOISE_GLSL = `
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float softNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 lawnTone(vec2 p) {
  float broad = softNoise(p * 0.11 + 7.0);
  float patchy = softNoise(p * 0.42);
  vec3 fresh = mix(vec3(0.125, 0.36, 0.115), vec3(0.27, 0.52, 0.12), broad);
  return mix(fresh, vec3(0.40, 0.58, 0.17), smoothstep(0.5, 0.95, patchy) * 0.55);
}
`;

const FRAGMENT_HEAD = `
varying vec4 vToneKind;
varying vec4 vLocal;
varying vec3 vSpot;
uniform float uWet;
uniform sampler2D tGlow;
uniform vec4 uGlowArea;
uniform float uNight;
uniform float uWindTime;
uniform vec3 uSkyTone;
${NOISE_GLSL}
vec3 lampAbove(vec2 spot, vec2 slope, float height) { return textureLod(tGlow, (spot + slope * height - uGlowArea.xy) * uGlowArea.zw, 1.0).rgb; }
float seam(float d, float width, float px) { return 1.0 - smoothstep(width - px * 0.5, width + px, d); }
vec4 herring(vec2 p, float L) {
  vec2 i = floor(p); vec2 f = fract(p);
  float k = mod(i.x - i.y, 2.0 * L);
  bool isFlat = k < L;
  float along = isFlat ? k + f.x : (2.0 * L - 1.0 - k) + f.y;
  float across = isFlat ? f.y : f.x;
  vec2 id = isFlat ? vec2(i.x - k, i.y) : vec2(i.x, i.y - (2.0 * L - 1.0 - k)) + 0.5;
  float edge = min(min(along, L - along), min(across, 1.0 - across));
  return vec4(hash21(id * 1.7 + 3.1), edge, along, isFlat ? 0.0 : 1.0);
}
float strokeShape(vec2 p, float seed) {
  float a = seed * 6.283; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
  float pick = fract(seed * 7.31);
  if (pick < 0.34) return abs(length(p) - 0.2) - 0.045;
  if (pick < 0.67) return abs(p.y - 0.1 * sin(p.x * 16.0)) + max(0.0, abs(p.x) - 0.34) - 0.045;
  return max(abs(p.x) * 0.87 + p.y * 0.5, -p.y) - 0.15;
}
`;

const FRAGMENT_COLOR = `
int kind = int(vToneKind.w + 0.5);
vec3 base = vToneKind.rgb;
vec3 tone = base;
vec2 w = vSpot.xz;
vec2 lp = vLocal.xy;
vec2 rim = vLocal.zw - abs(lp);
float inset = min(rim.x, rim.y);
float px = max(length(fwidth(w)) * 0.7, 0.0008);
float far = smoothstep(0.03, 0.12, px);
float shine = 0.0;
vec3 mirrored = vec3(0.0);
if (kind == ${SURFACE.lawn}) {
  tone = lawnTone(w) * (0.84 + 0.3 * softNoise(w * 5.0));
  tone *= mix(0.86 + 0.28 * softNoise(w * vec2(17.0, 9.0)), 1.0, far);
} else if (kind == ${SURFACE.asphalt}) {
  tone *= 0.93 + 0.12 * softNoise(w * 0.7) + mix((hash21(floor(w * 26.0)) - 0.5) * 0.13, 0.0, far);
  shine = 0.4;
} else if (kind == ${SURFACE.pavers}) {
  vec2 p = w / vec2(0.78, 0.52);
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 f = fract(p);
  vec2 e = min(f, 1.0 - f) * vec2(0.78, 0.52);
  float id = hash21(floor(p));
  tone *= 0.9 + 0.16 * id;
    tone *= 1.0 - 0.32 * seam(min(e.x, e.y), 0.018, px);
  shine = 0.35;
} else if (kind == ${SURFACE.herringbone}) {
  vec4 h = herring(w / 0.24, 2.0);
  tone *= 0.8 + 0.34 * h.x;
  tone = mix(tone, vec3(0.72, 0.62, 0.5), step(0.8, h.x) * 0.25);
  tone *= 1.0 - 0.36 * seam(h.y * 0.24, 0.012, px);
  shine = 0.3;
} else if (kind == ${SURFACE.gravel}) {
  float edge = smoothstep(0.0, 0.22, rim.y + (softNoise(w * 3.0) - 0.5) * 0.24);
  vec2 g = w * 7.0; vec2 gi = floor(g); float near = 1.0; float id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = gi + vec2(float(i), float(j)); vec2 o = vec2(hash21(c), hash21(c + 5.3));
    float d = length(c + o - g); if (d < near) { near = d; id = hash21(c + 9.1); }
  }
  tone *= mix(0.84 + 0.26 * id - 0.22 * smoothstep(0.25, 0.7, near), 0.95, far);
  tone = mix(lawnTone(w) * 0.86, tone, edge);
} else if (kind == ${SURFACE.oak}) {
  vec4 h = herring(w / 0.2, 5.0);
  vec2 g = h.w < 0.5 ? w : w.yx;
  float grain = softNoise(g * vec2(3.2, 34.0) + h.x * 40.0);
  tone *= 0.93 + 0.12 * h.x + (grain - 0.5) * 0.13 * (1.0 - far);
    tone *= 1.0 - 0.34 * seam(h.y * 0.2, 0.0065, px);
  float band = step(0.2, inset) * step(inset, 0.3);
  tone = mix(tone, tone * 0.62, band * 0.7);
  tone *= 1.0 - 0.25 * step(inset, 0.012);
  shine = 0.24;
} else if (kind == ${SURFACE.tile}) {
  vec2 p = w / vec2(1.6, 0.8);
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 f = fract(p);
  vec2 e = min(f, 1.0 - f) * vec2(1.6, 0.8);
  float id = hash21(floor(p));
  float vein = abs(softNoise(w * 0.9 + id * 17.0) + 0.5 * softNoise(w * 2.7 + id * 9.0) - 0.75);
  float cloud = softNoise(w * 1.3 + id * 5.0);
  float chip = step(0.86, hash21(floor(w * 34.0))) * (1.0 - far);
  tone *= 0.965 + 0.05 * id + (cloud - 0.5) * 0.05 - chip * 0.1;
  tone *= 1.0 - 0.07 * (1.0 - smoothstep(0.0, 0.05, vein));
  tone *= 1.0 - 0.17 * seam(min(e.x, e.y), 0.006, px) * (1.0 - far * 0.5);
  tone = mix(tone, vec3(0.055, 0.082, 0.145), step(0.16, inset) * step(inset, 0.26));
  shine = 0.55;
} else if (kind == ${SURFACE.arcade}) {
  vec2 p = w / 0.62; vec2 i = floor(p); vec2 f = fract(p) - 0.5;
  float id = hash21(i + 2.0);
  float d = strokeShape(f, id) * 0.62;
  tone = mix(tone, id < 0.16 ? vec3(0.62, 0.36, 0.12) : base * 1.75 + 0.012, (1.0 - smoothstep(-px, px, d)) * 0.62);
  tone = mix(tone, base * 0.6, step(inset, 0.12));
} else if (kind == ${SURFACE.rug}) {
  float rib = abs(fract(w.y * 11.0 + 0.12 * sin(w.x * 40.0)) - 0.5) * 2.0;
  tone *= mix(0.9 + 0.13 * rib + 0.1 * (hash21(floor(w * 48.0)) - 0.5), 0.965, far);
  vec2 lattice = abs(fract((mat2(0.7071, -0.7071, 0.7071, 0.7071) * lp) / 0.92) - 0.5);
  tone = mix(tone, base * 1.22 + 0.01, seam(min(lattice.x, lattice.y) * 0.92, 0.012, px) * 0.5 * step(0.36, inset));
  tone = mix(tone, base * 1.5 + 0.03, step(0.17, inset) * step(inset, 0.21) * 0.8);
  tone *= 1.0 - 0.28 * step(inset, 0.05);
} else if (kind == ${SURFACE.deck}) {
  float board = w.x / 0.27; float id = hash21(vec2(floor(board), floor(w.y / 2.3 + hash21(vec2(floor(board), 1.0)) * 5.0)));
  float grain = softNoise(vec2(w.x * 30.0, w.y * 2.6) + id * 30.0);
  tone *= 0.82 + 0.3 * id + (grain - 0.5) * 0.16 * (1.0 - far);
  float f = fract(board);
  tone *= 1.0 - 0.5 * seam(min(f, 1.0 - f) * 0.27, 0.012, px);
  tone *= 1.0 - 0.3 * step(inset, 0.09);
} else if (kind == ${SURFACE.water}) {
  float shore = length(lp / vLocal.zw);
  vec2 p = w * 1.5 + vec2(uWindTime * 0.18, uWindTime * 0.07);
  float cells = abs(softNoise(p) - softNoise(p.yx * 1.13 + 4.0));
  float caustic = 1.0 - smoothstep(0.0, 0.07, cells);
  tone = mix(vec3(0.03, 0.27, 0.42), vec3(0.13, 0.58, 0.68), smoothstep(0.25, 0.98, shore));
  tone = mix(tone, uSkyTone, 0.22) + caustic * vec3(0.2, 0.3, 0.28) * (0.35 + 0.65 * shore);
  float foam = sin(shore * 60.0 - uWindTime * 1.6) * 0.012;
  tone = mix(tone, vec3(0.86, 0.96, 0.95), smoothstep(0.935, 0.95, shore + foam) * 0.8);
  tone *= mix(vec3(1.0), vec3(0.22, 0.36, 0.56), uNight);
  shine = 0.75;
  vec3 sight = normalize(vSpot - cameraPosition);
  vec2 ripple = vec2(softNoise(p * vec2(2.2, 5.0)), softNoise(p.yx * 2.6 + 7.0));
  vec2 slope = sight.xz / max(-sight.y, 0.12) + (ripple - 0.5) * 0.9;
  vec3 lamps = lampAbove(w, slope, 0.9) + lampAbove(w, slope, 1.8) + lampAbove(w, slope, 2.7);
  mirrored = lamps * lamps * (0.01 + 0.07 * pow(1.0 + sight.y, 2.0)) * (0.3 + 1.6 * smoothstep(0.42, 0.72, ripple.x)) * uNight;
} else if (kind == ${SURFACE.soil}) {
  tone *= 0.8 + 0.3 * softNoise(w * 2.2) + (hash21(floor(w * 14.0)) - 0.5) * 0.14 * (1.0 - far);
  float track = abs(fract(w.x * 0.34) - 0.5);
  tone *= 1.0 - 0.16 * smoothstep(0.1, 0.04, abs(track - 0.24)) * (0.6 + 0.4 * step(0.5, fract(w.y * 4.0)));
  float edge = smoothstep(0.0, 0.7, inset + (softNoise(w * 1.7) - 0.5) * 0.9);
  tone = mix(lawnTone(w) * 0.9, tone, edge);
} else if (kind == ${SURFACE.checker}) {
  vec2 p = floor(w / 0.42);
  tone = mix(base, base * 0.72, mod(p.x + p.y, 2.0));
  vec2 f = fract(w / 0.42);
  tone *= 1.0 - 0.15 * seam(min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 0.42, 0.006, px);
  shine = 0.5;
} else if (kind == ${SURFACE.court}) {
  float line = seam(abs(inset - 0.25), 0.035, px);
  float arc = seam(abs(length(lp - vec2(0.0, -vLocal.w + 0.6)) - 2.6), 0.035, px);
  float key = max(seam(abs(abs(lp.x) - 0.95), 0.035, px) * step(lp.y, -vLocal.w + 3.2), seam(abs(lp.y + vLocal.w - 3.2), 0.035, px) * step(abs(lp.x), 0.98));
  tone = mix(tone, vec3(0.05, 0.42, 0.42), step(abs(lp.x), 0.95) * step(lp.y, -vLocal.w + 3.2));
  tone *= 0.95 + 0.1 * softNoise(w * 1.4);
  tone = mix(tone, vec3(0.95, 0.92, 0.85), max(line, max(arc, key)) * step(0.2, inset));
} else if (kind == ${SURFACE.skate}) {
  vec2 slab = abs(fract(w / 2.4) - 0.5) * 2.4;
  float mottle = softNoise(w * 0.5) * 0.5 + softNoise(w * 2.3) * 0.3 + softNoise(w * 9.0) * 0.2;
  tone *= 0.9 + 0.18 * mottle;
  vec2 q = lp + vec2(0.6 * sin(lp.y * 0.24), 0.0);
  float sweep = length(q - vec2(-3.0, 11.0));
  float band = fract(sweep / 7.6);
  float stripe = floor(sweep / 7.6);
  vec3 paint = mod(stripe, 3.0) < 0.5 ? vec3(0.16, 0.27, 0.30) : mod(stripe, 3.0) < 1.5 ? vec3(0.60, 0.35, 0.16) : vec3(0.30, 0.36, 0.42);
  float worn = smoothstep(0.24, 0.5, softNoise(w * 1.9 + 11.0) * 0.6 + softNoise(w * 6.0) * 0.4);
  float inBand = smoothstep(0.52 - px * 0.13, 0.52 + px * 0.13, band) * (1.0 - smoothstep(0.98 - px * 0.13, 0.98, band));
  tone = mix(tone, paint, inBand * worn * 0.86);
  float outline = 1.0 - smoothstep(0.05, 0.05 + px, abs(band - 0.52) * 7.6);
  tone = mix(tone, vec3(0.78, 0.73, 0.63), outline * worn * 0.8);
  float scuff = smoothstep(0.72, 0.8, softNoise(vec2(w.x * 0.8 + w.y * 2.6, w.y * 0.7 - w.x * 0.3)));
  tone *= 1.0 - 0.12 * scuff;
  tone *= 1.0 - 0.26 * seam(min(slab.x, slab.y), 0.014, px);
  shine = 0.3;
}
float isOutside = step(vSpot.y, -0.05);
float wet = uWet * isOutside * (0.35 + shine);
tone *= 1.0 - wet * 0.42;
float puddle = wet * smoothstep(0.52, 0.66, softNoise(w * 0.55)) * step(0.2, shine);
tone = mix(tone, uSkyTone * 0.9, puddle * 0.55);
diffuseColor.rgb = tone;
`;

export const surfaceMaterial = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
surfaceMaterial.customProgramCacheKey = () => "world-surface";
surfaceMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, surfaceUniforms, windUniforms, { uNight: kitUniforms.uNight, uSkyTone: kitUniforms.uSkyTone });
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec4 tone;\nattribute vec4 local;\nvarying vec4 vToneKind;\nvarying vec4 vLocal;\nvarying vec3 vSpot;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvToneKind = tone;\nvLocal = local;\nvSpot = position;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
    .replace("#include <color_fragment>", FRAGMENT_COLOR)
    .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += mirrored;")
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.42, clamp(shine * 0.45 + wet * 0.5 + puddle, 0.0, 1.0));")
};
