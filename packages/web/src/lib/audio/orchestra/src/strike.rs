use crate::noise::{Noise, Random};
use crate::turn::sin_cos;
use crate::{CALL, SAMPLE_RATE};

const GLIDE_BLOCK: usize = 16;

#[repr(C)]
pub struct Shape {
    gain: f64,
    decay: f64,
    at: f64,
    attack: f64,
    hold: f64,
}

#[repr(C)]
pub struct Mode {
    shape: Shape,
    hz: f64,
    from_hz: f64,
    glide: f64,
}

#[repr(C)]
pub struct Band {
    shape: Shape,
    low: f64,
    high: f64,
}

trait Source {
    fn next(&mut self, random: &mut Random) -> f64;
}

struct Ringing {
    hz: f64,
    offset: f64,
    settle: f64,
    steps: usize,
    wave: (f64, f64),
    turn: (f64, f64),
}

impl Source for Ringing {
    #[inline(always)]
    fn next(&mut self, _: &mut Random) -> f64 {
        if self.steps == 0 || (self.offset != 0.0 && self.steps.is_multiple_of(GLIDE_BLOCK)) {
            self.turn = sin_cos((self.hz + self.offset) / SAMPLE_RATE);
            self.offset *= self.settle;
        }
        self.steps += 1;
        let ((sin, cos), (turn_sin, turn_cos)) = (self.wave, self.turn);
        self.wave = (sin * turn_cos + cos * turn_sin, cos * turn_cos - sin * turn_sin);
        sin
    }
}

impl Source for Noise {
    #[inline(always)]
    fn next(&mut self, random: &mut Random) -> f64 {
        self.next(random)
    }
}

struct Envelope {
    at: f64,
    rise: f64,
    sustain: f64,
    level: f64,
    fade: f64,
}

impl Envelope {
    #[inline(never)]
    fn add<S: Source>(&mut self, out: &mut [f32], source: &mut S, random: &mut Random) {
        for sample in out {
            if self.at > self.sustain {
                self.level *= self.fade;
            }
            *sample += ((self.at / self.rise).min(1.0) * self.level * source.next(random)) as f32;
            self.at += 1.0;
        }
    }
}

impl Shape {
    fn add<S: Source>(&self, out: &mut [f32], level: f64, mut source: S, random: &mut Random) {
        let start = (self.at * SAMPLE_RATE).round() as usize;
        let length = ((self.attack + self.hold + self.decay * 8.0) * SAMPLE_RATE).ceil() as usize;
        let end = out.len().min(start + length);
        let mut envelope = Envelope {
            at: 0.0,
            rise: self.attack * SAMPLE_RATE,
            sustain: (self.attack + self.hold) * SAMPLE_RATE,
            level: self.gain * level,
            fade: (-1.0 / (self.decay * SAMPLE_RATE)).exp(),
        };
        for out in out[start..end].chunks_mut(CALL) {
            envelope.add(out, &mut source, random);
        }
    }
}

pub fn add(out: &mut [f32], modes: &[Mode], bands: &[Band], random: &mut Random) {
    for Mode { shape, hz, from_hz, glide } in modes {
        let detune = random.between(0.96, 1.04);
        let level = random.between(0.75, 1.2);
        let ringing = Ringing {
            hz: hz * detune,
            offset: (from_hz - hz) * detune,
            settle: (-(GLIDE_BLOCK as f64) / (glide * SAMPLE_RATE)).exp(),
            steps: 0,
            wave: (0.0, 1.0),
            turn: (0.0, 1.0),
        };
        shape.add(out, level, ringing, random);
    }
    for Band { shape, low, high } in bands {
        let level = random.between(0.75, 1.2);
        let noise = Noise::new(*low, *high, random);
        shape.add(out, level, noise, random);
    }
}
