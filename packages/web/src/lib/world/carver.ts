import { MATTE_CODE, type PackedGeometry } from "./kitFormat.ts";
import { advanceOf, STROKES } from "./lettering.ts";
import { raise } from "./mason.ts";
import type { Skin } from "./mesh.ts";
import { seeded } from "./random.ts";
import { GLOW_CODE, PAINT_CODE, type Vec } from "./sculptor.ts";
import type { Coat, Group, ShapeKind, Shapes, Stroke } from "./strokes.ts";

const TAU = Math.PI * 2;
const GLASS_CODE = 100;
const GLASS_SHADES = 90;
const CREASE = 42;
const UNTURNED: Vec = [0, 0, 0];

export interface Finish {
  readonly foot?: number;
  readonly glow?: boolean;
  readonly paint?: boolean;
  readonly glass?: boolean;
  readonly sway?: number;
  readonly smooth?: number;
  readonly turn?: Vec;
  readonly code?: number;
}

export class Carver {
  readonly random: () => number;
  readonly reach: number;
  readonly strokes: Stroke[] = [];
  readonly #groups: Group[];
  #shadow: Carver | null = null;

  constructor(seed: number, reach = 0.7, groups: Group[] = []) {
    this.random = seeded(seed);
    this.reach = reach;
    this.#groups = groups;
  }

  get caster(): Carver {
    this.#shadow ??= new Carver(1, 0, this.#groups);
    return this.#shadow;
  }

  get shadow(): Carver | null {
    return this.#shadow;
  }

  get #group(): Group | null {
    return this.#groups.at(-1) ?? null;
  }

  at(at: Vec, turn: Vec, draw: () => void): void {
    this.#groups.push({ parent: this.#group, at, turn });
    draw();
    this.#groups.pop();
  }

  box(size: Vec, at: Vec, color: number, bevel = 0, finish: Finish & { readonly taper?: number } = {}): void {
    this.#draw("box", { size, at, turn: finish.turn ?? null, bevel, taper: finish.taper ?? 1, coat: this.#coat(color, finish) });
  }

  quad(width: number, height: number, at: Vec, color: number, finish: Finish = {}): void {
    this.#draw("quad", { width, height, at, turn: finish.turn ?? null, coat: this.#coat(color, finish) });
  }

  lathe(profile: readonly (readonly [number, number])[], at: Vec, color: number, sides: number, finish: Finish & { readonly stretch?: Vec } = {}): void {
    this.#draw("lathe", { profile, at, turn: finish.turn ?? null, stretch: finish.stretch ?? null, sides, coat: this.#coat(color, finish) });
  }

  plate(outline: readonly (readonly [number, number])[], height: number, at: Vec, color: number, bevel = 0, finish: Finish = {}): void {
    this.#draw("plate", { outline, height, at, turn: finish.turn ?? null, bevel, coat: this.#coat(color, finish) });
  }

  cylinder(radius: number, height: number, at: Vec, color: number, bevel = 0, sides = 16, finish: Finish = {}): void {
    const b = Math.min(bevel, height * 0.45, radius * 0.9);
    this.lathe([[radius - b, 0], [radius - b * 0.3, b * 0.3], [radius, b], [radius, height - b], [radius - b * 0.3, height - b * 0.3], [radius - b, height]], at, color, sides, finish);
  }

  ball(radius: number, at: Vec, color: number, detail: 1 | 2 | 3 = 2, finish: Finish & { readonly stretch?: Vec; readonly rough?: number } = {}): void {
    const wave = this.random() * 20;
    const rough = finish.rough ?? 0;
    this.#draw("ball", { radius, at, turn: finish.turn ?? null, stretch: finish.stretch ?? null, detail, rough, wave: rough === 0 ? 0 : wave, coat: this.#coat(color, finish) });
  }

  tube(path: readonly Vec[], radius: number, color: number, sides = 8, finish: Finish & { readonly isClosed?: boolean } = {}): void {
    this.#draw("tube", { path, radius, sides, isClosed: finish.isClosed === true, coat: this.#coat(color, finish, sides < 6 ? 95 : 70) });
  }

  ring(radius: number, thickness: number, at: Vec, color: number, segments: number, sides: number, turn: Vec = UNTURNED, arc = TAU): void {
    const isClosed = arc >= TAU;
    const path = Array.from({ length: isClosed ? segments : segments + 1 }, (_, i): Vec => [Math.cos((i / segments) * arc) * radius, Math.sin((i / segments) * arc) * radius, 0]);
    this.at(at, turn, () => this.tube(path, thickness, color, sides, { isClosed }));
  }

  skin(left: readonly Vec[], right: readonly Vec[], center: Vec, color: number, finish: Finish = {}): void {
    this.#draw("skin", { left, right, center, coat: this.#coat(color, finish) });
  }

  leaf(length: number, width: number, at: Vec, turn: Vec, tip: number, base: number, sway: number): void {
    this.#draw("leaf", { length, width, at, turn, coat: this.#coat(tip, { foot: base, sway }, 60) });
  }

  write(text: string, size: number, at: Vec, color: number, turn: Vec, thickness: number, finish: Finish = {}): void {
    const total = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0) - 0.22;
    this.at(at, turn, () => {
      let from = -total / 2;
      for (const letter of text) {
        for (const stroke of STROKES[letter] ?? []) {
          this.tube(stroke.map(([x, z]): Vec => [(from + x) * size, 0, (z - 0.5) * size]), thickness, color, 4, finish);
        }
        from += advanceOf(letter);
      }
    });
  }

  sheet(rows: readonly (readonly Vec[])[], inside: Vec, skinOf: (row: number, column: number) => Skin | null, smooth = CREASE): void {
    const skins = rows.slice(1).map((above, row) => above.slice(1).map((_, column) => {
      const skin = skinOf(row, column);
      return skin && { code: MATTE_CODE, ...skin };
    }));
    this.#draw("sheet", { rows, inside, skins, coat: this.#coat(0, {}, smooth) });
  }

  build(): PackedGeometry {
    return raise(this.strokes, this.reach);
  }

  #draw<K extends ShapeKind>(kind: K, shape: Shapes[K]): void {
    const stroke: { readonly kind: K; readonly shape: Shapes[K]; readonly group: Group | null } = { kind, shape, group: this.#group };
    this.strokes.push(stroke as Stroke);
  }

  #coat(color: number, finish: Finish, crease = CREASE): Coat {
    return { color, foot: finish.foot ?? null, code: this.#codeOf(finish), smooth: finish.smooth ?? crease };
  }

  #codeOf({ glow, paint, glass, sway, code }: Finish): number {
    if (glow) return GLOW_CODE;
    if (paint) return PAINT_CODE;
    if (glass) return GLASS_CODE + Math.floor(this.random() * GLASS_SHADES);
    if (code !== undefined) return code;
    return MATTE_CODE + (sway === undefined ? 0 : Math.round(Math.min(1, sway) * 15));
  }
}
