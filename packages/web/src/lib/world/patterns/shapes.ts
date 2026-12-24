export function hash(x: number, y: number): number {
  let mixed = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d);
  mixed = Math.imul(mixed ^ (mixed >>> 12), 0x297a2d39);
  return ((mixed ^ (mixed >>> 15)) >>> 0) / 4294967296;
}

export function fract(x: number): number {
  return x - Math.floor(x);
}

export function smoothstep(from: number, to: number, x: number): number {
  const share = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

export function distance(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

export function box(x: number, y: number, halfWidth: number, halfHeight: number): number {
  return Math.max(Math.abs(x) - halfWidth, Math.abs(y) - halfHeight);
}

export function oval(x: number, y: number, halfWidth: number, halfHeight: number): number {
  return (distance(x / halfWidth, y / halfHeight) - 1) * Math.min(halfWidth, halfHeight);
}

export function covers(edge: number, texel: number): number {
  return Math.min(1, Math.max(0, 0.5 - edge / texel));
}
