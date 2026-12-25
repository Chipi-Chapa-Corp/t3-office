#![allow(clippy::missing_safety_doc, clippy::too_many_arguments)]

mod noise;
mod note;
mod room;
mod shelf;
mod strike;
mod turn;

use std::slice::{from_raw_parts, from_raw_parts_mut};

pub const SAMPLE_RATE: f64 = 32000.0;
pub const CALL: usize = 256;

#[global_allocator]
static SHELF: shelf::Shelf = shelf::Shelf::new();

#[unsafe(no_mangle)]
pub extern "C" fn reserve(bytes: usize) -> *mut u128 {
    vec![0u128; bytes.div_ceil(16)].leak().as_mut_ptr()
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn add_note(out: *mut f32, frames: usize, overtones: *const note::Overtone, count: usize, motion: *const note::Motion) -> usize {
    unsafe { note::add(from_raw_parts_mut(out, frames), from_raw_parts(overtones, count), &*motion) }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn add_breath(out: *mut f32, frames: usize, air: *const f32, air_frames: usize, breath: *const note::Breath) -> usize {
    unsafe { note::add_breath(from_raw_parts_mut(out, frames), from_raw_parts(air, air_frames), &*breath) }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn add_strike(
    out: *mut f32,
    frames: usize,
    modes: *const strike::Mode,
    mode_count: usize,
    bands: *const strike::Band,
    band_count: usize,
    seed: u32,
) -> u32 {
    let mut random = noise::Random(seed);
    unsafe { strike::add(from_raw_parts_mut(out, frames), from_raw_parts(modes, mode_count), from_raw_parts(bands, band_count), &mut random) };
    random.0
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn fill_noise(out: *mut f32, frames: usize, fade: usize, low: f64, high: f64, seed: u32) -> u32 {
    let mut random = noise::Random(seed);
    unsafe { noise::fill_loop(from_raw_parts_mut(out, frames), fade, low, high, &mut random) };
    random.0
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn add_looped(
    out: *mut f32,
    frames: usize,
    start: usize,
    sound: *const f32,
    length: usize,
    offset: usize,
    sound_frames: usize,
    gain: f32,
) {
    let (out, sound) = unsafe { (from_raw_parts_mut(out, frames), from_raw_parts(sound, sound_frames)) };
    let (mut to, mut from, mut left) = (start % frames, offset % sound_frames, length);
    while left > 0 {
        let run = left.min(frames - to).min(sound_frames - from);
        for (target, sample) in out[to..to + run].iter_mut().zip(&sound[from..from + run]) {
            *target += sample * gain;
        }
        to = (to + run) % frames;
        from = (from + run) % sound_frames;
        left -= run;
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn place(out: *mut f32, room: *mut f32, frames: usize, start: usize, sound: *const f32, length: usize, gain: f32, send: f32) {
    let (out, room, sound) = unsafe { (from_raw_parts_mut(out, frames), from_raw_parts_mut(room, frames), from_raw_parts(sound, length)) };
    let (before, after) = sound.split_at(length.min(frames - start));
    for (from, sound) in [(start, before), (0, after)] {
        for ((sample, wet), heard) in out[from..].iter_mut().zip(&mut room[from..]).zip(sound) {
            *sample += heard * gain;
            *wet += heard * send;
        }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn add_room(left: *mut f32, right: *mut f32, send_left: *const f32, send_right: *const f32, frames: usize, room: *const room::Room) {
    unsafe {
        room::add(
            [from_raw_parts_mut(left, frames), from_raw_parts_mut(right, frames)],
            [from_raw_parts(send_left, frames), from_raw_parts(send_right, frames)],
            &*room,
        );
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn saturate(out: *mut f32, frames: usize, drive: f32, gain: f32) {
    for sample in unsafe { from_raw_parts_mut(out, frames) } {
        let x = (*sample * drive).clamp(-4.9, 4.9);
        let square = x * x;
        let above = x * (135_135.0 + square * (17_325.0 + square * (378.0 + square)));
        let below = 135_135.0 + square * (62_370.0 + square * (3_150.0 + square * 28.0));
        *sample = above / below * gain;
    }
}
