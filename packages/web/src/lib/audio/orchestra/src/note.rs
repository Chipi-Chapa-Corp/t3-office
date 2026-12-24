use crate::SAMPLE_RATE;
use crate::turn::sin_cos;
use std::arch::wasm32::*;
use std::array::from_fn;
use std::f32::consts::PI;
use std::f64::consts::LN_2;

const BLOCK: usize = 32;
const BLOCK_SECONDS: f64 = BLOCK as f64 / SAMPLE_RATE;
const TUNED_FRAMES: usize = BLOCK * 16;
const SILENT: f32 = 0.00004;

#[repr(C)]
pub struct Overtone {
    hz: f64,
    gain: f64,
    attack: f64,
    decay: f64,
    release: f64,
    phase: f64,
    beat_hz: f64,
    beat_phase: f64,
}

#[repr(C)]
pub struct Motion {
    held: f64,
    sway_hz: f64,
    sway_cents: f64,
    sway_phase: f64,
    slide_cents: f64,
    slide_seconds: f64,
    filter_from: f64,
    filter_to: f64,
    filter_seconds: f64,
    filter_resonance: f64,
}

impl Motion {
    fn is_moving(&self) -> bool {
        self.sway_cents != 0.0 || self.slide_cents != 0.0
    }

    fn bend(&self, seconds: f64) -> f64 {
        let sway = self.sway_cents * (seconds * 3.0).min(1.0) * sin_cos(self.sway_hz * seconds + self.sway_phase).0;
        let slide = if self.slide_cents == 0.0 { 0.0 } else { self.slide_cents * (-seconds / self.slide_seconds).exp() };
        ((sway + slide) * LN_2 / 1200.0).exp()
    }

    fn cutoff(&self, seconds: f64) -> f64 {
        self.filter_to + (self.filter_from - self.filter_to) * (-seconds / self.filter_seconds).exp()
    }
}

struct Four {
    phase: [f64; 4],
    step: [f64; 4],
    beat: v128,
    beat_step: v128,
    hz: v128,
    body: v128,
    fade: v128,
    let_go: v128,
    swell: v128,
    rise: v128,
    now: [v128; 2],
    ahead: [v128; 2],
    pull: v128,
    level: v128,
    slope: v128,
}

fn lanes(of: impl Fn(usize) -> f64) -> v128 {
    f32x4(of(0) as f32, of(1) as f32, of(2) as f32, of(3) as f32)
}

#[inline(always)]
fn polynomial(x: v128, factors: &[f32]) -> v128 {
    factors.iter().rev().fold(f32x4_splat(0.0), |sum, &factor| f32x4_add(f32x4_mul(sum, x), f32x4_splat(factor)))
}

#[inline(always)]
fn half_turn_sin(cycles: v128) -> v128 {
    let x = f32x4_mul(cycles, f32x4_splat(PI));
    let square = f32x4_mul(x, x);
    f32x4_mul(x, polynomial(square, &[1.0, -1.0 / 6.0, 1.0 / 120.0, -1.0 / 5040.0, 1.0 / 362_880.0, -1.0 / 39_916_800.0]))
}

#[inline(always)]
fn half_turn_cos(cycles: v128) -> v128 {
    let x = f32x4_mul(cycles, f32x4_splat(PI));
    let square = f32x4_mul(x, x);
    polynomial(square, &[1.0, -0.5, 1.0 / 24.0, -1.0 / 720.0, 1.0 / 40_320.0, -1.0 / 3_628_800.0, 1.0 / 479_001_600.0])
}

#[derive(Clone, Copy)]
struct Turn {
    sin: v128,
    cos: v128,
}

impl Turn {
    #[inline(always)]
    fn of(cycles: v128) -> Self {
        let half = half_turn_sin(cycles);
        let sin = f32x4_mul(half, half_turn_cos(cycles));
        Self { sin: f32x4_add(sin, sin), cos: f32x4_sub(f32x4_splat(1.0), f32x4_mul(f32x4_splat(2.0), f32x4_mul(half, half))) }
    }

