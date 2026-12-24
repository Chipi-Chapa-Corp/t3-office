const GOLDEN = 2.399963;
const RAYS = 14;
const STEPS = 6;
const FIRST_STEP = 1.6;
const STEPS_PER_RAY = 5;
const GROUND_OCCLUSION = 0.65;
const SAMPLE_SPACING = 0.7;
const LOCAL_RAYS = Float64Array.from({ length: RAYS * 3 }, (_, i) => {
  const ray = Math.floor(i / 3);
  const flat = Math.sqrt((ray + 0.5) / RAYS);
  return [Math.cos(ray * GOLDEN) * flat, Math.sin(ray * GOLDEN) * flat, Math.sqrt(1 - flat * flat)][i % 3]!;
});

let filled = new Uint8Array(1 << 20);

export class VoxelShade {
  readonly #cell: number;
  readonly #rays = new Float64Array(RAYS * 3);
  #x0 = 0;
  #y0 = 0;
  #z0 = 0;
  #across = 0;
  #layer = 0;
  #facing: readonly [number, number, number] = [0, 0, 0];

  constructor(points: Float64Array, pointCount: number, index: Uint32Array, cornerCount: number, reach: number) {
    this.#cell = reach / STEPS;
    this.#measure(points, pointCount);
    this.#fill(points, index, cornerCount);
  }

  #measure(points: Float64Array, pointCount: number): void {
    let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pointCount * 3; i += 3) {
      const x = points[i]!;
      const y = points[i + 1]!;
      const z = points[i + 2]!;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    const start = (low: number) => Math.floor(low / this.#cell) - STEPS - 1;
    const size = (high: number, from: number) => Math.floor(high / this.#cell) + STEPS + 2 - from;
    this.#x0 = start(x0);
    this.#y0 = start(y0);
    this.#z0 = start(z0);
    this.#across = size(x1, this.#x0);
    this.#layer = this.#across * size(y1, this.#y0);
    const volume = this.#layer * size(z1, this.#z0);
    if (volume > filled.length) filled = new Uint8Array(volume * 2);
    else filled.fill(0, 0, volume);
  }

  #fill(points: Float64Array, index: Uint32Array, cornerCount: number): void {
    const scale = 1 / this.#cell;
    const across = this.#across;
    const layer = this.#layer;
    const cells = filled;
    for (let i = 0; i < cornerCount; i += 3) {
      const p = index[i]! * 3;
      const q = index[i + 1]! * 3;
      const r = index[i + 2]! * 3;
      const px = points[p]! * scale - this.#x0;
      const py = points[p + 1]! * scale - this.#y0;
      const pz = points[p + 2]! * scale - this.#z0;
      const ux = points[q]! * scale - this.#x0 - px;
      const uy = points[q + 1]! * scale - this.#y0 - py;
      const uz = points[q + 2]! * scale - this.#z0 - pz;
      const vx = points[r]! * scale - this.#x0 - px;
      const vy = points[r + 1]! * scale - this.#y0 - py;
      const vz = points[r + 2]! * scale - this.#z0 - pz;
      const steps = Math.max(1, Math.ceil(Math.sqrt(ux * ux + uy * uy + uz * uz) / SAMPLE_SPACING));
      const down = Math.max(1, Math.ceil(Math.sqrt(vx * vx + vy * vy + vz * vz) / SAMPLE_SPACING));
      const alongV = 1 / down;
      for (let u = 0; u <= steps; u += 1) {
        const s = u / steps;
        const last = down * (1 - s);
        const x = px + ux * s;
        const y = py + uy * s;
        const z = pz + uz * s;
        for (let v = 0; v <= last; v += 1) {
          const t = v * alongV;
          cells[((z + vz * t) | 0) * layer + ((y + vy * t) | 0) * across + ((x + vx * t) | 0)] = 1;
        }
      }
    }
  }

  #aim(nx: number, ny: number, nz: number): void {
    const [lastX, lastY, lastZ] = this.#facing;
    if (nx === lastX && ny === lastY && nz === lastZ) return;
    this.#facing = [nx, ny, nz];
    const isSteep = Math.abs(nz) > 0.9;
    let rx = isSteep ? 0 : -ny;
    let ry = isSteep ? -nz : nx;
    let rz = isSteep ? ny : 0;
    const length = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
    rx /= length;
    ry /= length;
    rz /= length;
    const fx = ny * rz - nz * ry;
    const fy = nz * rx - nx * rz;
    const fz = nx * ry - ny * rx;
    for (let at = 0; at < RAYS * 3; at += 3) {
      const i = LOCAL_RAYS[at]!;
      const j = LOCAL_RAYS[at + 1]!;
      const k = LOCAL_RAYS[at + 2]!;
      this.#rays[at] = rx * i + fx * j + nx * k;
      this.#rays[at + 1] = ry * i + fy * j + ny * k;
      this.#rays[at + 2] = rz * i + fz * j + nz * k;
    }
  }

  openness(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    this.#aim(nx, ny, nz);
    const rays = this.#rays;
    const cells = filled;
    const across = this.#across;
    const layer = this.#layer;
    const ground = -this.#z0;
    const px = x / this.#cell - this.#x0;
    const py = y / this.#cell - this.#y0;
    const pz = z / this.#cell - this.#z0;
    let hidden = 0;
    for (let ray = 0; ray < RAYS * 3; ray += 3) {
      const dx = rays[ray]!;
      const dy = rays[ray + 1]!;
      const dz = rays[ray + 2]!;
      let gx = px + dx * FIRST_STEP;
      let gy = py + dy * FIRST_STEP;
      let gz = pz + dz * FIRST_STEP;
      for (let step = 0; step < STEPS_PER_RAY; step += 1) {
        if (gz < ground) {
          hidden += (1 - (FIRST_STEP + step) / STEPS) * GROUND_OCCLUSION;
          break;
        }
        if (cells[(gz | 0) * layer + (gy | 0) * across + (gx | 0)] !== 0) {
          hidden += 1 - (FIRST_STEP + step) / STEPS;
          break;
        }
        gx += dx;
        gy += dy;
        gz += dz;
      }
    }
    return 1 - hidden / RAYS;
  }
}
