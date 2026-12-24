import type { OfficeLayout, VinylTrackId } from "@t3-office/protocol";
import {
  type AcousticMap,
  type AcousticPoint,
  type AcousticRoom,
  type HeardSound,
  type Listener,
  type OpenGround,
  createAcousticMap,
  getFloor,
  hearSound,
  locate,
  pickSpotOutside,
} from "./audio/acoustics.ts";
import { type AmbienceName, AMBIENCES } from "./audio/ambience.ts";
import { type Signal, SAMPLE_RATE, resampleImpulse } from "./audio/dsp.ts";
import { type CrowdName, type SoundName, type SoundRecipe, SOUNDS } from "./audio/sounds.ts";
import { type RecordLayer, type StartSynth, type Synth, type SynthResult, startWorkerSynth } from "./audio/synth.ts";
import { TENSION_LAYER_NAMES, getLayerGain, getTension } from "./audio/tension.ts";

export interface AudioMixerVolumes {
  readonly master: number;
  readonly weather: number;
  readonly music: number;
  readonly sfx: number;
}

export interface PlayOptions {
  readonly at?: AcousticPoint;
  readonly gain?: number;
  readonly semitones?: number;
  readonly variant?: number;
}

export interface Surroundings {
  readonly rain: number;
  readonly day: number;
  readonly car: AcousticPoint | null;
  readonly fire: AcousticPoint | null;
  readonly workstation: AcousticPoint | null;
}

export interface Jukebox {
  readonly track: VinylTrackId;
  readonly at: AcousticPoint;
}

type VoiceBusName = "weather" | "sfx";
type BusName = VoiceBusName | "music";

interface Strip {
  readonly tone: BiquadFilterNode;
  readonly level: GainNode;
  readonly pan: StereoPannerNode;
  readonly echo: GainNode;
}

interface Voice {
  readonly strip: Strip;
  source: AudioBufferSourceNode | null;
  loudness: number;
}

interface Placed {
  readonly strip: Strip;
  heard: HeardSound;
}

interface Loop extends Placed {
  readonly source: AudioBufferSourceNode;
}

interface SpinningLayer {
  readonly source: AudioBufferSourceNode;
  readonly level: GainNode;
  gain: number;
}

interface Deck extends Placed {
  readonly startedAt: number;
  readonly layers: Map<RecordLayer, SpinningLayer>;
}

interface Mixer {
  readonly ctx: AudioContext;
  readonly synth: Synth;
  readonly master: GainNode;
  readonly buses: Readonly<Record<BusName, GainNode>>;
  readonly echo: ConvolverNode;
  readonly echoSend: GainNode;
  readonly voices: Readonly<Record<VoiceBusName, Voice[]>>;
}

export const DEFAULT_AUDIO_MIXER_VOLUMES: AudioMixerVolumes = {
  master: 1,
  weather: 0.37,
  music: 0.85,
  sfx: 1,
};

const AUDIO_MIXER_STORAGE_KEY = "t3-office:audio-mixer:v2";
const AUDIO_MUTED_STORAGE_KEY = "t3-office:audio-muted:v1";
const MASTER_HEADROOM = 0.85;
const MAX_VOICES_PER_BUS = 24;
const INAUDIBLE = 10 ** (-75 / 20);
const CROWD_MEMORY_SECONDS = 0.7;
const CROWD_MASKING = 0.1;
const JUKEBOX_REACH = 70;
const JUKEBOX_GAIN = 0.6;
const NEEDLE_LEAD_SECONDS = 0.05;
const TENSION_GLIDE_SECONDS = 4;
const LOOP_FADE_SECONDS = 0.35;
const STEP_SOUNDS = { wood: "stepWood", stone: "stepStone", grass: "stepGrass" } as const;
const RIGHT_HERE: HeardSound = { gain: 1, pan: 0, cutoff: 15000, echo: 0.2, delay: 0 };

function saveAudioSetting(key: string, value: AudioMixerVolumes | boolean): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    void 0;
  }
}