    #[inline(always)]
    fn then(self, step: Self) -> Self {
        Self {
            sin: f32x4_add(f32x4_mul(self.sin, step.cos), f32x4_mul(self.cos, step.sin)),
            cos: f32x4_sub(f32x4_mul(self.cos, step.cos), f32x4_mul(self.sin, step.sin)),
        }
    }
}

impl Four {
    fn new(overtones: &[Overtone]) -> Self {
        let of = |read: fn(&Overtone) -> f64, missing: f64| move |lane: usize| overtones.get(lane).map_or(missing, read);
        Self {
            phase: from_fn(of(|tone| tone.phase, 0.0)),
            step: from_fn(of(|tone| tone.hz / SAMPLE_RATE, 0.0)),
            beat: lanes(of(|tone| tone.beat_phase, 0.0)),
            beat_step: lanes(of(|tone| tone.beat_hz * BLOCK_SECONDS, 0.0)),
            hz: lanes(of(|tone| tone.hz, 0.0)),
            body: lanes(of(|tone| tone.gain, 0.0)),
            fade: lanes(of(|tone| (-BLOCK_SECONDS / tone.decay).exp(), 1.0)),
            let_go: lanes(of(|tone| (-BLOCK_SECONDS / tone.release).exp(), 1.0)),
            swell: f32x4_splat(0.0),
            rise: lanes(of(|tone| 1.0 - (-BLOCK_SECONDS / tone.attack).exp(), 1.0)),
            now: [f32x4_splat(0.0); 2],
            ahead: [f32x4_splat(0.0); 2],
            pull: f32x4_splat(0.0),
            level: f32x4_splat(0.0),
            slope: f32x4_splat(0.0),
        }
    }

    fn fade(&mut self, is_held: bool) -> bool {
        self.body = f32x4_mul(self.body, self.fade);
        if !is_held {
            self.body = f32x4_mul(self.body, self.let_go);
        }
        let heard = f32x4_ge(self.body, f32x4_splat(SILENT));
        self.body = v128_and(self.body, heard);
        v128_any_true(heard)
    }

    #[inline(never)]
    fn turn(&mut self, bend: f64, frames: usize) {
        let step = self.step.map(|step| step * bend);
        let phase = lanes(|lane| self.phase[lane] - self.phase[lane].round_ties_even());
        for (phase, step) in self.phase.iter_mut().zip(step) {
            *phase += step * frames as f64;
        }
        let start = Turn::of(phase);
        let step = Turn::of(lanes(|lane| step[lane]));
        let next = start.then(step);
        let after = next.then(step);
        let double_sin = f32x4_add(step.sin, step.sin);
        self.now = [start.sin, next.sin];
        self.ahead = [f32x4_mul(double_sin, next.cos), f32x4_mul(double_sin, after.cos)];
        self.pull = f32x4_mul(double_sin, double_sin);
    }

    #[inline(never)]
    fn aim(&mut self, bend: f64, filter: Option<(f32, f32)>) {
        self.swell = f32x4_add(self.swell, f32x4_mul(f32x4_sub(f32x4_splat(1.0), self.swell), self.rise));
        let beat = f32x4_add(self.beat, f32x4_mul(self.beat_step, f32x4_splat(bend as f32)));
        self.beat = f32x4_sub(beat, f32x4_nearest(beat));
        let half_beat = half_turn_sin(self.beat);
        let beating = f32x4_sub(f32x4_splat(1.0), f32x4_mul(f32x4_splat(2.0), f32x4_mul(half_beat, half_beat)));
        let mut target = f32x4_mul(f32x4_mul(self.body, self.swell), beating);
        if let Some((cutoff, resonance)) = filter {
            let ratio = f32x4_div(self.hz, f32x4_splat(cutoff));
            let pass = f32x4_sub(f32x4_splat(1.0), f32x4_mul(ratio, ratio));
            let peak = f32x4_div(ratio, f32x4_splat(resonance));
            target = f32x4_div(target, f32x4_sqrt(f32x4_add(f32x4_mul(pass, pass), f32x4_mul(peak, peak))));
        }
        self.slope = f32x4_mul(f32x4_sub(target, self.level), f32x4_splat(1.0 / BLOCK as f32));
    }
}

