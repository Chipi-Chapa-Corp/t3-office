import type { Body } from "./body.ts";

const ROUNDS = 8;
const SLOP = 0.0004;
const PUSH_OUT = 0.18;
const FASTEST_PUSH = 0.6;
const BOUNCES_FROM = 0.25;

interface Contact {
  one: Body;
  other: Body | null;
  nx: number;
  ny: number;
  nz: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  grip: number;
  yields: number;
  wanted: number;
  pressed: number;
  rubX: number;
  rubY: number;
  rubZ: number;
}

export class Contacts {
  readonly #list: Contact[] = [];
  #count = 0;

  clear(): void {
    this.#count = 0;
  }

  touch(one: Body, other: Body | null, px: number, py: number, pz: number, nx: number, ny: number, nz: number, depth: number, grip: number, bounce: number, dt: number): number {
    const contact = (this.#list[this.#count] ??= {} as Contact);
    this.#count += 1;
    contact.one = one;
    contact.other = other;
    contact.nx = nx;
    contact.ny = ny;
    contact.nz = nz;
    contact.ax = px - one.x;
    contact.ay = py - one.y;
    contact.az = pz - one.z;
    contact.bx = other ? px - other.x : 0;
    contact.by = other ? py - other.y : 0;
    contact.bz = other ? pz - other.z : 0;
    contact.grip = grip;
    contact.pressed = 0;
    contact.rubX = 0;
    contact.rubY = 0;
    contact.rubZ = 0;
    contact.yields = this.#yieldOf(contact, nx, ny, nz);
    const closing = -this.#speedAlong(contact, nx, ny, nz);
    const outwards = Math.min(FASTEST_PUSH, (Math.max(0, depth - SLOP) * PUSH_OUT) / dt);
    contact.wanted = Math.max(outwards, closing > BOUNCES_FROM ? closing * bounce : 0);
    if (depth < 0) contact.wanted = depth / dt;
    return closing;
  }

  settle(): void {
    for (let round = 0; round < ROUNDS; round += 1) {
      for (let i = 0; i < this.#count; i += 1) this.#press(this.#list[i]!);
    }
  }

  #yieldOf({ one, other, ax, ay, az, bx, by, bz }: Contact, nx: number, ny: number, nz: number): number {
    return one.yieldAlong(ax, ay, az, nx, ny, nz) + (other ? other.yieldAlong(bx, by, bz, nx, ny, nz) : 0);
  }

  #speedAlong(contact: Contact, nx: number, ny: number, nz: number): number {
    const { one, other, ax, ay, az, bx, by, bz } = contact;
    let speed = (one.vx + one.spinY * az - one.spinZ * ay) * nx + (one.vy + one.spinZ * ax - one.spinX * az) * ny + (one.vz + one.spinX * ay - one.spinY * ax) * nz;
    if (other) speed -= (other.vx + other.spinY * bz - other.spinZ * by) * nx + (other.vy + other.spinZ * bx - other.spinX * bz) * ny + (other.vz + other.spinX * by - other.spinY * bx) * nz;
    return speed;
  }

  #press(contact: Contact): void {
    const { nx, ny, nz } = contact;
    const before = contact.pressed;
    contact.pressed = Math.max(0, before + (contact.wanted - this.#speedAlong(contact, nx, ny, nz)) / contact.yields);
    const pressure = contact.pressed - before;
    this.#apply(contact, nx * pressure, ny * pressure, nz * pressure);
    this.#rub(contact);
  }

  #rub(contact: Contact): void {
    const { one, other, ax, ay, az, bx, by, bz, nx, ny, nz } = contact;
    let sx = one.vx + one.spinY * az - one.spinZ * ay;
    let sy = one.vy + one.spinZ * ax - one.spinX * az;
    let sz = one.vz + one.spinX * ay - one.spinY * ax;
    if (other) {
      sx -= other.vx + other.spinY * bz - other.spinZ * by;
      sy -= other.vy + other.spinZ * bx - other.spinX * bz;
      sz -= other.vz + other.spinX * by - other.spinY * bx;
    }
    const into = sx * nx + sy * ny + sz * nz;
    sx -= into * nx;
    sy -= into * ny;
    sz -= into * nz;
    const slip = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (slip < 1e-7) return;
    const impulse = slip / this.#yieldOf(contact, sx / slip, sy / slip, sz / slip);
    let x = contact.rubX - (sx / slip) * impulse;
    let y = contact.rubY - (sy / slip) * impulse;
    let z = contact.rubZ - (sz / slip) * impulse;
    const most = contact.grip * contact.pressed;
    const whole = Math.sqrt(x * x + y * y + z * z);
    if (whole > most) {
      const share = most / whole;
      x *= share;
      y *= share;
      z *= share;
    }
    this.#apply(contact, x - contact.rubX, y - contact.rubY, z - contact.rubZ);
    contact.rubX = x;
    contact.rubY = y;
    contact.rubZ = z;
  }

  #apply({ one, other, ax, ay, az, bx, by, bz }: Contact, x: number, y: number, z: number): void {
    one.push(ax, ay, az, x, y, z);
    if (other) other.push(bx, by, bz, -x, -y, -z);
  }
}
