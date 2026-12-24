const GOLDEN = 2.399963;
const RAYS = 14;
const STEPS = 6;
const OPEN_ENOUGH = 1.1;
const FIRST_STEP = 1.6;
const STEPS_PER_RAY = 5;
const GROUND_OCCLUSION = 0.65;
const SAMPLE_SPACING = 0.95;
const GLANCE = 1.5;
const GLANCES = [1.6, 3.4] as const;
const LOCAL_RAYS = Float64Array.from({ length: RAYS * 3 }, (_, i) => {
  const ray = Math.floor(i / 3);
  const flat = Math.sqrt((ray + 0.5) / RAYS);
  return [Math.cos(ray * GOLDEN) * flat, Math.sin(ray * GOLDEN) * flat, Math.sqrt(1 - flat * flat)][i % 3]!;
});

const TILTS = 6;
const TILT_COUNT = TILTS * 2 + 1;
const FAN = RAYS * 3;
const fans = new Float64Array(TILT_COUNT ** 3 * FAN);
const isFanned = new Uint8Array(TILT_COUNT ** 3);

let filled = new Uint8Array(1 << 20);

function fanFor(facingX: number, facingY: number, facingZ: number): number {
  const tiltX = Math.round(facingX * TILTS);
  const tiltY = Math.round(facingY * TILTS);
  const tiltZ = Math.round(facingZ * TILTS);
  const tilt = ((tiltX + TILTS) * TILT_COUNT + tiltY + TILTS) * TILT_COUNT + tiltZ + TILTS;
  if (isFanned[tilt] === 0) {
    isFanned[tilt] = 1;
    layFan(tilt * FAN, tiltX, tiltY, tiltZ);
  }
  return tilt * FAN;
}

function layFan(fan: number, tiltX: number, tiltY: number, tiltZ: number): void {
  const tilt = Math.hypot(tiltX, tiltY, tiltZ);
  const [nx, ny, nz] = [tiltX / tilt, tiltY / tilt, tiltZ / tilt];
  const isSteep = Math.abs(nz) > 0.9;
  const [ax, ay, az] = isSteep ? [0, -nz, ny] : [-ny, nx, 0];
  const across = Math.hypot(ax, ay, az);
  const [rx, ry, rz] = [ax / across, ay / across, az / across];
  const [fx, fy, fz] = [ny * rz - nz * ry, nz * rx - nx * rz, nx * ry - ny * rx];
  for (let at = 0; at < FAN; at += 3) {
    const [i, j, k] = [LOCAL_RAYS[at]!, LOCAL_RAYS[at + 1]!, LOCAL_RAYS[at + 2]!];
    fans[fan + at] = rx * i + fx * j + nx * k;
    fans[fan + at + 1] = ry * i + fy * j + ny * k;
    fans[fan + at + 2] = rz * i + fz * j + nz * k;
  }
}

export class VoxelShade {
  readonly cell: number;
  #x0 = 0;
  #y0 = 0;
  #z0 = 0;
  #across = 0;
  #layer = 0;

  constructor(points: Float64Array, pointCount: number, index: Uint32Array, cornerCount: number, twinCornerCount: number, reach: number) {
    this.cell = reach / STEPS;
    this.#measure(points, pointCount, twinCornerCount > 0);
    this.#fill(points, index, cornerCount - twinCornerCount, twinCornerCount);
  }

  #measure(points: Float64Array, pointCount: number, isTwinned: boolean): void {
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
    if (isTwinned) {
      x1 = Math.max(x1, -x0);
      x0 = -x1;
    }
    const start = (low: number) => Math.floor(low / this.cell) - STEPS - 1;
    const size = (high: number, from: number) => Math.floor(high / this.cell) + STEPS + 2 - from;
    this.#x0 = start(x0);
    this.#y0 = start(y0);
    this.#z0 = start(z0);
    this.#across = size(x1, this.#x0);
    this.#layer = this.#across * size(y1, this.#y0);
    const volume = this.#layer * size(z1, this.#z0);
    if (volume > filled.length) filled = new Uint8Array(volume * 2);
    else filled.fill(0, 0, volume);
  }

  #fill(points: Float64Array, index: Uint32Array, cornerCount: number, twinnedCount: number): void {
    const scale = 1 / this.cell;
    const across = this.#across;
    const layer = this.#layer;
    const cells = filled;
    const twin = -1 - 2 * this.#x0;
    for (let i = 0; i < cornerCount; i += 3) {
      const isTwinned = i >= cornerCount - twinnedCount;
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
          const row = ((z + vz * t) | 0) * layer + ((y + vy * t) | 0) * across;
          const cell = (x + vx * t) | 0;
          cells[row + cell] = 1;
          if (isTwinned) cells[row + twin - cell] = 1;
        }
      }
    }
  }

  isCrowded(spot: Float64Array, facing: Float64Array, a: number, b: number, c: number): boolean {
    const [p, q, r] = [a * 3, b * 3, c * 3];
    const [nx, ny, nz] = [facing[p]!, facing[p + 1]!, facing[p + 2]!];
    if (nz < 0.5 && Math.min(spot[p + 2]!, spot[q + 2]!, spot[r + 2]!) < this.cell * (STEPS - 1)) return true;
    const cells = filled;
    const [across, layer] = [this.#across, this.#layer];
    const scale = 1 / this.cell;
    const [ax, ay, az] = [spot[p]! * scale - this.#x0, spot[p + 1]! * scale - this.#y0, spot[p + 2]! * scale - this.#z0];
    const [ux, uy, uz] = [spot[q]! * scale - this.#x0 - ax, spot[q + 1]! * scale - this.#y0 - ay, spot[q + 2]! * scale - this.#z0 - az];
    const [vx, vy, vz] = [spot[r]! * scale - this.#x0 - ax, spot[r + 1]! * scale - this.#y0 - ay, spot[r + 2]! * scale - this.#z0 - az];
    const along = Math.max(1, Math.ceil(Math.sqrt(ux * ux + uy * uy + uz * uz) / GLANCE));
    const down = Math.max(1, Math.ceil(Math.sqrt(vx * vx + vy * vy + vz * vz) / GLANCE));
    for (const height of GLANCES) {
      const [px, py, pz] = [ax + nx * height, ay + ny * height, az + nz * height];
      for (let u = 0; u <= along; u += 1) {
        const s = u / along;
        const [x, y, z] = [px + ux * s, py + uy * s, pz + uz * s];
        for (let v = 0; v <= down * (1 - s); v += 1) {
          const t = v / down;
          if (cells[((z + vz * t) | 0) * layer + ((y + vy * t) | 0) * across + ((x + vx * t) | 0)] !== 0) return true;
        }
      }
    }
    return false;
  }

  openness(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    const fan = fanFor(nx, ny, nz);
    const rays = fans;
    const cells = filled;
    const across = this.#across;
    const layer = this.#layer;
    const ground = -this.#z0;
    const px = x / this.cell - this.#x0;
    const py = y / this.cell - this.#y0;
    const pz = z / this.cell - this.#z0;
    let hidden = 0;
    for (let ray = fan; ray < fan + FAN; ray += 3) {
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
    return Math.min(1, (1 - hidden / RAYS) * OPEN_ENOUGH);
  }
}
