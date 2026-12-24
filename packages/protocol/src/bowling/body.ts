export interface Kick {
  x: number;
  y: number;
  z: number;
}

export class Body {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  turnX = 0;
  turnY = 0;
  turnZ = 0;
  turnW = 1;
  spinX = 0;
  spinY = 0;
  spinZ = 0;
  axisX = 0;
  axisY = 1;
  axisZ = 0;
  isAwake = true;
  readonly inverseMass: number;
  readonly inverseAcross: number;
  readonly inverseAxial: number;

  constructor(inverseMass: number, inverseAcross: number, inverseAxial: number) {
    this.inverseMass = inverseMass;
    this.inverseAcross = inverseAcross;
    this.inverseAxial = inverseAxial;
  }

  get energy(): number {
    const { vx, vy, vz, spinX, spinY, spinZ, axisX, axisY, axisZ } = this;
    const about = spinX * axisX + spinY * axisY + spinZ * axisZ;
    const whole = spinX * spinX + spinY * spinY + spinZ * spinZ;
    return 0.5 * ((vx * vx + vy * vy + vz * vz) / this.inverseMass + (whole - about * about) / this.inverseAcross + (about * about) / this.inverseAxial);
  }

  push(rx: number, ry: number, rz: number, px: number, py: number, pz: number): void {
    this.vx += px * this.inverseMass;
    this.vy += py * this.inverseMass;
    this.vz += pz * this.inverseMass;
    const tx = ry * pz - rz * py;
    const ty = rz * px - rx * pz;
    const tz = rx * py - ry * px;
    const about = (tx * this.axisX + ty * this.axisY + tz * this.axisZ) * (this.inverseAxial - this.inverseAcross);
    this.spinX += tx * this.inverseAcross + about * this.axisX;
    this.spinY += ty * this.inverseAcross + about * this.axisY;
    this.spinZ += tz * this.inverseAcross + about * this.axisZ;
  }

  yieldAlong(rx: number, ry: number, rz: number, nx: number, ny: number, nz: number): number {
    const tx = ry * nz - rz * ny;
    const ty = rz * nx - rx * nz;
    const tz = rx * ny - ry * nx;
    const about = tx * this.axisX + ty * this.axisY + tz * this.axisZ;
    return this.inverseMass + (tx * tx + ty * ty + tz * tz) * this.inverseAcross + about * about * (this.inverseAxial - this.inverseAcross);
  }

  travel(dt: number): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    const { turnX: x, turnY: y, turnZ: z, turnW: w } = this;
    const [ax, ay, az] = [this.spinX * dt * 0.5, this.spinY * dt * 0.5, this.spinZ * dt * 0.5];
    const nx = x + ax * w + ay * z - az * y;
    const ny = y + ay * w + az * x - ax * z;
    const nz = z + az * w + ax * y - ay * x;
    const nw = w - ax * x - ay * y - az * z;
    const scale = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);
    this.turnX = nx * scale;
    this.turnY = ny * scale;
    this.turnZ = nz * scale;
    this.turnW = nw * scale;
    this.#aim();
  }

  #aim(): void {
    const { turnX: x, turnY: y, turnZ: z, turnW: w } = this;
    this.axisX = 2 * (x * y - w * z);
    this.axisY = 1 - 2 * (x * x + z * z);
    this.axisZ = 2 * (y * z + w * x);
  }
}
