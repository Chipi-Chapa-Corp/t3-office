import type { OfficeSoundEngine, Outlet } from "../soundEngine.ts";
import { HORN } from "./controls.ts";
import { SAMPLED_AT, synthesizeEngine } from "./engineVoice.ts";
import type { Motor } from "./motor.ts";
import type { Knock, Motors } from "./motors.ts";
import { revsAt } from "./models.ts";

const HEARD_WITHIN = 45;
const EASE = 0.05;
const ENGINE = 0.17;
const HORN_LEVEL = 0.075;
const SKID = 0.075;
const SKIDS_FROM = 2.2;
const WIND = 0.05;
const THUD = 0.3;
const HARD = 9;
const PAWL = { winding: 2600, running: 3900, rings: 6, level: 0.35, seconds: 0.035 } as const;
const NOISE_SECONDS = 2;

interface Voice {
  readonly out: GainNode;
  readonly engine: AudioBufferSourceNode;
  readonly muffler: BiquadFilterNode;
  readonly body: GainNode;
  readonly skid: GainNode;
  readonly squeal: BiquadFilterNode;
  readonly horn: GainNode;
  readonly sources: readonly AudioScheduledSourceNode[];
}

type Ear = Readonly<Record<"x" | "z", number>>;

export class MotorSounds {
  readonly #sounds: () => OfficeSoundEngine;
  readonly #voices = new Map<string, Voice>();
  readonly #engines = new Map<number, AudioBuffer>();
  readonly #clicks = new Map<string, number>();
  #noise: AudioBuffer | null = null;
  #wind: GainNode | null = null;

  constructor(sounds: () => OfficeSoundEngine) {
    this.#sounds = sounds;
  }

  play(motors: Motors, knocks: readonly Knock[], ear: Ear): void {
    const outlet = this.#sounds().outlet;
    if (!outlet) {
      this.hush();
      return;
    }
    const audible = motors.all.filter((motor) => motor.isAudible && loudnessOf(motor.pose, ear) > 0);
    for (const id of this.#voices.keys()) if (!audible.some((motor) => motor.id === id)) this.#stop(id);
    for (const motor of audible) this.#tune(this.#voices.get(motor.id) ?? this.#start(motor, outlet), motor, loudnessOf(motor.pose, ear), outlet.ctx.currentTime);
    this.#blow(motors.driven, outlet);
    for (const { id, spring, isLocked, pose } of motors.all) this.#clack(id, spring ? spring.clicks : Number(!isLocked), loudnessOf(pose, ear), outlet);
    if (motors.gate) this.#clack("gate", motors.gate.notch, loudnessOf(motors.gate.at, ear), outlet);
    for (const { at: [x, z], strength } of knocks) this.#thud(outlet, Math.min(1, strength / HARD) * loudnessOf({ x, z }, ear));
  }

  hush(): void {
    for (const id of this.#voices.keys()) this.#stop(id);
    if (this.#wind) this.#wind.gain.value = 0;
  }

  #tune({ out, engine, muffler, body, skid, squeal, horn }: Voice, { speed, gain, slide, lights, model: { voice } }: Motor, loudness: number, now: number): void {
    const { revs } = revsAt(speed, gain, voice);
    const share = revs / voice.redline;
    const load = Math.max(0, Math.min(1, gain / 6));
    const slip = Math.max(0, Math.min(1, (slide - SKIDS_FROM) / 6));
    out.gain.setTargetAtTime(loudness, now, EASE);
    engine.playbackRate.setTargetAtTime(revs / SAMPLED_AT, now, EASE * 1.4);
    muffler.frequency.setTargetAtTime(260 + share * 1500 + load * 1700, now, EASE);
    body.gain.setTargetAtTime(ENGINE * (0.42 + share * 0.4 + load * 0.35), now, EASE);
    skid.gain.setTargetAtTime(SKID * slip, now, EASE * 0.6);
    squeal.frequency.setTargetAtTime(820 + slip * 420, now, EASE);
    horn.gain.setTargetAtTime(lights >= HORN ? HORN_LEVEL : 0, now, 0.012);
  }

  #start({ id, model: { voice } }: Motor, { ctx, connect }: Outlet): Voice {
    const [out, body, skid, horn, muffler, squeal] = [ctx.createGain(), ctx.createGain(), ctx.createGain(), ctx.createGain(), ctx.createBiquadFilter(), ctx.createBiquadFilter()];
    for (const { gain } of [out, body, skid, horn]) gain.value = 0;
    const engine = ctx.createBufferSource();
    engine.buffer = this.#engineOf(ctx, voice.cylinders);
    engine.loop = true;
    engine.connect(muffler).connect(body).connect(out);
    muffler.Q.value = 0.8;
    const rubber = ctx.createBufferSource();
    rubber.buffer = this.#noiseOf(ctx);
    rubber.loop = true;
    Object.assign(squeal, { type: "bandpass" });
    squeal.Q.value = 7;
    rubber.connect(squeal).connect(skid).connect(out);
    const reed = ctx.createBiquadFilter();
    reed.frequency.value = 2100;
    const reeds = voice.horn.flatMap((hertz) => [1, 1.004].map((detune) => {
      const tone = ctx.createOscillator();
      tone.type = "sawtooth";
      tone.frequency.value = hertz * detune;
      tone.connect(reed);
      return tone;
    }));
    reed.connect(horn).connect(out);
    const sources = [engine, rubber, ...reeds];
    for (const source of sources) source.start();
    connect(out);
    const made = { out, engine, muffler, body, skid, squeal, horn, sources };
    this.#voices.set(id, made);
    return made;
  }

  #stop(id: string): void {
    const { out, sources } = this.#voices.get(id)!;
    const now = out.context.currentTime;
    out.gain.setTargetAtTime(0, now, EASE);
    for (const source of sources) source.stop(now + EASE * 6);
    this.#voices.delete(id);
  }

