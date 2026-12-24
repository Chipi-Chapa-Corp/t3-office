import * as THREE from "three";
import { SIGNS } from "./cityPlan.ts";
import type { Building } from "./plan.ts";
import { seeded } from "./random.ts";
import { FACADE, FACADE_COLOR, FACADE_HEAD, type FacadeKind } from "./facadeShader.ts";
import { kitUniforms } from "./kitBatch.ts";

type Point = readonly [number, number, number];
type Plan = readonly [number, number, number, number];

const SIGN_ROW = 64;
const SIGN_WIDTH = 512;
const FLAT: Plan = [1, 1, 0, 0];
const TRIM = 0xe6dccb;
const SLATES = [0x55606f, 0x6b5a55, 0x4d5a5a] as const;
const JOINERY = [0x2f3f5c, 0x3d5a4c, 0x743c38, 0x3a3d45, 0xa8743a, 0x54708a] as const;
const DOOR_ZONE = 3.1;
const STOREY = 2.75;

class Masonry {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #wall: number[] = [];
  readonly #style: number[] = [];
  readonly #plan: number[] = [];
  readonly #index: number[] = [];
  readonly #tint = new THREE.Color();
  #x = 0;
  #y = 0;
  #z = 0;
  #cos = 1;
  #sin = 0;

  stand(x: number, y: number, z: number, rotY: number): void {
    this.#x = x;
    this.#y = y;
    this.#z = z;
    this.#cos = Math.cos(rotY);
    this.#sin = Math.sin(rotY);
  }

