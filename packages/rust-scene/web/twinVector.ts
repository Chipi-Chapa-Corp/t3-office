export class Vec {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
  ) {}

  set(x: number, y: number, z: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  copy({ x, y, z }: Vec): this {
    return this.set(x, y, z);
  }

  add({ x, y, z }: Vec): this {
    return this.set(this.x + x, this.y + y, this.z + z);
  }

  sub({ x, y, z }: Vec): this {
    return this.set(this.x - x, this.y - y, this.z - z);
  }

  scale(by: number): this {
    return this.set(this.x * by, this.y * by, this.z * by);
  }

  lerp({ x, y, z }: Vec, t: number): this {
    return this.set(this.x + (x - this.x) * t, this.y + (y - this.y) * t, this.z + (z - this.z) * t);
  }

  dot({ x, y, z }: Vec): number {
    return this.x * x + this.y * y + this.z * z;
  }

  cross(a: Vec, b: Vec): this {
    return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  }

  length(): number {
    return Math.sqrt(this.dot(this));
  }

  normalize(): this {
    return this.scale(1 / this.length());
  }

  turn({ x, y, z, w }: Quat): this {
    const tx = 2 * (y * this.z - z * this.y);
    const ty = 2 * (z * this.x - x * this.z);
    const tz = 2 * (x * this.y - y * this.x);
    return this.set(
      this.x + w * tx + y * tz - z * ty,
      this.y + w * ty + z * tx - x * tz,
      this.z + w * tz + x * ty - y * tx,
    );
  }
}

export class Quat {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
    public w = 1,
  ) {}

  set(x: number, y: number, z: number, w: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
    return this;
  }

  copy({ x, y, z, w }: Quat): this {
    return this.set(x, y, z, w);
  }

  aroundX(angle: number): this {
    return this.set(Math.sin(angle / 2), 0, 0, Math.cos(angle / 2));
  }

  aroundY(angle: number): this {
    return this.set(0, Math.sin(angle / 2), 0, Math.cos(angle / 2));
  }

  fromYXZ(x: number, y: number, z: number): this {
    const s1 = Math.sin(x / 2), c1 = Math.cos(x / 2);
    const s2 = Math.sin(y / 2), c2 = Math.cos(y / 2);
    const s3 = Math.sin(z / 2), c3 = Math.cos(z / 2);
    return this.set(
      s1 * c2 * c3 + c1 * s2 * s3,
      c1 * s2 * c3 - s1 * c2 * s3,
      c1 * c2 * s3 - s1 * s2 * c3,
      c1 * c2 * c3 + s1 * s2 * s3,
    );
  }

  fromBasis(a: Vec, b: Vec, c: Vec): this {
    if (a.x + b.y + c.z > 0) {
      const s = 0.5 / Math.sqrt(a.x + b.y + c.z + 1);
      return this.set((b.z - c.y) * s, (c.x - a.z) * s, (a.y - b.x) * s, 0.25 / s);
    }
    if (a.x > b.y && a.x > c.z) {
      const s = 2 * Math.sqrt(1 + a.x - b.y - c.z);
      return this.set(0.25 * s, (b.x + a.y) / s, (c.x + a.z) / s, (b.z - c.y) / s);
    }
    if (b.y > c.z) {
      const s = 2 * Math.sqrt(1 + b.y - a.x - c.z);
      return this.set((b.x + a.y) / s, 0.25 * s, (c.y + b.z) / s, (c.x - a.z) / s);
    }
    const s = 2 * Math.sqrt(1 + c.z - a.x - b.y);
    return this.set((c.x + a.z) / s, (c.y + b.z) / s, 0.25 * s, (a.y - b.x) / s);
  }

  invert(): this {
    return this.set(-this.x, -this.y, -this.z, this.w);
  }

  then({ x, y, z, w }: Quat): this {
    const { x: ax, y: ay, z: az, w: aw } = this;
    return this.set(
      ax * w + aw * x + ay * z - az * y,
      ay * w + aw * y + az * x - ax * z,
      az * w + aw * z + ax * y - ay * x,
      aw * w - ax * x - ay * y - az * z,
    );
  }

  slerp(to: Quat, amount: number): this {
    let dot = this.x * to.x + this.y * to.y + this.z * to.z + this.w * to.w;
    let sign = 1;
    if (dot < 0) {
      sign = -1;
      dot = -dot;
    }
    let from = 1 - amount;
    let share = amount;
    const isFar = dot < 0.9995;
    if (isFar) {
      const theta = Math.acos(dot);
      const sin = Math.sin(theta);
      from = Math.sin(from * theta) / sin;
      share = Math.sin(share * theta) / sin;
    }
    share *= sign;
    this.set(this.x * from + to.x * share, this.y * from + to.y * share, this.z * from + to.z * share, this.w * from + to.w * share);
    if (isFar) return this;
    const scale = 1 / Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
    return this.set(this.x * scale, this.y * scale, this.z * scale, this.w * scale);
  }
}
