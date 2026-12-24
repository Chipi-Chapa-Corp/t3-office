type Matrix = Float32Array;

export function multiply(out: Matrix, a: Matrix, b: Matrix): void {
  const a0 = a[0]!, a1 = a[1]!, a2 = a[2]!, a3 = a[3]!;
  const a4 = a[4]!, a5 = a[5]!, a6 = a[6]!, a7 = a[7]!;
  const a8 = a[8]!, a9 = a[9]!, a10 = a[10]!, a11 = a[11]!;
  const a12 = a[12]!, a13 = a[13]!, a14 = a[14]!, a15 = a[15]!;
  for (let at = 0; at < 16; at += 4) {
    const x = b[at]!, y = b[at + 1]!, z = b[at + 2]!, w = b[at + 3]!;
    out[at] = a0 * x + a4 * y + a8 * z + a12 * w;
    out[at + 1] = a1 * x + a5 * y + a9 * z + a13 * w;
    out[at + 2] = a2 * x + a6 * y + a10 * z + a14 * w;
    out[at + 3] = a3 * x + a7 * y + a11 * z + a15 * w;
  }
}

export function compose(
  out: Matrix,
  px: number, py: number, pz: number,
  x: number, y: number, z: number, w: number,
  sx: number, sy: number, sz: number,
): void {
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  out[0] = (1 - (yy + zz)) * sx;
  out[1] = (xy + wz) * sx;
  out[2] = (xz - wy) * sx;
  out[3] = 0;
  out[4] = (xy - wz) * sy;
  out[5] = (1 - (xx + zz)) * sy;
  out[6] = (yz + wx) * sy;
  out[7] = 0;
  out[8] = (xz + wy) * sz;
  out[9] = (yz - wx) * sz;
  out[10] = (1 - (xx + yy)) * sz;
  out[11] = 0;
  out[12] = px;
  out[13] = py;
  out[14] = pz;
  out[15] = 1;
}

export function perspective(fovDegrees: number, aspect: number, near: number, far: number): Matrix {
  const focal = 1 / Math.tan((fovDegrees * Math.PI) / 360);
  const out = new Float32Array(16);
  out[0] = focal / aspect;
  out[5] = focal;
  out[10] = -(far + near) / (far - near);
  out[11] = -1;
  out[14] = (-2 * far * near) / (far - near);
  return out;
}

export function lookAt(out: Matrix, ex: number, ey: number, ez: number, tx: number, ty: number, tz: number): void {
  let bx = ex - tx, by = ey - ty, bz = ez - tz;
  const back = 1 / Math.hypot(bx, by, bz);
  bx *= back;
  by *= back;
  bz *= back;
  let rx = bz, rz = -bx;
  const right = 1 / Math.hypot(rx, rz);
  rx *= right;
  rz *= right;
  const ux = by * rz, uy = bz * rx - bx * rz, uz = -by * rx;
  out.set([rx, ux, bx, 0, 0, uy, by, 0, rz, uz, bz, 0, -(rx * ex + rz * ez), -(ux * ex + uy * ey + uz * ez), -(bx * ex + by * ey + bz * ez), 1]);
}

export function transform(out: Float32Array, m: Matrix, x: number, y: number, z: number, w: number): void {
  out[0] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]! * w;
  out[1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]! * w;
  out[2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]! * w;
}

export function maxScale(m: Matrix): number {
  return Math.sqrt(
    Math.max(
      m[0]! * m[0]! + m[1]! * m[1]! + m[2]! * m[2]!,
      m[4]! * m[4]! + m[5]! * m[5]! + m[6]! * m[6]!,
      m[8]! * m[8]! + m[9]! * m[9]! + m[10]! * m[10]!,
    ),
  );
}

export function normalMatrix(out: Float32Array, m: Matrix): void {
  const a = m[0]!, b = m[1]!, c = m[2]!, d = m[4]!, e = m[5]!, f = m[6]!, g = m[8]!, h = m[9]!, i = m[10]!;
  const scale = 1 / (a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g));
  out[0] = (e * i - f * h) * scale;
  out[1] = (f * g - d * i) * scale;
  out[2] = (d * h - e * g) * scale;
  out[3] = (c * h - b * i) * scale;
  out[4] = (a * i - c * g) * scale;
  out[5] = (b * g - a * h) * scale;
  out[6] = (b * f - c * e) * scale;
  out[7] = (c * d - a * f) * scale;
  out[8] = (a * e - b * d) * scale;
}
