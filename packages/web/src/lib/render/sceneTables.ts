import type * as THREE from "three";
import { RowTable } from "./rowTexture.ts";

const PLACES_PER_ROW = 256;
const SURFACES_PER_ROW = 256;
const DRAWS_PER_ROW = 1024;
export const PLACE_FLOATS = 12;
export const SURFACE_TEXELS = 4;
export const SURFACE_FLOATS = SURFACE_TEXELS * 4;

export const TABLES_VERTEX = `
#ifndef GL_ANGLE_multi_draw
#define gl_DrawID _gl_DrawID
uniform int _gl_DrawID;
#endif
uniform highp sampler2D placeTable;
uniform highp sampler2D surfaceTable;
uniform highp usampler2D drawTable;
uniform int firstDraw;
uvec2 readDraw() {
  int draw = firstDraw + gl_DrawID;
  return texelFetch( drawTable, ivec2( draw % ${DRAWS_PER_ROW}, draw / ${DRAWS_PER_ROW} ), 0 ).rg;
}
mat4 readPlace( const in uint index ) {
  ivec2 at = ivec2( int( index % ${PLACES_PER_ROW}u ) * 3, int( index / ${PLACES_PER_ROW}u ) );
  return transpose( mat4(
    texelFetch( placeTable, at, 0 ),
    texelFetch( placeTable, at + ivec2( 1, 0 ), 0 ),
    texelFetch( placeTable, at + ivec2( 2, 0 ), 0 ),
    vec4( 0.0, 0.0, 0.0, 1.0 )
  ) );
}
vec4 readSurface( const in uint index, const in int texel ) {
  return texelFetch( surfaceTable, ivec2( int( index % ${SURFACES_PER_ROW}u ) * ${SURFACE_TEXELS} + texel, int( index / ${SURFACES_PER_ROW}u ) ), 0 );
}`;

class Slots {
  readonly #free: number[] = [];
  #end = 0;

  take(): number {
    return this.#free.pop() ?? this.#end++;
  }

  giveBack(slot: number): void {
    this.#free.push(slot);
  }
}

export class SceneTables {
  readonly places = new RowTable((length) => new Float32Array(length), PLACES_PER_ROW * 3, PLACES_PER_ROW * PLACE_FLOATS);
  readonly surfaces = new RowTable(
    (length) => new Float32Array(length),
    SURFACES_PER_ROW * SURFACE_TEXELS,
    SURFACES_PER_ROW * SURFACE_FLOATS,
  );
  readonly draws = new RowTable((length) => new Uint32Array(length), DRAWS_PER_ROW, DRAWS_PER_ROW * 2);
  readonly uniforms = {
    placeTable: this.places.uniform,
    surfaceTable: this.surfaces.uniform,
    drawTable: this.draws.uniform,
  };
  spheres = new Float32Array(PLACES_PER_ROW * 4);
  shown = new Uint8Array(PLACES_PER_ROW);
  readonly #placeSlots = new Slots();
  readonly #surfaceSlots = new Slots();

  addPlace(): number {
    const slot = this.#placeSlots.take();
    if (this.places.reserve((slot + 1) * PLACE_FLOATS)) {
      const capacity = this.places.length / PLACE_FLOATS;
      const { spheres, shown } = this;
      this.spheres = new Float32Array(capacity * 4);
      this.spheres.set(spheres);
      this.shown = new Uint8Array(capacity);
      this.shown.set(shown);
    }
    this.shown[slot] = 0;
    this.places.data.fill(Number.NaN, slot * PLACE_FLOATS, (slot + 1) * PLACE_FLOATS);
    return slot;
  }

  dropPlace(slot: number): void {
    this.shown[slot] = 0;
    this.#placeSlots.giveBack(slot);
  }

  addSurface(): number {
    const slot = this.#surfaceSlots.take();
    this.surfaces.reserve((slot + 1) * SURFACE_FLOATS);
    return slot;
  }

  dropSurface(slot: number): void {
    this.#surfaceSlots.giveBack(slot);
  }

  paint(slot: number, values: Float32Array): void {
    const start = slot * SURFACE_FLOATS;
    this.surfaces.data.set(values, start);
    this.surfaces.touch(start);
  }

  place(slot: number, m: ArrayLike<number>, { x, y, z }: THREE.Vector3, radius: number): boolean {
    const { data } = this.places;
    const at = slot * PLACE_FLOATS;
    if (
      data[at + 3] === Math.fround(m[12]!) &&
      data[at + 11] === Math.fround(m[14]!) &&
      data[at + 7] === Math.fround(m[13]!) &&
      data[at] === Math.fround(m[0]!) &&
      data[at + 4] === Math.fround(m[1]!) &&
      data[at + 8] === Math.fround(m[2]!) &&
      data[at + 1] === Math.fround(m[4]!) &&
      data[at + 5] === Math.fround(m[5]!) &&
      data[at + 9] === Math.fround(m[6]!) &&
      data[at + 2] === Math.fround(m[8]!) &&
      data[at + 6] === Math.fround(m[9]!) &&
      data[at + 10] === Math.fround(m[10]!)
    ) {
      return false;
    }
    const xx = (data[at] = m[0]!);
    const yx = (data[at + 1] = m[4]!);
    const zx = (data[at + 2] = m[8]!);
    const xy = (data[at + 4] = m[1]!);
    const yy = (data[at + 5] = m[5]!);
    const zy = (data[at + 6] = m[9]!);
    const xz = (data[at + 8] = m[2]!);
    const yz = (data[at + 9] = m[6]!);
    const zz = (data[at + 10] = m[10]!);
    const left = (data[at + 3] = m[12]!);
    const up = (data[at + 7] = m[13]!);
    const front = (data[at + 11] = m[14]!);
    this.places.touch(at);
    const { spheres } = this;
    const sphere = slot * 4;
    spheres[sphere] = xx * x + yx * y + zx * z + left;
    spheres[sphere + 1] = xy * x + yy * y + zy * z + up;
    spheres[sphere + 2] = xz * x + yz * y + zz * z + front;
    spheres[sphere + 3] =
      radius *
      Math.sqrt(Math.max(xx * xx + xy * xy + xz * xz, yx * yx + yy * yy + yz * yz, zx * zx + zy * zy + zz * zz));
    return true;
  }

  dispose(): void {
    this.places.dispose();
    this.surfaces.dispose();
    this.draws.dispose();
  }
}
