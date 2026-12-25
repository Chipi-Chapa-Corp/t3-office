use crate::noise::Biquad;
use crate::{CALL, SAMPLE_RATE};
use std::f64::consts::{LN_10, TAU};

const LENGTHS: [usize; 8] = [1031, 1327, 1523, 1871, 2053, 2311, 2539, 2801];
const TO_LEFT: [f32; 8] = [1.0, 0.0, -1.0, 0.0, 1.0, 0.0, -1.0, 0.0];
const TO_RIGHT: [f32; 8] = [0.0, 1.0, 0.0, -1.0, 0.0, 1.0, 0.0, -1.0];

#[repr(C)]
pub struct Room {
    seconds: f64,
    bright: f64,
    gain: f64,
    low: f64,
    blend: f64,
}

struct Hall {
    memories: [Vec<f32>; 8],
    at: [usize; 8],
    low: [f32; 8],
    keep: [f32; 8],
    damp: f32,
    thin: [Biquad; 2],
    gain: f64,
    blend: f64,
}

impl Hall {
    fn new(room: &Room) -> Self {
        Self {
            memories: LENGTHS.map(|length| vec![0.0; length]),
            at: [0; 8],
            low: [0.0; 8],
            keep: LENGTHS.map(|length| (-3.0 * LN_10 * length as f64 / SAMPLE_RATE / room.seconds).exp() as f32),
            damp: (1.0 - (-TAU * room.bright / SAMPLE_RATE).exp()) as f32,
            thin: [Biquad::highpass(room.low), Biquad::highpass(room.low)],
            gain: room.gain,
            blend: room.blend,
        }
    }

    #[inline(always)]
    fn ring(&mut self, sends: [f32; 2]) -> [f32; 2] {
        for line in 0..8 {
            self.low[line] += self.damp * (self.memories[line][self.at[line]] - self.low[line]);
        }
        let sum = self.low.iter().sum::<f32>() / 4.0;
        let [mut near, mut far] = [0f32; 2];
        for line in 0..8 {
            near += self.low[line] * TO_LEFT[line];
            far += self.low[line] * TO_RIGHT[line];
            self.memories[line][self.at[line]] = sends[line % 2] + (self.low[line] - sum) * self.keep[line];
            self.at[line] = if self.at[line] + 1 == LENGTHS[line] { 0 } else { self.at[line] + 1 };
        }
        let [near, far] = [f64::from(near), f64::from(far)];
        let left = self.thin[0].process(near + (far - near) * self.blend);
        let right = self.thin[1].process(far + (near - far) * self.blend);
        [(self.gain * left) as f32, (self.gain * right) as f32]
    }

    #[inline(never)]
    fn fill(&mut self, sends: [&[f32]; 2]) {
        for (&left, &right) in sends[0].iter().zip(sends[1]) {
            self.ring([left, right]);
        }
    }

    #[inline(never)]
    fn add(&mut self, [left, right]: [&mut [f32]; 2], sends: [&[f32]; 2]) {
        for (((left, right), &send_left), &send_right) in left.iter_mut().zip(right).zip(sends[0]).zip(sends[1]) {
            let heard = self.ring([send_left, send_right]);
            *left += heard[0];
            *right += heard[1];
        }
    }
}

pub fn add([left, right]: [&mut [f32]; 2], [send_left, send_right]: [&[f32]; 2], room: &Room) {
    let mut hall = Hall::new(room);
    let warm_up = left.len().min((room.seconds * SAMPLE_RATE).round() as usize);
    let tail = left.len() - warm_up;
    for (send_left, send_right) in send_left[tail..].chunks(CALL).zip(send_right[tail..].chunks(CALL)) {
        hall.fill([send_left, send_right]);
    }
    let sends = send_left.chunks(CALL).zip(send_right.chunks(CALL));
    for ((left, right), (send_left, send_right)) in left.chunks_mut(CALL).zip(right.chunks_mut(CALL)).zip(sends) {
        hall.add([left, right], [send_left, send_right]);
    }
}
