import type { Ring } from "../audio/rings.ts";
import type { Channel, OfficeSoundEngine, Whence } from "../soundEngine.ts";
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
  readonly channel: Channel;
  readonly out: GainNode;
  readonly engine: AudioBufferSourceNode;
  readonly muffler: BiquadFilterNode;
  readonly body: GainNode;
  readonly skid: GainNode;
  readonly squeal: BiquadFilterNode;
  readonly horn: GainNode;
  readonly sources: readonly AudioScheduledSourceNode[];
}

type Spot = Readonly<Record<"x" | "z", number>>;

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

  play(motors: Motors, knocks: readonly Knock[]): void {
    const sounds = this.#sounds();
    const audible = motors.all.filter((motor) => motor.isAudible && sounds.isHeard(heardFrom(motor)));
    for (const id of this.#voices.keys()) if (!audible.some((motor) => motor.id === id)) this.#stop(id);
    for (const motor of audible) {
      const voice = this.#voices.get(motor.id) ?? this.#start(motor, sounds);
      if (voice) this.#tune(voice, motor);
    }
    this.#blow(motors.driven, sounds);
    for (const { id, spring, isLocked, pose } of motors.all) this.#clack(id, spring ? spring.clicks : Number(!isLocked), pose, sounds);
    if (motors.gate) this.#clack("gate", motors.gate.notch, motors.gate.at, sounds);
    for (const { at: [x, z], strength } of knocks) sounds.at({ x, z }, HEARD_WITHIN).play(this.#thud, Math.min(1, strength / HARD));
  }

  hush(): void {
    for (const id of this.#voices.keys()) this.#stop(id);
    if (this.#wind) this.#wind.gain.value = 0;
  }

  #tune({ channel, out, engine, muffler, body, skid, squeal, horn }: Voice, motor: Motor): void {
    const { speed, gain, slide, lights, model: { voice } } = motor;
    const now = channel.ctx.currentTime;
    const { revs } = revsAt(speed, gain, voice);
    const share = revs / voice.redline;
    const load = Math.max(0, Math.min(1, gain / 6));
    const slip = Math.max(0, Math.min(1, (slide - SKIDS_FROM) / 6));
    channel.place(heardFrom(motor));
    out.gain.setTargetAtTime(1, now, EASE);
    engine.playbackRate.setTargetAtTime(revs / SAMPLED_AT, now, EASE * 1.4);
    muffler.frequency.setTargetAtTime(260 + share * 1500 + load * 1700, now, EASE);
    body.gain.setTargetAtTime(ENGINE * (0.42 + share * 0.4 + load * 0.35), now, EASE);
    skid.gain.setTargetAtTime(SKID * slip, now, EASE * 0.6);
    squeal.frequency.setTargetAtTime(820 + slip * 420, now, EASE);
    horn.gain.setTargetAtTime(lights >= HORN ? HORN_LEVEL : 0, now, 0.012);
  }

  #start(motor: Motor, sounds: OfficeSoundEngine): Voice | null {
    const { id, model: { voice } } = motor;
    const channel = sounds.open(heardFrom(motor));
    if (!channel) return null;
    const { ctx, input } = channel;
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
    engine.onended = channel.close;
    out.connect(input);
    const made = { channel, out, engine, muffler, body, skid, squeal, horn, sources };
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

  #blow(own: Motor | null, sounds: OfficeSoundEngine): void {
    if (own) this.#wind ??= this.#openWind(sounds);
    if (!this.#wind) return;
    const share = own ? Math.min(1, Math.abs(own.speed) / own.model.handling.topSpeed) : 0;
    this.#wind.gain.setTargetAtTime(WIND * share * share, this.#wind.context.currentTime, EASE * 3);
  }

  #openWind(sounds: OfficeSoundEngine): GainNode | null {
    const channel = sounds.open();
    if (!channel) return null;
    const { ctx, input } = channel;
    const [air, hollow, wind] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    air.buffer = this.#noiseOf(ctx);
    air.loop = true;
    hollow.frequency.value = 620;
    wind.gain.value = 0;
    air.connect(hollow).connect(wind).connect(input);
    air.start();
    return wind;
  }

  #clack(id: string, clicks: number, { x, z }: Spot, sounds: OfficeSoundEngine): void {
    const before = this.#clicks.get(id) ?? clicks;
    this.#clicks.set(id, clicks);
    if (clicks !== before) sounds.at({ x, z }, HEARD_WITHIN).play(clicks > before ? this.#windPawl : this.#runPawl);
  }

  #pawl(ctx: BaseAudioContext, volume: number, pitch: number): AudioNode {
    const now = ctx.currentTime;
    const [pawl, tin, out] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    pawl.buffer = this.#noiseOf(ctx);
    Object.assign(tin, { type: "bandpass" });
    tin.frequency.value = pitch;
    tin.Q.value = PAWL.rings;
    out.gain.setValueAtTime(PAWL.level * volume, now);
    out.gain.exponentialRampToValueAtTime(0.0001, now + PAWL.seconds);
    pawl.connect(tin).connect(out);
    pawl.start(now, Math.random() * (NOISE_SECONDS - PAWL.seconds), PAWL.seconds);
    return out;
  }

  readonly #windPawl: Ring = (ctx, volume) => this.#pawl(ctx, volume, PAWL.winding);
  readonly #runPawl: Ring = (ctx, volume) => this.#pawl(ctx, volume, PAWL.running);

  readonly #thud: Ring = (ctx, volume) => {
    const now = ctx.currentTime;
    const [crunch, dull, out, boom] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain(), ctx.createOscillator()];
    crunch.buffer = this.#noiseOf(ctx);
    dull.frequency.setValueAtTime(1900, now);
    dull.frequency.exponentialRampToValueAtTime(180, now + 0.16);
    boom.frequency.setValueAtTime(128, now);
    boom.frequency.exponentialRampToValueAtTime(46, now + 0.2);
    out.gain.setValueAtTime(THUD * volume, now);
    out.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    crunch.connect(dull).connect(out);
    boom.connect(out);
    crunch.start(now, Math.random() * (NOISE_SECONDS - 0.4), 0.3);
    boom.start(now);
    boom.stop(now + 0.3);
    return out;
  };

  #engineOf(ctx: BaseAudioContext, cylinders: number): AudioBuffer {
    const kept = this.#engines.get(cylinders);
    if (kept) return kept;
    const sound = synthesizeEngine(ctx.sampleRate, cylinders);
    const buffer = ctx.createBuffer(1, sound.length, ctx.sampleRate);
    buffer.copyToChannel(sound, 0);
    this.#engines.set(cylinders, buffer);
    return buffer;
  }

  #noiseOf(ctx: BaseAudioContext): AudioBuffer {
    if (this.#noise) return this.#noise;
    this.#noise = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
    const grains = this.#noise.getChannelData(0);
    for (let i = 0; i < grains.length; i += 1) grains[i] = Math.random() * 2 - 1;
    return this.#noise;
  }
}

function heardFrom({ pose: { x, z } }: Motor): Whence {
  return { at: { x, z }, reach: HEARD_WITHIN };
}
