export const PER_METRE = 512;
const ROUND_INT16 = 0x10000 + 0.5;
const STEEP = 127;

export interface Heading {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn: number;
}

export function packNormal(x: number, y: number, z: number): number {
  return (Math.round(x) & 255) | ((Math.round(y) & 255) << 8) | ((Math.round(z) & 255) << 16);
}

export class Stance {
  static readonly UP = packNormal(0, STEEP, 0);
  static readonly DOWN = packNormal(0, -STEEP, 0);
  front = 0;
  back = 0;
  left = 0;
  right = 0;
  #originX = 0;
  #originZ = 0;
  #x = 0;
  #y = 0;
  #z = 0;
  #turn = 0;
  lean = 0;
  #cos = 1;
  #sin = 0;
  east = 0;
  up = 0;
  south = 0;
  cosine = 0;
  sine = 0;

  settle(originX: number, originZ: number): void {
    this.#originX = originX;
    this.#originZ = originZ;
  }

  stand(x: number, y: number, z: number, turn: number): void {
    this.#move(x - this.#originX, y, z - this.#originZ, turn, Math.cos(turn), Math.sin(turn), 0);
  }

  #move(x: number, y: number, z: number, turn: number, cos: number, sin: number, lean: number): void {
    this.#x = x;
    this.#y = y;
    this.#z = z;
    this.#turn = turn;
    this.lean = lean;
    this.#cos = cos;
    this.#sin = sin;
    this.east = x * PER_METRE + ROUND_INT16;
    this.up = y * PER_METRE + ROUND_INT16;
    this.south = z * PER_METRE + ROUND_INT16;
    this.cosine = cos * PER_METRE;
    this.sine = sin * PER_METRE;
    this.front = this.facing(0, 0, STEEP);
    this.back = this.facing(0, 0, -STEEP);
    this.right = this.facing(STEEP, 0, 0);
    this.left = this.facing(-STEEP, 0, 0);
  }

  facing(x: number, y: number, z: number): number {
    return packNormal(x * this.#cos + z * this.#sin, y, z * this.#cos - x * this.#sin);
  }

  at(x: number, y: number, z: number): Heading {
    const out = z + y * this.lean;
    return {
      x: this.#originX + this.#x + x * this.#cos + out * this.#sin,
      y: this.#y + y,
      z: this.#originZ + this.#z - x * this.#sin + out * this.#cos,
      turn: this.#turn,
    };
  }

  within(x: number, y: number, z: number, turn: number, draw: () => void, lean = this.lean): void {
    const fromX = this.#x;
    const fromY = this.#y;
    const fromZ = this.#z;
    const fromTurn = this.#turn;
    const fromLean = this.lean;
    const cos = this.#cos;
    const sin = this.#sin;
    const out = z + y * fromLean;
    const next = fromTurn + turn;
    this.#move(fromX + x * cos + out * sin, fromY + y, fromZ - x * sin + out * cos, next, Math.cos(next), Math.sin(next), lean);
    draw();
    this.#move(fromX, fromY, fromZ, fromTurn, cos, sin, fromLean);
  }
}