#[inline(never)]
fn mix_two(sums: &mut [v128; BLOCK], a: &mut Four, b: &mut Four) {
    let ([mut now_a, mut now_c], [mut ahead_a, mut ahead_c], mut level_a) = (a.now, a.ahead, a.level);
    let ([mut now_b, mut now_d], [mut ahead_b, mut ahead_d], mut level_b) = (b.now, b.ahead, b.level);
    let (pull_a, slope_a, pull_b, slope_b) = (a.pull, a.slope, b.pull, b.slope);
    for sums in sums.as_chunks_mut::<2>().0 {
        sums[0] = f32x4_add(sums[0], f32x4_add(f32x4_mul(level_a, now_a), f32x4_mul(level_b, now_b)));
        level_a = f32x4_add(level_a, slope_a);
        level_b = f32x4_add(level_b, slope_b);
        sums[1] = f32x4_add(sums[1], f32x4_add(f32x4_mul(level_a, now_c), f32x4_mul(level_b, now_d)));
        level_a = f32x4_add(level_a, slope_a);
        level_b = f32x4_add(level_b, slope_b);
        now_a = f32x4_add(now_a, ahead_a);
        now_b = f32x4_add(now_b, ahead_b);
        now_c = f32x4_add(now_c, ahead_c);
        now_d = f32x4_add(now_d, ahead_d);
        ahead_a = f32x4_sub(ahead_a, f32x4_mul(pull_a, now_a));
        ahead_b = f32x4_sub(ahead_b, f32x4_mul(pull_b, now_b));
        ahead_c = f32x4_sub(ahead_c, f32x4_mul(pull_a, now_c));
        ahead_d = f32x4_sub(ahead_d, f32x4_mul(pull_b, now_d));
    }
    (a.now, a.ahead, a.level) = ([now_a, now_c], [ahead_a, ahead_c], level_a);
    (b.now, b.ahead, b.level) = ([now_b, now_d], [ahead_b, ahead_d], level_b);
}

#[inline(never)]
fn mix_one(sums: &mut [v128; BLOCK], four: &mut Four) {
    let ([mut now, mut next], [mut ahead, mut ahead_next], mut level) = (four.now, four.ahead, four.level);
    let (pull, slope) = (four.pull, four.slope);
    for sums in sums.as_chunks_mut::<2>().0 {
        sums[0] = f32x4_add(sums[0], f32x4_mul(level, now));
        level = f32x4_add(level, slope);
        sums[1] = f32x4_add(sums[1], f32x4_mul(level, next));
        level = f32x4_add(level, slope);
        now = f32x4_add(now, ahead);
        next = f32x4_add(next, ahead_next);
        ahead = f32x4_sub(ahead, f32x4_mul(pull, now));
        ahead_next = f32x4_sub(ahead_next, f32x4_mul(pull, next));
    }
    (four.now, four.ahead, four.level) = ([now, next], [ahead, ahead_next], level);
}

