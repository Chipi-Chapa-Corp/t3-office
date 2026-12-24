use std::arch::wasm32::*;
use std::ops::{Add, Mul, Sub};

#[derive(Clone, Copy)]
#[repr(C, align(16))]
pub struct Mat4(pub [f32; 16]);

impl Mat4 {
    pub const IDENTITY: Mat4 = Mat4([1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.]);

    #[inline]
    pub fn mul(&self, other: &Mat4) -> Mat4 {
        let mut product = Mat4([0.0; 16]);
        unsafe {
            let columns: [v128; 4] = std::array::from_fn(|column| v128_load(self.0.as_ptr().add(column * 4) as *const v128));
            for column in 0..4 {
                let at = other.0.as_ptr().add(column * 4);
                let sum = f32x4_add(
                    f32x4_add(f32x4_mul(columns[0], f32x4_splat(*at)), f32x4_mul(columns[1], f32x4_splat(*at.add(1)))),
                    f32x4_add(
                        f32x4_mul(columns[2], f32x4_splat(*at.add(2))),
                        f32x4_mul(columns[3], f32x4_splat(*at.add(3))),
                    ),
                );
                v128_store(product.0.as_mut_ptr().add(column * 4) as *mut v128, sum);
            }
        }
        product
    }

    pub fn compose(position: Vec3, turn: Quat, scale: Vec3) -> Mat4 {
        let Quat { x, y, z, w } = turn;
        let (x2, y2, z2) = (x + x, y + y, z + z);
        let (xx, xy, xz) = (x * x2, x * y2, x * z2);
        let (yy, yz, zz) = (y * y2, y * z2, z * z2);
        let (wx, wy, wz) = (w * x2, w * y2, w * z2);
        Mat4([
            ((1.0 - (yy + zz)) * scale.x) as f32,
            ((xy + wz) * scale.x) as f32,
            ((xz - wy) * scale.x) as f32,
            0.0,
            ((xy - wz) * scale.y) as f32,
            ((1.0 - (xx + zz)) * scale.y) as f32,
            ((yz + wx) * scale.y) as f32,
            0.0,
            ((xz + wy) * scale.z) as f32,
            ((yz - wx) * scale.z) as f32,
            ((1.0 - (xx + yy)) * scale.z) as f32,
            0.0,
            position.x as f32,
            position.y as f32,
            position.z as f32,
            1.0,
        ])
    }

    pub fn perspective(fov_degrees: f32, aspect: f32, near: f32, far: f32) -> Mat4 {
        let focal = 1.0 / (fov_degrees.to_radians() * 0.5).tan();
        let mut matrix = Mat4([0.0; 16]);
        matrix.0[0] = focal / aspect;
        matrix.0[5] = focal;
        matrix.0[10] = -(far + near) / (far - near);
        matrix.0[11] = -1.0;
        matrix.0[14] = -2.0 * far * near / (far - near);
        matrix
    }

    pub fn view(eye: Vec3, target: Vec3) -> Mat4 {
        let back = (eye - target).normalized();
        let right = Vec3::new(0.0, 1.0, 0.0).cross(back).normalized();
        let up = back.cross(right);
        Mat4([
            right.x as f32,
            up.x as f32,
            back.x as f32,
            0.0,
            right.y as f32,
            up.y as f32,
            back.y as f32,
            0.0,
            right.z as f32,
            up.z as f32,
            back.z as f32,
            0.0,
            -right.dot(eye) as f32,
            -up.dot(eye) as f32,
            -back.dot(eye) as f32,
            1.0,
        ])
    }

    #[inline]
    pub fn transform(&self, point: [f32; 3], w: f32) -> [f32; 3] {
        let m = &self.0;
        std::array::from_fn(|row| m[row] * point[0] + m[4 + row] * point[1] + m[8 + row] * point[2] + m[12 + row] * w)
    }

    pub fn max_scale(&self) -> f32 {
        let m = &self.0;
        let square = |at: usize| m[at] * m[at] + m[at + 1] * m[at + 1] + m[at + 2] * m[at + 2];
        square(0).max(square(4)).max(square(8)).sqrt()
    }

    pub fn normal_matrix(&self) -> [f32; 9] {
        let m = &self.0;
        let (a, b, c) = (m[0], m[1], m[2]);
        let (d, e, f) = (m[4], m[5], m[6]);
        let (g, h, i) = (m[8], m[9], m[10]);
        let scale = 1.0 / (a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g));
        [
            (e * i - f * h) * scale,
            (f * g - d * i) * scale,
            (d * h - e * g) * scale,
            (c * h - b * i) * scale,
            (a * i - c * g) * scale,
            (b * g - a * h) * scale,
            (b * f - c * e) * scale,
            (c * d - a * f) * scale,
            (a * e - b * d) * scale,
        ]
    }
}

#[derive(Clone, Copy, Default)]
pub struct Vec3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

impl Vec3 {
    pub const fn new(x: f64, y: f64, z: f64) -> Vec3 {
        Vec3 { x, y, z }
    }

    pub fn dot(self, other: Vec3) -> f64 {
        self.x * other.x + self.y * other.y + self.z * other.z
    }

