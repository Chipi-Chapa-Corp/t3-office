use crate::turn::sin_cos;
use crate::{CALL, SAMPLE_RATE};
use std::f64::consts::SQRT_2;

pub struct Random(pub u32);

impl Random {
    pub fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let state = self.0;
        let mut mixed = (state ^ (state >> 15)).wrapping_mul(1 | state);
        mixed ^= mixed.wrapping_add((mixed ^ (mixed >> 7)).wrapping_mul(61 | mixed));
        f64::from(mixed ^ (mixed >> 14)) / 4_294_967_296.0
    }

    pub fn between(&mut self, from: f64, to: f64) -> f64 {
        from + (to - from) * self.next()
    }
}

pub struct Biquad {
    b0: f64,
    b1: f64,
    a1: f64,
    a2: f64,
    z1: f64,
    z2: f64,
}

impl Biquad {
    fn new(hz: f64, edge_of: impl Fn(f64) -> f64) -> Self {
        let (sin, cos) = sin_cos(hz.min(SAMPLE_RATE * 0.47) / SAMPLE_RATE);
        let alpha = sin / SQRT_2;
        let edge = edge_of(cos);
        let a0 = 1.0 + alpha;
        Self { b0: edge.abs() / 2.0 / a0, b1: edge / a0, a1: -2.0 * cos / a0, a2: (1.0 - alpha) / a0, z1: 0.0, z2: 0.0 }
    }

    pub fn lowpass(hz: f64) -> Self {
        Self::new(hz, |cos| 1.0 - cos)
    }

    pub fn highpass(hz: f64) -> Self {
        Self::new(hz, |cos| -(1.0 + cos))
    }

    #[inline(always)]
    pub fn process(&mut self, sample: f64) -> f64 {
        let result = self.b0 * sample + self.z1;
        self.z1 = self.b1 * sample - self.a1 * result + self.z2;
        self.z2 = self.b0 * sample - self.a2 * result;
        result
    }
}

pub struct Noise {
    highpass: Biquad,
    lowpass: Biquad,
    level: f64,
}

impl Noise {
    pub fn new(low: f64, high: f64, random: &mut Random) -> Self {
        let level = (3.0 * SAMPLE_RATE / 2.0 / (high.min(SAMPLE_RATE / 2.0) - low)).sqrt();
        let mut noise = Self { highpass: Biquad::highpass(low), lowpass: Biquad::lowpass(high), level };
        for _ in 0..96 {
            noise.next(random);
        }
        noise
    }

    #[inline(never)]
    fn fill(&mut self, out: &mut [f32], random: &mut Random) {
        out.fill_with(|| self.next(random) as f32);
    }

    #[inline(always)]
    pub fn next(&mut self, random: &mut Random) -> f64 {
        self.level * self.lowpass.process(self.highpass.process(random.next() * 2.0 - 1.0))
    }
}

pub fn fill_loop(out: &mut [f32], fade: usize, low: f64, high: f64, random: &mut Random) {
    let mut noise = Noise::new(low, high, random);
    for out in out.chunks_mut(CALL) {
        noise.fill(out, random);
    }
    let (body, tail) = out.split_at_mut(out.len() - fade);
    for (i, (sample, after)) in body.iter_mut().zip(tail).enumerate() {
        let (sin, cos) = sin_cos(i as f64 / fade as f64 / 4.0);
        *sample = (f64::from(*sample) * sin + f64::from(*after) * cos) as f32;
    }
}