  quad(a: Point, b: Point, c: Point, d: Point, kind: FacadeKind, color: number, plan: Plan = FLAT): void {
    const width = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const height = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const n = Math.hypot(nx, ny, nz);
    this.#tint.set(color);
    const first = this.#position.length / 3;
    const corners = [[a, 0, 0], [b, width, 0], [c, width, height], [d, 0, height]] as const;
    for (const [[x, y, z], u, v] of corners) {
      this.#position.push(this.#x + x * this.#cos + z * this.#sin, this.#y + y, this.#z - x * this.#sin + z * this.#cos);
      this.#normal.push((nx * this.#cos + nz * this.#sin) / n, ny / n, (nz * this.#cos - nx * this.#sin) / n);
      this.#wall.push(u, v, width, height);
      this.#style.push(this.#tint.r, this.#tint.g, this.#tint.b, FACADE[kind]);
      this.#plan.push(...plan);
    }
    this.#index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  walls(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, kinds: readonly [FacadeKind, FacadeKind, FacadeKind], color: number, plans: readonly [Plan, Plan, Plan]): void {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], kinds[0], color, plans[0]);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], kinds[1], color, plans[1]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], kinds[1], color, plans[1]);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], kinds[2], color, plans[2]);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, kind: FacadeKind = "plain", top: FacadeKind = kind): void {
    const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    this.walls(x0, x1, z0, z1, y, y + h, [kind, kind, kind], color, [FLAT, FLAT, FLAT]);
    this.quad([x0, y + h, z1], [x1, y + h, z1], [x1, y + h, z0], [x0, y + h, z0], top, color);
    this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], "plain", color);
  }

  tube(x: number, y: number, z: number, h: number, low: number, high: number, sides: number, color: number, isCapped = true): void {
    for (let i = 0; i < sides; i += 1) {
      const a = (i / sides) * Math.PI * 2;
      const b = ((i + 1) / sides) * Math.PI * 2;
      const at = (angle: number, r: number, level: number): Point => [x + Math.sin(angle) * r, level, z + Math.cos(angle) * r];
      this.quad(at(a, low, y), at(b, low, y), at(b, high, y + h), at(a, high, y + h), "plain", color);
      if (isCapped && high > 0.02) this.quad([x, y + h, z], at(a, high, y + h), at(b, high, y + h), [x, y + h, z], "plain", color);
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.#position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.#normal, 3));
    geometry.setAttribute("wall", new THREE.Float32BufferAttribute(this.#wall, 4));
    geometry.setAttribute("style", new THREE.Float32BufferAttribute(this.#style, 4));
    geometry.setAttribute("plan", new THREE.Float32BufferAttribute(this.#plan, 4));
    geometry.setIndex(this.#index);
    return geometry;
  }
}

function paintSigns(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = SIGN_WIDTH;
  canvas.height = SIGN_ROW * SIGNS.length;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  SIGNS.forEach((sign, row) => {
    context.font = `800 ${SIGN_ROW * 0.72}px Georgia, "Times New Roman", serif`;
    context.letterSpacing = "10px";
    context.fillText(sign, SIGN_WIDTH / 2, SIGN_ROW * (row + 0.54), SIGN_WIDTH * 0.86);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

const facadeMaterial = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0, side: THREE.DoubleSide });
const signs = { value: null as THREE.Texture | null };
facadeMaterial.defines = { ...facadeMaterial.defines, FACADE_PEEK: 1 };
facadeMaterial.customProgramCacheKey = () => "world-facade";
facadeMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, kitUniforms, { uSigns: signs });
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec4 wall;\nattribute vec4 style;\nattribute vec4 plan;\nvarying vec4 vWall;\nvarying vec4 vStyle;\nvarying vec4 vPlan;\nvarying vec3 vSpot;\nvarying vec3 vFace;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWall = wall;\nvStyle = style;\nvPlan = plan;\nvSpot = position;\nvFace = normal;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${FACADE_HEAD}`)
    .replace("#include <color_fragment>", FACADE_COLOR)
    .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow;");
};
const casterMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

function cornice(m: Masonry, w: number, d: number, y: number, color: number, scale = 1): void {
  m.box(0, y - 0.34 * scale, -d / 2, w + 0.16, 0.14 * scale, d + 0.16, color);
  m.box(0, y - 0.2 * scale, -d / 2, w + 0.44 * scale, 0.2 * scale, d + 0.44 * scale, color);
}

function chimney(m: Masonry, x: number, y: number, z: number, h: number, color: number): void {
  m.box(x, y, z, 0.62, h, 0.5, color, "brick");
  m.box(x, y + h, z, 0.76, 0.1, 0.64, TRIM);
  m.tube(x - 0.14, y + h + 0.1, z, 0.26, 0.09, 0.08, 6, 0xb0705a);
  m.tube(x + 0.14, y + h + 0.1, z, 0.26, 0.09, 0.08, 6, 0xb0705a);
}

function flatRoof(m: Masonry, b: Building, y: number, rnd: () => number, color: number): void {
  const { w, d } = b;
  const rim = 0.46;
  m.quad([-w / 2, y, 0], [w / 2, y, 0], [w / 2, y, -d], [-w / 2, y, -d], "gravel", 0x9b968d, [1, 1, 0, rnd()]);
  m.box(0, y, -0.12, w, rim, 0.24, color);
  m.box(0, y, -d + 0.12, w, rim, 0.24, color);
  m.box(-w / 2 + 0.12, y, -d / 2, 0.24, rim, d, color);
  m.box(w / 2 - 0.12, y, -d / 2, 0.24, rim, d, color);
  const pick = rnd();
  if (pick < 0.36) {
    m.box(0, y, -d / 2, w - 1.5, 0.12, d - 1.7, 0x6f8a4a, "plain", "turf");
    m.box(-w * 0.2, y + 0.12, -d * 0.6, 1.5, 0.4, 0.5, 0x8c684e);
    m.box(w * 0.18, y + 0.12, -d * 0.42, 0.5, 0.4, 1.4, 0x8c684e);
    for (const x of [-0.9, 0.9]) for (const z of [-0.8, 0.8]) m.box(x + w * 0.1, y, -d / 2 + z, 0.1, 2.1, 0.1, 0x7a5c44);
    for (let i = 0; i < 6; i += 1) m.box(w * 0.1, y + 2.1, -d / 2 - 1 + i * 0.4, 2.2, 0.08, 0.1, 0x7a5c44);
  } else if (pick < 0.62) {
    const x = w * 0.22;
    const z = -d * 0.62;
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) m.box(x + dx, y, z + dz, 0.09, 1.3, 0.09, 0x4a4d55);
    m.tube(x, y + 1.3, z, 1.5, 0.92, 0.88, 14, 0x9c7354);
    m.tube(x, y + 2.8, z, 0.6, 1, 0.02, 14, 0x55606f);
  } else {
    m.box(-w * 0.22, y, -d * 0.6, 1.8, 1.9, 1.5, color, "stucco", "gravel");
    m.box(w * 0.2, y + 0.1, -d * 0.45, 1.1, 0.7, 0.8, 0xc6c4be);
    m.tube(w * 0.2, y + 0.8, -d * 0.45, 0.06, 0.3, 0.3, 12, 0x6c6f75);
    m.box(w * 0.2, y + 0.1, -d * 0.7, 1.1, 0.7, 0.8, 0xc6c4be);
  }
}

function mansard(m: Masonry, b: Building, y: number, rnd: () => number, columns: number): void {
  const { w, d } = b;
  const slate = SLATES[Math.floor(rnd() * SLATES.length)]!;
  const h = 1.9;
  const lean = 0.72;
  const [x0, x1, i0, i1] = [-w / 2 - 0.05, w / 2 + 0.05, -w / 2 + lean, w / 2 - lean];
  const plan: Plan = [1, 1, 0, rnd()];
  m.quad([x0, y, 0.05], [x1, y, 0.05], [i1, y + h, -lean], [i0, y + h, -lean], "slate", slate, plan);
  m.quad([x1, y, 0.05], [x1, y, -d - 0.05], [i1, y + h, -d + lean], [i1, y + h, -lean], "slate", slate, plan);
  m.quad([x0, y, -d - 0.05], [x0, y, 0.05], [i0, y + h, -lean], [i0, y + h, -d + lean], "slate", slate, plan);
  m.quad([x1, y, -d - 0.05], [x0, y, -d - 0.05], [i0, y + h, -d + lean], [i1, y + h, -d + lean], "slate", slate, plan);
  m.box(0, y + h - 0.04, -d / 2, w - lean * 2 + 0.2, 0.14, d - lean * 2 + 0.2, TRIM, "plain", "gravel");
  const bay = w / columns;
  for (let i = 0; i < columns; i += 1) {
    const x = (i + 0.5) * bay - w / 2;
    m.walls(x - 0.52, x + 0.52, -0.95, -0.08, y + 0.12, y + 1.42, ["stucco", "plain", "plain"], TRIM, [[1.04, 1.3, 0, 0.1], FLAT, FLAT]);
    m.quad([x - 0.66, y + 1.4, 0.02], [x, y + 1.86, 0.02], [x, y + 1.86, -1.1], [x - 0.66, y + 1.4, -1.1], "slate", slate, plan);
    m.quad([x, y + 1.86, 0.02], [x + 0.66, y + 1.4, 0.02], [x + 0.66, y + 1.4, -1.1], [x, y + 1.86, -1.1], "slate", slate, plan);
    m.quad([x - 0.6, y + 1.4, -0.04], [x + 0.6, y + 1.4, -0.04], [x, y + 1.82, -0.04], [x, y + 1.82, -0.04], "plain", TRIM);
  }
  chimney(m, -w / 2 + 0.7, y + 0.9, -d * 0.62, 1.9, 0x9b6a56);
  if (rnd() < 0.6) chimney(m, w / 2 - 0.7, y + 0.9, -d * 0.4, 1.9, 0x9b6a56);
}

function gable(m: Masonry, b: Building, y: number, rnd: () => number, wall: FacadeKind): void {
  const { w, d } = b;
  const h = w * 0.46;
  const over = 0.34;
  const tile = rnd() < 0.5 ? 0x9a5f4a : SLATES[Math.floor(rnd() * SLATES.length)]!;
  const plan: Plan = [1, 1, 0, rnd()];
  const drop = (over * h) / (w / 2);
  m.quad([-w / 2 - over, y - drop, over], [0, y + h, over], [0, y + h, -d - over], [-w / 2 - over, y - drop, -d - over], "slate", tile, plan);
  m.quad([0, y + h, over], [w / 2 + over, y - drop, over], [w / 2 + over, y - drop, -d - over], [0, y + h, -d - over], "slate", tile, plan);
  m.quad([-w / 2, y, 0], [w / 2, y, 0], [0, y + h, 0], [0, y + h, 0], wall === "brick" ? "stucco" : wall, b.color, [99, 9, 1, 0]);
  m.quad([w / 2, y, -d], [-w / 2, y, -d], [0, y + h, -d], [0, y + h, -d], "plain", b.color);
  m.walls(-0.42, 0.42, -0.2, 0.06, y + h * 0.18, y + h * 0.18 + 1.05, ["stucco", "plain", "plain"], TRIM, [[0.84, 1.05, 0, 0.2], FLAT, FLAT]);
  for (const side of [-1, 1]) {
    m.quad([side * (w / 2 + over), y - drop - 0.16, over + 0.02], [0, y + h - 0.16, over + 0.02], [0, y + h + 0.05, over + 0.02], [side * (w / 2 + over), y - drop + 0.05, over + 0.02], "plain", TRIM);
  }
  chimney(m, w * 0.24, y + h * 0.36, -d * 0.6, h * 0.5 + 0.7, 0x9b6a56);
}

function balcony(m: Masonry, x: number, y: number, w: number, rnd: () => number): void {
  m.box(x, y - 0.12, 0.34, w, 0.12, 0.72, TRIM);
  const rail = 0x2f3643;
  m.quad([x - w / 2, y, 0.68], [x + w / 2, y, 0.68], [x + w / 2, y + 0.78, 0.68], [x - w / 2, y + 0.78, 0.68], "rail", rail);
  m.quad([x + w / 2, y, 0.68], [x + w / 2, y, 0], [x + w / 2, y + 0.78, 0], [x + w / 2, y + 0.78, 0.68], "rail", rail);
  m.quad([x - w / 2, y, 0], [x - w / 2, y, 0.68], [x - w / 2, y + 0.78, 0.68], [x - w / 2, y + 0.78, 0], "rail", rail);
  if (rnd() < 0.6) m.box(x - w * 0.24, y, 0.5, w * 0.4, 0.34, 0.24, 0x6f8a4a, "turf");
}

function awning(m: Masonry, w: number, y: number, color: number): void {
  const [x0, x1] = [-w / 2 + 0.2, w / 2 - 0.2];
  m.quad([x0, y - 0.32, 1.1], [x1, y - 0.32, 1.1], [x1, y, 0.03], [x0, y, 0.03], "awning", color);
  m.quad([x0, y - 0.5, 1.1], [x1, y - 0.5, 1.1], [x1, y - 0.32, 1.1], [x0, y - 0.32, 1.1], "awning", color, [1, 1, 0, 0]);
}

function signBand(m: Masonry, sign: number, x: number, y: number, w: number, h: number, z: number, color: number): void {
  const row = 1 / SIGNS.length;
  m.box(x, y, z - 0.07, w, h, 0.14, color);
  m.quad([x - w / 2, y, z + 0.012], [x + w / 2, y, z + 0.012], [x + w / 2, y + h, z + 0.012], [x - w / 2, y + h, z + 0.012], "sign", color, [1 - (sign + 1) * row, row, 0, 0]);
}

function raiseShop(m: Masonry, b: Building): void {
  const rnd = seeded(b.seed);
  const { w, d, floors, color, wall } = b;
  const joinery = JOINERY[Math.floor(rnd() * JOINERY.length)]!;
  const columns = Math.max(2, Math.round(w / 1.9));
  const top = DOOR_ZONE + (floors - 1) * STOREY;
  const seed = rnd();
  const isShop = b.sign >= 0;
  const front: Plan = [w / columns, STOREY, 0, seed];
  const side: Plan = [2.4, STOREY, 0.45, rnd()];
  m.walls(-w / 2, w / 2, -d, 0, 0, DOOR_ZONE, [isShop ? "shop" : "porch", "stone", "plain"], isShop ? joinery : 0xb9ae9c, [[isShop ? 2.1 : 1.9, isShop ? 0 : 1, 0, seed], [99, 9, 1, 0], FLAT]);
  m.walls(-w / 2, w / 2, -d, 0, DOOR_ZONE, top, [wall, wall, wall], color, [front, side, side]);
  m.box(0, DOOR_ZONE - 0.1, 0.02, w + 0.1, 0.2, 0.26, TRIM);
  if (isShop) {
    signBand(m, b.sign, 0, DOOR_ZONE - 0.66, w - 0.5, 0.54, 0.16, joinery);
    if (rnd() < 0.7) awning(m, w, DOOR_ZONE - 0.68, joinery);
  } else {
    m.box(0, 0, 0.25, 1.6, 0.26, 0.7, 0xb9ae9c);
  }
  if (floors > 1) {
    const bay = w / columns;
    if (floors > 2 && rnd() < 0.42) {
      const x = (Math.floor(rnd() * columns) + 0.5) * bay - w / 2;
      const [x0, x1] = [x - bay * 0.46, x + bay * 0.46];
      m.walls(x0, x1, 0, 0.62, DOOR_ZONE + 0.15, top - 0.5, [wall, "stucco", "plain"], color, [[bay * 0.92, STOREY, 0, seed], [99, 9, 1, 0], FLAT]);
      m.box(x, DOOR_ZONE + 0.02, 0.31, bay * 0.98, 0.15, 0.72, TRIM);
      m.box(x, top - 0.5, 0.31, bay * 1.02, 0.16, 0.76, TRIM);
    } else {
      for (let floor = 1; floor < floors; floor += 1) {
        for (let i = 0; i < columns; i += 1) {
          if (rnd() < b.balconies) balcony(m, (i + 0.5) * bay - w / 2, DOOR_ZONE + (floor - 1) * STOREY + 0.32, bay * 0.86, rnd);
        }
      }
    }
  }
  if (b.roof === "gable") gable(m, b, top, rnd, wall);
  else {
    cornice(m, w, d, top, TRIM);
    if (b.roof === "mansard") mansard(m, b, top, rnd, columns);
    else flatRoof(m, b, top, rnd, wall === "brick" ? TRIM : color);
  }
}

function raiseCivic(m: Masonry, b: Building): void {
  const { w, d, color } = b;
  const rnd = seeded(b.seed);
  const h = 7;
  m.box(0, 0, -d / 2 + 0.9, w + 0.8, 0.5, d + 2.6, 0xb9ae9c, "stone", "plain");
  for (let i = 0; i < 3; i += 1) m.box(0, 0, 2.3 + i * 0.32, w * 0.6, 0.42 - i * 0.1, 0.34, 0xc4baa8);
  m.walls(-w / 2, w / 2, -d, 0, 0.5, 0.5 + h, ["stone", "stone", "plain"], color, [[w / 5, h / 2, 0, 0.1], [2.6, h / 2, 0.2, 0.1], FLAT]);
  for (let i = 0; i < 6; i += 1) {
    const x = -w * 0.27 + (i / 5) * w * 0.54;
    m.box(x, 0.5, 1.5, 0.72, 0.2, 0.72, TRIM);
    m.tube(x, 0.7, 1.5, h - 1.6, 0.29, 0.24, 10, TRIM, false);
    m.box(x, h - 0.9, 1.5, 0.68, 0.24, 0.68, TRIM);
  }
  m.box(0, h - 0.66, 0.85, w * 0.62, 0.5, 2.1, TRIM);
  const [x, y] = [w * 0.33, h - 0.16];
  m.quad([-x, y, 1.96], [x, y, 1.96], [0, y + 1.7, 1.96], [0, y + 1.7, 1.96], "plain", 0xd8cdb8);
  m.quad([-x - 0.2, y, 2.1], [0, y + 1.86, 2.1], [0, y + 1.86, -0.6], [-x - 0.2, y, -0.6], "slate", 0x55606f, [1, 1, 0, 0.3]);
  m.quad([0, y + 1.86, 2.1], [x + 0.2, y, 2.1], [x + 0.2, y, -0.6], [0, y + 1.86, -0.6], "slate", 0x55606f, [1, 1, 0, 0.3]);
  cornice(m, w, d, 0.5 + h, TRIM, 1.2);
  mansard(m, b, 0.5 + h, rnd, 5);
  const z = -d * 0.45;
  const base = h + 2.2;
  m.walls(-1.35, 1.35, z - 1.35, z + 1.35, base, base + 4.2, ["stone", "stone", "stone"], color, [[99, 9, 1, 0], [99, 9, 1, 0], [99, 9, 1, 0]]);
  for (const [rx, rz] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
    const at = (u: number, v: number): Point => [rx * 1.4 + rz * u, base + 2.7 + v, z + rz * 1.4 - rx * u];
    m.quad(at(-0.95, -0.95), at(0.95, -0.95), at(0.95, 0.95), at(-0.95, 0.95), "clock", 0xffffff);
  }
  m.box(0, base + 4.2, z, 3.1, 0.24, 3.1, TRIM);
  const peak: Point = [0, base + 7.4, z];
  for (const [a, c] of [[[-1.4, 1.4], [1.4, 1.4]], [[1.4, 1.4], [1.4, -1.4]], [[1.4, -1.4], [-1.4, -1.4]], [[-1.4, -1.4], [-1.4, 1.4]]] as const) {
    m.quad([a[0], base + 4.44, z + a[1]], [c[0], base + 4.44, z + c[1]], peak, peak, "slate", 0x4d5a5a, [1, 1, 0, 0.6]);
  }
  m.tube(0, base + 7.3, z, 0.9, 0.05, 0.01, 5, 0xc09a4e);
}

function raiseCinema(m: Masonry, b: Building): void {
  const { w, d, color } = b;
  const h = 8.4;
  const joinery = 0x743c38;
  m.walls(-w / 2, w / 2, -d, 0, 0, DOOR_ZONE, ["shop", "stone", "plain"], joinery, [[1.7, 0, 0, 0.42], [99, 9, 1, 0], FLAT]);
  m.walls(-w / 2, w / 2, -d, 0, DOOR_ZONE, h, ["stucco", "stucco", "plain"], color, [[99, 9, 1, 0], [99, 9, 1, 0], FLAT]);
  for (const x of [-w * 0.36, -w * 0.24, w * 0.24, w * 0.36]) m.box(x, DOOR_ZONE, 0.1, 0.34, h - DOOR_ZONE + 0.5, 0.3, TRIM);
  m.box(0, DOOR_ZONE - 0.2, 0.9, w * 0.86, 0.78, 1.8, 0x3a3d45);
  signBand(m, b.sign, 0, DOOR_ZONE - 0.12, w * 0.84, 0.62, 1.86, joinery);
  for (let i = 0; i < 16; i += 1) m.box(-w * 0.41 + (i / 15) * w * 0.82, DOOR_ZONE - 0.27, 1.82, 0.1, 0.08, 0.1, 0xffc878, "lamp");
  m.walls(-0.62, 0.62, 0, 1.1, DOOR_ZONE + 0.6, h + 1.5, ["plain", "plain", "plain"], joinery, [FLAT, FLAT, FLAT]);
  m.box(0, h + 1.5, 0.55, 1.4, 0.16, 1.24, TRIM);
  const row = 1 / SIGNS.length;
  for (const side of [-1, 1]) {
    const x = side * 0.64;
    const [low, high] = [DOOR_ZONE + 0.9, h + 1.2];
    const near: Point = [x, side > 0 ? high : low, 0.95];
    m.quad(near, [x, side > 0 ? low : high, 0.95], [x, side > 0 ? low : high, 0.15], [x, side > 0 ? high : low, 0.15], "sign", joinery, [1 - (b.sign + 1) * row, row, 0, 0]);
  }
  cornice(m, w, d, h, TRIM);
  flatRoof(m, b, h, seeded(b.seed), TRIM);
}

function raiseTower(m: Masonry, b: Building, groundY: number): void {
  const rnd = seeded(b.seed);
  const { w, d, floors, color } = b;
  const isGlass = b.wall === "curtain";
  let y = 0;
  let [tw, td] = [w, d];
  const tiers = floors > 9 ? 3 : 2;
  for (let tier = 0; tier < tiers; tier += 1) {
    const share = tier === 0 ? 0.56 : tier === 1 ? 0.3 : 0.18;
    const h = Math.max(2, Math.round(floors * share)) * STOREY;
    const plan: Plan = isGlass ? [1.35, STOREY, 0, rnd()] : [1.9, STOREY, 0, rnd()];
    const inset = (d - td) / 2;
    m.stand(b.x - Math.sin(b.rotY) * inset, groundY, b.z - Math.cos(b.rotY) * inset, b.rotY);
    m.walls(-tw / 2, tw / 2, -td, 0, y, y + h, [b.wall, b.wall, b.wall], color, [plan, plan, plan]);
    y += h;
    m.box(0, y - 0.1, -td / 2, tw + 0.24, 0.42, td + 0.24, isGlass ? 0xb9bcc0 : TRIM, "plain", "gravel");
    tw -= 1.7;
    td -= 1.7;
  }
  m.box(0, y + 0.3, -td / 2 - 0.4, tw * 0.5, 1.5, td * 0.4, 0xa9a59d);
  m.tube(tw * 0.2, y + 0.3, -td * 0.5, 5.2, 0.09, 0.02, 5, 0x8a8d93);
}

function raiseFar(m: Masonry, b: Building): void {
  const h = b.floors * STOREY;
  const plan: Plan = [b.wall === "curtain" ? 1.6 : 2.1, STOREY, 0, b.seed * 0.00013];
  m.walls(-b.w / 2, b.w / 2, -b.d, 0, 0, h, [b.wall, b.wall, b.wall], b.color, [plan, plan, plan]);
  m.box(0, h - 0.1, -b.d / 2, b.w + 0.2, 0.5, b.d + 0.2, TRIM, "plain", "gravel");
}

function raiseMural(m: Masonry, b: Building): void {
  m.walls(-b.w / 2, b.w / 2, -b.d, 0, 0, 2.3, ["mural", "plain", "brick"], b.color, [FLAT, FLAT, [99, 9, 1, 0]]);
  m.box(0, 2.3, -b.d / 2, b.w + 0.1, 0.1, b.d + 0.12, TRIM);
}

export interface Architecture {
  readonly root: THREE.Group;
  dispose(): void;
}

export function heightOf({ kind, floors, roof }: Building): number {
  if (kind === "mural") return 2.4;
  if (kind === "tower" || kind === "far") return (floors + 1) * STOREY;
  if (kind === "civic" || kind === "cinema") return 8.4;
  return DOOR_ZONE + (floors - 1) * STOREY + (roof === "flat" ? 0.4 : 1.9);
}

export function raiseBuildings(buildings: readonly Building[], groundY: number): Architecture {
  signs.value ??= paintSigns();
  const m = new Masonry();
  const shadow = new Masonry();
  for (const b of buildings) {
    m.stand(b.x, groundY, b.z, b.rotY);
    if (b.kind === "civic") raiseCivic(m, b);
    else if (b.kind === "cinema") raiseCinema(m, b);
    else if (b.kind === "tower") raiseTower(m, b, groundY);
    else if (b.kind === "far") raiseFar(m, b);
    else if (b.kind === "mural") raiseMural(m, b);
    else raiseShop(m, b);
    if (b.kind === "tower" || b.kind === "far") continue;
    shadow.stand(b.x, groundY, b.z, b.rotY);
    shadow.box(0, 0, -b.d / 2, b.w - (b.kind === "mural" || b.roof === "flat" ? 0 : 0.9), heightOf(b), b.d, 0);
  }
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(m.build(), facadeMaterial);
  mesh.receiveShadow = true;
  const caster = new THREE.Mesh(shadow.build(), casterMaterial);
  caster.castShadow = true;
  for (const part of [mesh, caster]) {
    part.userData.sharedMaterial = true;
    root.add(part);
  }
  return {
    root,
    dispose() {
      mesh.geometry.dispose();
      caster.geometry.dispose();
    },
  };
}