    pub fn cross(self, other: Vec3) -> Vec3 {
        Vec3::new(
            self.y * other.z - self.z * other.y,
            self.z * other.x - self.x * other.z,
            self.x * other.y - self.y * other.x,
        )
    }

    pub fn length(self) -> f64 {
        self.dot(self).sqrt()
    }

    pub fn normalized(self) -> Vec3 {
        self * (1.0 / self.length())
    }

    pub fn lerp(self, other: Vec3, amount: f64) -> Vec3 {
        self + (other - self) * amount
    }
}

impl Add for Vec3 {
    type Output = Vec3;
    fn add(self, other: Vec3) -> Vec3 {
        Vec3::new(self.x + other.x, self.y + other.y, self.z + other.z)
    }
}

impl Sub for Vec3 {
    type Output = Vec3;
    fn sub(self, other: Vec3) -> Vec3 {
        Vec3::new(self.x - other.x, self.y - other.y, self.z - other.z)
    }
}

impl Mul<f64> for Vec3 {
    type Output = Vec3;
    fn mul(self, scale: f64) -> Vec3 {
        Vec3::new(self.x * scale, self.y * scale, self.z * scale)
    }
}

#[derive(Clone, Copy)]
pub struct Quat {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub w: f64,
}

impl Quat {
    pub const IDENTITY: Quat = Quat { x: 0.0, y: 0.0, z: 0.0, w: 1.0 };

    pub fn around_x(angle: f64) -> Quat {
        let (sin, cos) = (angle * 0.5).sin_cos();
        Quat { x: sin, y: 0.0, z: 0.0, w: cos }
    }

    pub fn around_y(angle: f64) -> Quat {
        let (sin, cos) = (angle * 0.5).sin_cos();
        Quat { x: 0.0, y: sin, z: 0.0, w: cos }
    }

    pub fn from_yxz(x: f64, y: f64, z: f64) -> Quat {
        let (s1, c1) = (x * 0.5).sin_cos();
        let (s2, c2) = (y * 0.5).sin_cos();
        let (s3, c3) = (z * 0.5).sin_cos();
        Quat {
            x: s1 * c2 * c3 + c1 * s2 * s3,
            y: c1 * s2 * c3 - s1 * c2 * s3,
            z: c1 * c2 * s3 - s1 * s2 * c3,
            w: c1 * c2 * c3 + s1 * s2 * s3,
        }
    }

    pub fn from_basis(x: Vec3, y: Vec3, z: Vec3) -> Quat {
        let trace = x.x + y.y + z.z;
        if trace > 0.0 {
            let s = 0.5 / (trace + 1.0).sqrt();
            Quat { w: 0.25 / s, x: (y.z - z.y) * s, y: (z.x - x.z) * s, z: (x.y - y.x) * s }
        } else if x.x > y.y && x.x > z.z {
            let s = 2.0 * (1.0 + x.x - y.y - z.z).sqrt();
            Quat { w: (y.z - z.y) / s, x: 0.25 * s, y: (y.x + x.y) / s, z: (z.x + x.z) / s }
        } else if y.y > z.z {
            let s = 2.0 * (1.0 + y.y - x.x - z.z).sqrt();
            Quat { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: 0.25 * s, z: (z.y + y.z) / s }
        } else {
            let s = 2.0 * (1.0 + z.z - x.x - y.y).sqrt();
            Quat { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: 0.25 * s }
        }
    }

    pub fn inverse(self) -> Quat {
        Quat { x: -self.x, y: -self.y, z: -self.z, w: self.w }
    }

    pub fn then(self, b: Quat) -> Quat {
        let a = self;
        Quat {
            x: a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
            y: a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
            z: a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
            w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
        }
    }

    pub fn rotate(self, v: Vec3) -> Vec3 {
        let axis = Vec3::new(self.x, self.y, self.z);
        let t = axis.cross(v) * 2.0;
        v + t * self.w + axis.cross(t)
    }

    pub fn slerp(self, other: Quat, amount: f64) -> Quat {
        let mut dot = self.x * other.x + self.y * other.y + self.z * other.z + self.w * other.w;
        let mut to = other;
        if dot < 0.0 {
            to = Quat { x: -to.x, y: -to.y, z: -to.z, w: -to.w };
            dot = -dot;
        }
        let (from_share, to_share) = if dot < 0.9995 {
            let theta = dot.acos();
            let sin = theta.sin();
            (((1.0 - amount) * theta).sin() / sin, (amount * theta).sin() / sin)
        } else {
            (1.0 - amount, amount)
        };
        let mixed = Quat {
            x: self.x * from_share + to.x * to_share,
            y: self.y * from_share + to.y * to_share,
            z: self.z * from_share + to.z * to_share,
            w: self.w * from_share + to.w * to_share,
        };
        if dot < 0.9995 {
            return mixed;
        }
        let scale = 1.0 / (mixed.x * mixed.x + mixed.y * mixed.y + mixed.z * mixed.z + mixed.w * mixed.w).sqrt();
        Quat { x: mixed.x * scale, y: mixed.y * scale, z: mixed.z * scale, w: mixed.w * scale }
    }
}