  #blow(own: Motor | null, { ctx, connect }: Outlet): void {
    if (!own && !this.#wind) return;
    this.#wind ??= this.#openWind(ctx, connect);
    const share = own ? Math.min(1, Math.abs(own.speed) / own.model.handling.topSpeed) : 0;
    this.#wind.gain.setTargetAtTime(WIND * share * share, ctx.currentTime, EASE * 3);
  }

  #openWind(ctx: AudioContext, connect: Outlet["connect"]): GainNode {
    const [air, hollow, wind] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    air.buffer = this.#noiseOf(ctx);
    air.loop = true;
    hollow.frequency.value = 620;
    wind.gain.value = 0;
    air.connect(hollow).connect(wind);
    air.start();
    connect(wind);
    return wind;
  }

  #clack(id: string, clicks: number, loudness: number, { ctx, connect }: Outlet): void {
    const before = this.#clicks.get(id) ?? clicks;
    this.#clicks.set(id, clicks);
    if (clicks === before || loudness <= 0) return;
    const now = ctx.currentTime;
    const [pawl, tin, out] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    pawl.buffer = this.#noiseOf(ctx);
    Object.assign(tin, { type: "bandpass" });
    tin.frequency.value = clicks > before ? PAWL.winding : PAWL.running;
    tin.Q.value = PAWL.rings;
    out.gain.setValueAtTime(PAWL.level * loudness, now);
    out.gain.exponentialRampToValueAtTime(0.0001, now + PAWL.seconds);
    pawl.connect(tin).connect(out);
    connect(out);
    pawl.start(now, Math.random() * (NOISE_SECONDS - PAWL.seconds), PAWL.seconds);
  }

  #thud({ ctx, connect }: Outlet, loudness: number): void {
    if (loudness <= 0) return;
    const now = ctx.currentTime;
    const [crunch, dull, out, boom] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain(), ctx.createOscillator()];
    crunch.buffer = this.#noiseOf(ctx);
    dull.frequency.setValueAtTime(1900, now);
    dull.frequency.exponentialRampToValueAtTime(180, now + 0.16);
    boom.frequency.setValueAtTime(128, now);
    boom.frequency.exponentialRampToValueAtTime(46, now + 0.2);
    out.gain.setValueAtTime(THUD * loudness, now);
    out.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    crunch.connect(dull).connect(out);
    boom.connect(out);
    connect(out);
    crunch.start(now, Math.random() * (NOISE_SECONDS - 0.4), 0.3);
    boom.start(now);
    boom.stop(now + 0.3);
  }

  #engineOf(ctx: AudioContext, cylinders: number): AudioBuffer {
    const kept = this.#engines.get(cylinders);
    if (kept) return kept;
    const sound = synthesizeEngine(ctx.sampleRate, cylinders);
    const buffer = ctx.createBuffer(1, sound.length, ctx.sampleRate);
    buffer.copyToChannel(sound, 0);
    this.#engines.set(cylinders, buffer);
    return buffer;
  }

  #noiseOf(ctx: AudioContext): AudioBuffer {
    if (this.#noise) return this.#noise;
    this.#noise = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
    const grains = this.#noise.getChannelData(0);
    for (let i = 0; i < grains.length; i += 1) grains[i] = Math.random() * 2 - 1;
    return this.#noise;
  }
}

function loudnessOf({ x, z }: Ear, ear: Ear): number {
  return Math.max(0, 1 - Math.hypot(x - ear.x, z - ear.z) / HEARD_WITHIN) ** 1.6;
}