#[inline(never)]
fn add_across(out: &mut [f32], sums: &[v128; BLOCK]) {
    for (samples, &[a, b, c, d]) in out.as_chunks_mut::<4>().0.iter_mut().zip(sums.as_chunks::<4>().0) {
        let (ab, ba) = (i32x4_shuffle::<0, 4, 1, 5>(a, b), i32x4_shuffle::<2, 6, 3, 7>(a, b));
        let (cd, dc) = (i32x4_shuffle::<0, 4, 1, 5>(c, d), i32x4_shuffle::<2, 6, 3, 7>(c, d));
        let (ab, cd) = (f32x4_add(ab, ba), f32x4_add(cd, dc));
        let sum = f32x4_add(i64x2_shuffle::<0, 2>(ab, cd), i64x2_shuffle::<1, 3>(ab, cd));
        for (sample, heard) in
            samples.iter_mut().zip([f32x4_extract_lane::<0>(sum), f32x4_extract_lane::<1>(sum), f32x4_extract_lane::<2>(sum), f32x4_extract_lane::<3>(sum)])
        {
            *sample += heard;
        }
    }
}

pub fn add(out: &mut [f32], overtones: &[Overtone], motion: &Motion) -> usize {
    let mut fours: Vec<Four> = overtones.chunks(4).map(Four::new).collect();
    let mut blocks = out.chunks_exact_mut(BLOCK);
    let mut end = 0;
    for block in &mut blocks {
        let seconds = (end / BLOCK + 1) as f64 * BLOCK_SECONDS;
        fours.retain_mut(|four| four.fade(seconds < motion.held));
        if fours.is_empty() {
            break;
        }
        let bend = if motion.is_moving() { motion.bend(seconds) } else { 1.0 };
        let filter = (motion.filter_seconds > 0.0).then(|| (motion.cutoff(seconds) as f32, motion.filter_resonance as f32));
        for four in &mut fours {
            four.aim(bend, filter);
            if motion.is_moving() || end % TUNED_FRAMES == 0 {
                four.turn(bend, if motion.is_moving() { BLOCK } else { TUNED_FRAMES });
            }
        }
        let mut sums = [f32x4_splat(0.0); BLOCK];
        for pair in fours.chunks_mut(2) {
            match pair {
                [a, b] => mix_two(&mut sums, a, b),
                [four] => mix_one(&mut sums, four),
                _ => unreachable!(),
            }
        }
        add_across(block, &sums);
        end += BLOCK;
    }
    end
}

#[repr(C)]
pub struct Breath {
    attack: f64,
    hold: f64,
    decay: f64,
    gain: f64,
    from: f64,
}

pub fn add_breath(out: &mut [f32], air: &[f32], breath: &Breath) -> usize {
    let Breath { attack, hold, decay, gain, from } = breath;
    let rise = attack * SAMPLE_RATE;
    let sustain = (attack + hold) * SAMPLE_RATE;
    let fade = (-1.0 / (decay * SAMPLE_RATE)).exp();
    let end = out.len().min(((attack + hold + decay * 6.0) * SAMPLE_RATE).round() as usize);
    let mut level = *gain;
    let mut from = *from as usize;
    let mut power = 1.0;
    let fades = [0; BLOCK].map(|_| {
        power *= fade;
        power as f32
    });
    for (block, samples) in out[..end].chunks_mut(BLOCK).enumerate() {
        let at = (block * BLOCK) as f64;
        let levels: [f32; BLOCK] = if at > sustain {
            let start = level as f32;
            level *= f64::from(fades[BLOCK - 1]);
            fades.map(|fade| start * fade)
        } else if at >= rise && at + BLOCK as f64 <= sustain {
            [level as f32; BLOCK]
        } else {
            from_fn(|i| {
                let at = at + i as f64;
                if at > sustain {
                    level *= fade;
                }
                ((at / rise).min(1.0) * level) as f32
            })
        };
        let run = samples.len().min(air.len() - from);
        let (before, after) = samples.split_at_mut(run);
        for ((sample, heard), breeze) in before.iter_mut().zip(levels).zip(&air[from..]) {
            *sample += heard * breeze;
        }
        for ((sample, heard), breeze) in after.iter_mut().zip(&levels[run..]).zip(air) {
            *sample += heard * breeze;
        }
        from = (from + samples.len()) % air.len();
    }
    end
}
