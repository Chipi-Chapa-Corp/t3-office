import { type NoiseBand, type Mode, type Signal, type Strike, SAMPLE_RATE } from "./dsp.ts";
import MODULE from "./orchestra.wasm?url&inline";

interface Exports extends WebAssembly.Exports {
  readonly memory: WebAssembly.Memory;
  reserve(bytes: number): number;
  add_note(out: number, frames: number, overtones: number, count: number, motion: number): number;
  add_breath(out: number, frames: number, air: number, airFrames: number, breath: number): number;
  add_strike(out: number, frames: number, modes: number, modeCount: number, bands: number, bandCount: number, seed: number): number;
  fill_noise(out: number, frames: number, fade: number, low: number, high: number, seed: number): number;
  add_looped(out: number, frames: number, start: number, sound: number, length: number, offset: number, soundFrames: number, gain: number): void;
  place(out: number, room: number, frames: number, start: number, sound: number, length: number, gain: number, send: number): void;
  add_room(left: number, right: number, sendLeft: number, sendRight: number, frames: number, room: number): void;
  saturate(out: number, frames: number, drive: number, gain: number): void;
}

export interface Tape {
  readonly at: number;
  readonly frames: number;
}

export type Stereo = readonly [Tape, Tape];

export interface Overtone {
  readonly hz: number;
  readonly gain: number;
  readonly attack: number;
  readonly decay: number;
  readonly release: number;
  readonly phase: number;
  readonly beatHz?: number;
  readonly beatPhase?: number;
}

export interface Motion {
  readonly held: number;
  readonly vibrato?: { readonly hz: number; readonly cents: number; readonly phase: number };
  readonly slide?: { readonly cents: number; readonly seconds: number };
  readonly filter?: { readonly from: number; readonly to: number; readonly seconds: number; readonly resonance: number };
}

const NUMBERS = 1024;
const FLOAT_BYTES = 4;
const DOUBLE_BYTES = 8;

const compiled = new WebAssembly.Module(Uint8Array.from(atob(MODULE.slice(MODULE.indexOf(",") + 1)), (letter) => letter.charCodeAt(0)));

export class Orchestra {
  readonly #synth = new WebAssembly.Instance(compiled).exports as Exports;
  readonly #numbers = this.#synth.reserve(NUMBERS * DOUBLE_BYTES);

  tape(frames: number): Tape {
    return { at: this.#synth.reserve(frames * FLOAT_BYTES), frames };
  }

  read({ at, frames }: Tape): Signal {
    return new Float32Array(this.#synth.memory.buffer as ArrayBuffer, at, frames);
  }

  addNote(out: Tape, overtones: readonly Overtone[], { held, vibrato, slide, filter }: Motion): number {
    const [tones, motion] = this.#write(
      overtones.flatMap(({ hz, gain, attack, decay, release, phase, beatHz = 0, beatPhase = 0 }) => [hz, gain, attack, decay, release, phase, beatHz, beatPhase]),
      [held, vibrato?.hz ?? 0, vibrato?.cents ?? 0, vibrato?.phase ?? 0, slide?.cents ?? 0, slide?.seconds ?? 0, filter?.from ?? 0, filter?.to ?? 0, filter?.seconds ?? 0, filter?.resonance ?? 0],
    );
    return this.#synth.add_note(out.at, out.frames, tones, overtones.length, motion);
  }

  addBreath(out: Tape, air: Tape, breath: { readonly attack: number; readonly hold: number; readonly decay: number; readonly gain: number; readonly from: number }): number {
    const [at] = this.#write([breath.attack, breath.hold, breath.decay, breath.gain, breath.from], []);
    return this.#synth.add_breath(out.at, out.frames, air.at, air.frames, at);
  }

  addStrike(out: Tape, { modes, noise }: Strike, seed: number): number {
    const writeShape = ({ gain, decay, at = 0, attack = 0.0008, hold = 0 }: Mode | NoiseBand) => [gain, decay, at, attack, hold];
    const [modesAt, noiseAt] = this.#write(
      modes.flatMap((mode) => [...writeShape(mode), mode.hz, mode.fromHz ?? mode.hz, mode.glide ?? 0.02]),
      noise.flatMap((band) => [...writeShape(band), band.low, band.high]),
    );
    return this.#synth.add_strike(out.at, out.frames, modesAt, modes.length, noiseAt, noise.length, seed);
  }

  makeNoise(seconds: number, fadeSeconds: number, low: number, high: number, seed: number): { readonly noise: Tape; readonly seed: number } {
    const fade = Math.round(fadeSeconds * SAMPLE_RATE);
    const { at, frames } = this.tape(Math.round(seconds * SAMPLE_RATE));
    return { seed: this.#synth.fill_noise(at, frames, fade, low, high, seed), noise: { at, frames: frames - fade } };
  }

  addLooped(out: Tape, start: number, sound: Tape, { length = sound.frames, offset = 0, gain }: { readonly length?: number; readonly offset?: number; readonly gain: number }): void {
    this.#synth.add_looped(out.at, out.frames, start, sound.at, length, offset, sound.frames, gain);
  }

  place(out: Tape, room: Tape, start: number, sound: Tape, { length, gain, send }: { readonly length: number; readonly gain: number; readonly send: number }): void {
    this.#synth.place(out.at, room.at, out.frames, start, sound.at, length, gain, send);
  }

  addRoom([left, right]: Stereo, [sendLeft, sendRight]: Stereo, room: { readonly seconds: number; readonly bright: number; readonly gain: number; readonly low: number; readonly blend: number }): void {
    const [at] = this.#write([room.seconds, room.bright, room.gain, room.low, room.blend], []);
    this.#synth.add_room(left.at, right.at, sendLeft.at, sendRight.at, left.frames, at);
  }

  saturate(out: Tape, drive: number, gain: number): void {
    this.#synth.saturate(out.at, out.frames, drive, gain);
  }

  #write(first: readonly number[], second: readonly number[]): readonly [number, number] {
    new Float64Array(this.#synth.memory.buffer, this.#numbers, NUMBERS).set([...first, ...second]);
    return [this.#numbers, this.#numbers + first.length * DOUBLE_BYTES];
  }
}