function loadAudioMuted(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(AUDIO_MUTED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function clampVolume(v: unknown, fallback: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

export function loadAudioMixerVolumes(): AudioMixerVolumes {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(AUDIO_MIXER_STORAGE_KEY) : null;
    if (!raw) return DEFAULT_AUDIO_MIXER_VOLUMES;
    const parsed = JSON.parse(raw) as Partial<AudioMixerVolumes>;
    return {
      master: clampVolume(parsed.master, DEFAULT_AUDIO_MIXER_VOLUMES.master),
      weather: clampVolume(parsed.weather, DEFAULT_AUDIO_MIXER_VOLUMES.weather),
      music: clampVolume(parsed.music, DEFAULT_AUDIO_MIXER_VOLUMES.music),
      sfx: clampVolume(parsed.sfx, DEFAULT_AUDIO_MIXER_VOLUMES.sfx),
    };
  } catch {
    return DEFAULT_AUDIO_MIXER_VOLUMES;
  }
}

function toAudioBuffer(ctx: BaseAudioContext, channels: readonly Signal[], sampleRate = SAMPLE_RATE): AudioBuffer {
  const buffer = ctx.createBuffer(channels.length, channels[0]!.length, sampleRate);
  channels.forEach((channel, index) => buffer.copyToChannel(channel, index));
  return buffer;
}

function randomBetween(from: number, to: number): number {
  return from + (to - from) * Math.random();
}

export class OfficeSoundEngine {
  readonly #startSynth: StartSynth;
  readonly #masterVolumeFollowers = new Set<(volume: number) => void>();
  readonly #takes = new Map<SoundName, readonly AudioBuffer[]>();
  readonly #lastTake = new Map<SoundName, number>();
  readonly #lastStart = new Map<SoundName, number>();
  readonly #crowds = new Map<CrowdName, { readonly power: number; readonly at: number }>();
  readonly #ambienceBuffers = new Map<AmbienceName, AudioBuffer>();
  readonly #orderedAmbiences = new Set<AmbienceName>();
  readonly #loops = new Map<AmbienceName, Loop>();
  #mixer: Mixer | null = null;
  #muted = loadAudioMuted();
  #volumes: AudioMixerVolumes = loadAudioMixerVolumes();
  #map: AcousticMap | null = null;
  #listener: Listener = { x: 0, z: 0, yaw: 0 };
  #jukebox: Jukebox | null = null;
  readonly #recordLayers = new Map<RecordLayer, AudioBuffer>();
  readonly #orderedLayers = new Set<RecordLayer>();
  #deck: Deck | null = null;
  #shops: readonly AcousticRoom[] = [];
  #tension = 0;
  #nextCallAt = 0;
  #nextThunderAt = Infinity;

  constructor(startSynth: StartSynth = startWorkerSynth) {
    this.#startSynth = startSynth;
  }

  unlock(): void {
    if (this.#mixer) {
      this.#syncPower();
      return;
    }
    if (!window.AudioContext) return;
    this.#mixer = this.#createMixer(new window.AudioContext({ latencyHint: "balanced" }));
    this.#mixer.synth.order({ kind: "sounds" });
    this.#syncJukebox();
    document.addEventListener("visibilitychange", this.#syncPower);
    this.#syncPower();
  }

  #createMixer(ctx: AudioContext): Mixer {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;
    compressor.connect(ctx.destination);

    const createGain = (value: number, output: AudioNode): GainNode => {
      const node = ctx.createGain();
      node.gain.value = value;
      node.connect(output);
      return node;
    };
    const master = createGain(0, compressor);
    master.gain.linearRampToValueAtTime(MASTER_HEADROOM * this.#volumes.master, ctx.currentTime + 0.65);

    const echo = ctx.createConvolver();
    echo.normalize = false;
    echo.connect(master);
    const { weather, music, sfx } = this.#volumes;
    return {
      ctx,
      synth: this.#startSynth((result) => this.#receive(result)),
      master,
      buses: { weather: createGain(weather, master), music: createGain(music, master), sfx: createGain(sfx, master) },
      echo,
      echoSend: createGain(sfx, echo),
      voices: { weather: [], sfx: [] },
    };
  }

  readonly #syncPower = (): void => {
    if (!this.#mixer) return;
    const { ctx } = this.#mixer;
    const shouldRun = !this.#muted && !document.hidden;
    if (shouldRun && ctx.state === "suspended") void ctx.resume();
    if (!shouldRun && ctx.state === "running") void ctx.suspend();
  };

  #receive(result: SynthResult): void {
    if (!this.#mixer) return;
    const { ctx, echo } = this.#mixer;
    if (result.kind === "sound") {
      this.#takes.set(result.name, result.takes.map((take) => toAudioBuffer(ctx, [take])));
      return;
    }
    if (result.kind === "echo") {
      const impulses = result.channels.map((channel) => resampleImpulse(channel, ctx.sampleRate));
      echo.buffer = toAudioBuffer(ctx, impulses, ctx.sampleRate);
      return;
    }
    const buffer = toAudioBuffer(ctx, result.channels);
    if (result.kind === "ambience") {
      this.#ambienceBuffers.set(result.name, buffer);
    } else if (result.name === this.#jukebox?.track) {
      this.#recordLayers.set(result.layer, buffer);
      this.#syncJukebox();
    }
  }

  setMuted(muted: boolean): void {
    this.#muted = muted;
    saveAudioSetting(AUDIO_MUTED_STORAGE_KEY, muted);
    this.#notifyMasterVolumeFollowers();
    this.#syncPower();
  }

  isMuted(): boolean {
    return this.#muted;
  }

  followMasterVolume(follower: (volume: number) => void): () => void {
    this.#masterVolumeFollowers.add(follower);
    follower(this.#audibleMasterVolume());
    return () => {
      this.#masterVolumeFollowers.delete(follower);
    };
  }

  #audibleMasterVolume(): number {
    return this.#muted ? 0 : this.#volumes.master;
  }

  #notifyMasterVolumeFollowers(): void {
    for (const follower of this.#masterVolumeFollowers) {
      follower(this.#audibleMasterVolume());
    }
  }

  getMixerVolumes(): AudioMixerVolumes {
    return this.#volumes;
  }

  setMixerVolumes(partial: Partial<AudioMixerVolumes>): AudioMixerVolumes {
    const next: AudioMixerVolumes = {
      master: clampVolume(partial.master ?? this.#volumes.master, this.#volumes.master),
      weather: clampVolume(partial.weather ?? this.#volumes.weather, this.#volumes.weather),
      music: clampVolume(partial.music ?? this.#volumes.music, this.#volumes.music),
      sfx: clampVolume(partial.sfx ?? this.#volumes.sfx, this.#volumes.sfx),
    };
    this.#volumes = next;
    saveAudioSetting(AUDIO_MIXER_STORAGE_KEY, next);
    this.#notifyMasterVolumeFollowers();
    if (this.#mixer) {
      const { ctx, master, buses, echoSend } = this.#mixer;
      const glide = (node: GainNode, value: number) => node.gain.setTargetAtTime(value, ctx.currentTime, 0.04);
      master.gain.cancelScheduledValues(ctx.currentTime);
      glide(master, MASTER_HEADROOM * next.master);
      glide(buses.weather, next.weather);
      glide(buses.music, next.music);
      glide(buses.sfx, next.sfx);
      glide(echoSend, next.sfx);
    }
    return next;
  }

  setLayout(layout: OfficeLayout): void {
    this.#map = createAcousticMap(layout, this.#shops);
    this.#tension = getTension(layout.rooms.length);
  }

  setShops(shops: readonly AcousticRoom[]): void {
    this.#shops = shops;
    if (this.#map) this.#map = { ...this.#map, shops };
  }

  listenFrom(listener: Listener): void {
    this.#listener = listener;
  }

  #createStrip({ ctx, buses, echoSend }: Mixer, bus: BusName): Strip {
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    const level = ctx.createGain();
    level.gain.value = 0;
    const pan = ctx.createStereoPanner();
    const echo = ctx.createGain();
    echo.gain.value = 0;
    tone.connect(level).connect(pan).connect(buses[bus]);
    tone.connect(echo).connect(echoSend);
    return { tone, level, pan, echo };
  }

  #claimVoice(mixer: Mixer, bus: VoiceBusName, loudness: number): Voice | null {
    const voices = mixer.voices[bus];
    const free = voices.find((voice) => !voice.source);
    if (free) return free;
    if (voices.length < MAX_VOICES_PER_BUS) {
      const voice: Voice = { strip: this.#createStrip(mixer, bus), source: null, loudness };
      voices.push(voice);
      return voice;
    }
    const quietest = voices.reduce((a, b) => (a.loudness <= b.loudness ? a : b));
    if (quietest.loudness >= loudness) return null;
    quietest.source?.stop();
    return quietest;
  }

  play(name: SoundName, { at, gain = 1, semitones = 0, variant }: PlayOptions = {}): void {
    const takes = this.#takes.get(name);
    if (!takes || this.#mixer?.ctx.state !== "running") return;
    const recipe: SoundRecipe = SOUNDS[name];
    const sinceLast = this.#mixer.ctx.currentTime - (this.#lastStart.get(name) ?? -Infinity);
    if (sinceLast < (recipe.rest ?? 0)) return;
    const heard = at && this.#map ? hearSound(this.#map, this.#listener, at, recipe.reach) : RIGHT_HERE;
    if (!heard) return;
    const presence = heard.gain * gain * this.#blendIn(recipe, heard.gain * gain * 10 ** (recipe.level / 20));
    const loudness = presence * 10 ** (recipe.level / 20);
    if (loudness < INAUDIBLE) return;
    const voice = this.#claimVoice(this.#mixer, recipe.bus ?? "sfx", loudness);
    if (!voice) return;

    const { ctx } = this.#mixer;
    this.#lastStart.set(name, ctx.currentTime);
    const start = ctx.currentTime + heard.delay;
    const sway = recipe.isTuned ? 0 : 1;
    const { tone, level, pan, echo } = voice.strip;
    const dry = presence * (1 + sway * randomBetween(-0.12, 0.12));
    tone.frequency.setValueAtTime(heard.cutoff, start);
    level.gain.setValueAtTime(dry, start);
    pan.pan.setValueAtTime(heard.pan, start);
    echo.gain.setValueAtTime(((recipe.echo ?? 1) * heard.echo * presence) / heard.gain, start);

    const source = ctx.createBufferSource();
    source.buffer = takes[this.#pickTake(name, takes.length, variant)]!;
    source.playbackRate.value = 2 ** ((semitones + sway * randomBetween(-0.45, 0.45)) / 12);
    source.connect(tone);
    source.onended = () => {
      source.disconnect();
      if (voice.source === source) voice.source = null;
    };
    voice.source = source;
    voice.loudness = loudness;
    source.start(start);
  }

  #blendIn({ crowd }: SoundRecipe, loudness: number): number {
    if (!crowd || !this.#mixer) return 1;
    const now = this.#mixer.ctx.currentTime;
    const { power, at } = this.#crowds.get(crowd) ?? { power: 0, at: now };
    const recent = power * Math.exp((at - now) / CROWD_MEMORY_SECONDS);
    if (loudness ** 2 < recent * CROWD_MASKING) return 0;
    const share = 1 / Math.sqrt(1 + recent / loudness ** 2);
    this.#crowds.set(crowd, { power: recent + (loudness * share) ** 2, at: now });
    return share;
  }

  playStep(at: AcousticPoint, openGround: OpenGround, gain = 1): void {
    if (this.#map) this.play(STEP_SOUNDS[getFloor(this.#map, at, openGround)], { at, gain });
  }

  #pickTake(name: SoundName, count: number, variant: number | undefined): number {
    if (variant !== undefined) return variant % count;
    const last = this.#lastTake.get(name);
    const roll = Math.floor(Math.random() * (last === undefined ? count : count - 1));
    const take = last !== undefined && count > 1 && roll >= last ? roll + 1 : roll;
    this.#lastTake.set(name, take);
    return take;
  }

  updateSurroundings({ rain, day, car, fire, workstation }: Surroundings): void {
    if (!this.#mixer || !this.#map) return;
    const isOutside = locate(this.#map, this.#listener) === "outside";
    const everywhere = (gain: number, indoorGain: number, indoorCutoff: number): HeardSound => ({
      ...RIGHT_HERE,
      gain: isOutside ? gain : gain * indoorGain,
      cutoff: isOutside ? RIGHT_HERE.cutoff : indoorCutoff,
      echo: 0,
    });
    const calm = Math.max(0, 1 - rain * 1.6);
    this.#syncAmbience("rain", "weather", rain > 0.01 ? everywhere(rain, 0.55, 1900) : null);
    this.#syncAmbience("breeze", "weather", calm > 0.05 ? everywhere(calm * (0.45 + 0.55 * day), 0.16, 700) : null);
    this.#syncAmbience("car", "weather", car && this.#hear(car, AMBIENCES.car.reach));
    this.#syncAmbience("hearth", "sfx", fire && this.#hear(fire, AMBIENCES.hearth.reach));
    this.#syncAmbience("workstation", "sfx", workstation && this.#hear(workstation, AMBIENCES.workstation.reach));
    this.#syncJukebox();
    this.#callOfNature(this.#mixer.ctx.currentTime, this.#map, rain, day);
  }

  #hear(point: AcousticPoint, reach: number): HeardSound | null {
    return this.#map && hearSound(this.#map, this.#listener, point, reach);
  }

  #callOfNature(now: number, map: AcousticMap, rain: number, day: number): void {
    if (rain <= 0.35) this.#nextThunderAt = Infinity;
    else if (this.#nextThunderAt === Infinity) this.#nextThunderAt = now + randomBetween(7, 14);
    const spot = (from: number, to: number) =>
      pickSpotOutside(map, this.#listener, Math.random() * Math.PI * 2, randomBetween(from, to));
    if (now >= this.#nextThunderAt) {
      this.#nextThunderAt = now + randomBetween(18, 38);
      this.play("thunder", { at: spot(30, 90), gain: 0.4 + rain * 0.6 });
    }
    if (now < this.#nextCallAt) return;
    const isBirdsong = day > 0.35;
    this.#nextCallAt = now + (isBirdsong ? randomBetween(2.2, 8) : randomBetween(0.7, 2.6));
    if (rain < 0.3) this.play(isBirdsong ? "bird" : "cricket", { at: spot(9, 32) });
  }

  #syncAmbience(name: AmbienceName, bus: BusName, heard: HeardSound | null): void {
    if (!this.#mixer) return;
    if (!heard) {
      this.#stopLoop(name);
      return;
    }
    const buffer = this.#ambienceBuffers.get(name);
    if (buffer) {
      this.#tune(this.#loops.get(name) ?? this.#startLoop(this.#mixer, name, bus, buffer, Math.random() * buffer.duration), heard);
    } else if (!this.#orderedAmbiences.has(name)) {
      this.#orderedAmbiences.add(name);
      this.#mixer.synth.order({ kind: "ambience", name });
    }
  }

  setJukebox(jukebox: Jukebox | null): void {
    const playedTrack = this.#jukebox?.track;
    this.#jukebox = jukebox;
    if (jukebox?.track !== playedTrack) {
      this.#liftNeedle();
      this.#recordLayers.clear();
      this.#orderedLayers.clear();
    }
    this.#syncJukebox();
  }

  #syncJukebox(): void {
    if (!this.#mixer || !this.#jukebox) return;
    const { track, at } = this.#jukebox;
    const gains = new Map<RecordLayer, number>([["record", 1 - this.#tension * 0.15]]);
    for (const layer of TENSION_LAYER_NAMES) gains.set(layer, getLayerGain(layer, this.#tension));
    for (const [layer, gain] of gains) {
      if (gain === 0 || this.#orderedLayers.has(layer)) continue;
      this.#orderedLayers.add(layer);
      this.#mixer.synth.order({ kind: "track", name: track, layer });
    }
    const record = this.#recordLayers.get("record");
    if (!record) return;
    const heard = this.#map ? this.#hear(at, JUKEBOX_REACH) : RIGHT_HERE;
    if (!heard) {
      this.#liftNeedle();
      return;
    }
    this.#deck ??= this.#dropNeedle(this.#mixer, record);
    this.#tune(this.#deck, { ...heard, gain: heard.gain * JUKEBOX_GAIN, echo: heard.echo * JUKEBOX_GAIN * 0.5 });
    for (const [layer, gain] of gains) this.#blendLayer(this.#mixer.ctx, this.#deck, layer, gain);
  }

  #dropNeedle(mixer: Mixer, record: AudioBuffer): Deck {
    const sharedPosition = (Date.now() / 1000) % record.duration;
    const startedAt = mixer.ctx.currentTime - sharedPosition;
    return { ...this.#placeStrip(mixer, "music"), startedAt, layers: new Map() };
  }

  #blendLayer(ctx: AudioContext, { strip, startedAt, layers }: Deck, layer: RecordLayer, gain: number): void {
    const buffer = this.#recordLayers.get(layer);
    let spinning = layers.get(layer);
    if (!buffer || (gain === 0 && !spinning)) return;
    if (!spinning) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const level = ctx.createGain();
      level.gain.value = 0;
      source.connect(level).connect(strip.tone);
      source.onended = () => level.disconnect();
      const start = ctx.currentTime + NEEDLE_LEAD_SECONDS;
      source.start(start, (start - startedAt) % buffer.duration);
      spinning = { source, level, gain: 0 };
      layers.set(layer, spinning);
    }
    if (spinning.gain === gain) return;
    spinning.gain = gain;
    const glide = layer === "record" && this.#tension === 0 ? LOOP_FADE_SECONDS / 4 : TENSION_GLIDE_SECONDS;
    spinning.level.gain.setTargetAtTime(gain, ctx.currentTime, glide);
    if (gain > 0) return;
    spinning.source.stop(ctx.currentTime + TENSION_GLIDE_SECONDS * 6);
    layers.delete(layer);
  }

  #liftNeedle(): void {
    if (!this.#deck) return;
    const { strip, layers } = this.#deck;
    this.#deck = null;
    this.#fadeStrip(strip, Array.from(layers.values(), ({ source }) => source));
  }

  #placeStrip(mixer: Mixer, bus: BusName): Placed {
    const strip = this.#createStrip(mixer, bus);
    return { strip, heard: { gain: 0, pan: 0, cutoff: strip.tone.frequency.value, echo: 0, delay: 0 } };
  }

  #fadeStrip(strip: Strip, sources: readonly AudioBufferSourceNode[]): void {
    if (!this.#mixer) return;
    const now = this.#mixer.ctx.currentTime;
    for (const { gain } of [strip.level, strip.echo]) {
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(0, now, LOOP_FADE_SECONDS / 4);
    }
    for (const source of sources) {
      source.stop(now + LOOP_FADE_SECONDS);
      source.onended = () => {
        strip.pan.disconnect();
        strip.echo.disconnect();
      };
    }
  }

  #startLoop(mixer: Mixer, name: AmbienceName, bus: BusName, buffer: AudioBuffer, offset: number): Loop {
    const source = mixer.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const loop: Loop = { ...this.#placeStrip(mixer, bus), source };
    source.connect(loop.strip.tone);
    source.start(0, offset);
    this.#loops.set(name, loop);
    return loop;
  }

  #tune(placed: Placed, heard: HeardSound): void {
    if (!this.#mixer) return;
    const now = this.#mixer.ctx.currentTime;
    const { strip, heard: previous } = placed;
    if (heard.cutoff !== previous.cutoff) strip.tone.frequency.setTargetAtTime(heard.cutoff, now, 0.1);
    if (heard.gain !== previous.gain) strip.level.gain.setTargetAtTime(heard.gain, now, 0.12);
    if (heard.pan !== previous.pan) strip.pan.pan.setTargetAtTime(heard.pan, now, 0.1);
    if (heard.echo !== previous.echo) strip.echo.gain.setTargetAtTime(heard.echo, now, 0.12);
    placed.heard = heard;
  }

  #stopLoop(name: AmbienceName): void {
    const loop = this.#loops.get(name);
    if (!loop) return;
    this.#loops.delete(name);
    this.#fadeStrip(loop.strip, [loop.source]);
  }

  dispose(): void {
    document.removeEventListener("visibilitychange", this.#syncPower);
    if (!this.#mixer) return;
    this.#mixer.synth.dispose();
    void this.#mixer.ctx.close();
    this.#mixer = null;
    this.#loops.clear();
    this.#takes.clear();
    this.#ambienceBuffers.clear();
    this.#orderedAmbiences.clear();
    this.#deck = null;
    this.#recordLayers.clear();
    this.#orderedLayers.clear();
  }
}
