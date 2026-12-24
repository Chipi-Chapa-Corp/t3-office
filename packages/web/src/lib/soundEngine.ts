import type { OfficeLayout, VinylTrackId } from "@t3-office/protocol";
import { soundClaw } from "./arcade/clawSound.ts";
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
import { type Broadcast, Loudspeakers } from "./boombox/loudspeakers.ts";
import { Instruments } from "./guitar/instruments.ts";
import { type MakeNoise, makeNoise } from "./soundNoise.ts";
import type { Material } from "./things/goodKinds.ts";
import { TOUCHES } from "./things/touches.ts";
import { snipHair } from "./world/snip.ts";

export interface AudioMixerVolumes {
  readonly master: number;
  readonly weather: number;
  readonly music: number;
  readonly sfx: number;
}

export interface CueOptions {
  readonly at?: AcousticPoint;
  readonly gain?: number;
  readonly semitones?: number;
  readonly variant?: number;
}

export interface Surroundings {
  readonly isSheltered: boolean;
  readonly hush: number;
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

interface RampPoint {
  readonly value: number;
  readonly timeOffset: number;
}

interface ToneSpec {
  readonly ctx: BaseAudioContext;
  readonly type: OscillatorType;
  readonly start: number;
  readonly duration: number;
  readonly freqStart: number;
  readonly freqMid?: RampPoint;
  readonly freqEnd?: number;
  readonly peak: number;
  readonly attack: number;
  readonly reverb: boolean;
  readonly target?: AudioNode;
}

interface NoiseSpec {
  readonly ctx: BaseAudioContext;
  readonly buffer: AudioBuffer;
  readonly filterType: BiquadFilterType;
  readonly start: number;
  readonly duration: number;
  readonly freqStart: number;
  readonly freqMid?: RampPoint;
  readonly freqEnd?: number;
  readonly q: number;
  readonly peak: number;
  readonly attack: number;
  readonly reverb: boolean;
  readonly target?: AudioNode;
}

export interface Outlet {
  readonly ctx: AudioContext;
  readonly connect: (node: AudioNode) => void;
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
  readonly master: GainNode;
  readonly buses: Readonly<Record<BusName, GainNode>>;
  readonly echo: ConvolverNode;
  readonly echoSend: GainNode;
  readonly faintEcho: GainNode;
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
const TRAM_BELL_REACH = 60;
const HONK_REACH = 45;
const TOWER_BELL_REACH = 160;
const BURNER_REACH = 60;
const RALLY_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;
const FAINT_ECHO = 0.02;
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

function toAudioBuffer(channels: readonly Signal[], sampleRate = SAMPLE_RATE): AudioBuffer {
  const buffer = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0]!.length, sampleRate });
  channels.forEach((channel, index) => buffer.copyToChannel(channel, index));
  return buffer;
}

function randomBetween(from: number, to: number): number {
  return from + (to - from) * Math.random();
}

export function startBrowserAudioService(): void {
  if (window.isSecureContext) navigator.mediaDevices.enumerateDevices().catch(() => undefined);
}

export class OfficeSoundEngine {
  readonly #makeNoise: MakeNoise;
  readonly #startSynth: StartSynth;
  readonly #masterVolumeFollowers = new Set<(volume: number) => void>();
  readonly #takes = new Map<SoundName, readonly AudioBuffer[]>();
  readonly #lastTake = new Map<SoundName, number>();
  readonly #lastStart = new Map<SoundName, number>();
  readonly #crowds = new Map<CrowdName, { readonly power: number; readonly at: number }>();
  readonly #ambienceBuffers = new Map<AmbienceName, AudioBuffer>();
  readonly #orderedAmbiences = new Set<AmbienceName>();
  readonly #loops = new Map<AmbienceName, Loop>();
  readonly #instruments = new Instruments();
  readonly #loudspeakers = new Loudspeakers();
  #synth: Synth | null = null;
  #roomEcho: readonly Signal[] | null = null;
  #whiteNoise: AudioBuffer | null = null;
  #brownNoise: AudioBuffer | null = null;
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

  constructor(noise: MakeNoise = makeNoise, startSynth: StartSynth = startWorkerSynth) {
    this.#makeNoise = noise;
    this.#startSynth = startSynth;
  }

  warmUp(): void {
    if (this.#synth || this.#muted) return;
    this.#synth = this.#startSynth((result) => this.#receive(result));
    this.#synth.order({ kind: "sounds" });
    this.#orderRecord();
  }

  unlock(): void {
    if (this.#mixer) {
      this.#syncPower();
      return;
    }
    if (!window.AudioContext) return;
    const mixer = this.#createMixer(new window.AudioContext({ latencyHint: "playback" }));
    this.#mixer = mixer;
    this.#soundRooms();
    this.#makeNoise(mixer.ctx.sampleRate, (name, channels) => {
      const buffer = toAudioBuffer(channels, mixer.ctx.sampleRate);
      if (name === "white") this.#whiteNoise = buffer;
      else this.#brownNoise = buffer;
    });
    this.warmUp();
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
    const echoSend = createGain(sfx, echo);
    return {
      ctx,
      master,
      buses: { weather: createGain(weather, master), music: createGain(music, master), sfx: createGain(sfx, master) },
      echo,
      echoSend,
      faintEcho: createGain(FAINT_ECHO, echoSend),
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
    if (result.kind === "sound") {
      this.#takes.set(result.name, result.takes.map((take) => toAudioBuffer([take])));
      return;
    }
    if (result.kind === "echo") {
      this.#roomEcho = result.channels;
      this.#soundRooms();
      return;
    }
    const buffer = toAudioBuffer(result.channels);
    if (result.kind === "ambience") {
      this.#ambienceBuffers.set(result.name, buffer);
    } else if (result.name === this.#jukebox?.track) {
      this.#recordLayers.set(result.layer, buffer);
      this.#syncJukebox();
    }
  }

  #soundRooms(): void {
    if (!this.#mixer || !this.#roomEcho) return;
    const { ctx, echo } = this.#mixer;
    echo.buffer = toAudioBuffer(this.#roomEcho.map((channel) => resampleImpulse(channel, ctx.sampleRate)), ctx.sampleRate);
  }

  setMuted(muted: boolean): void {
    this.#muted = muted;
    saveAudioSetting(AUDIO_MUTED_STORAGE_KEY, muted);
    this.#notifyMasterVolumeFollowers();
    if (this.#mixer) this.warmUp();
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

  cue(name: SoundName, { at, gain = 1, semitones = 0, variant }: CueOptions = {}): void {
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
    if (this.#map) this.cue(STEP_SOUNDS[getFloor(this.#map, at, openGround)], { at, gain });
  }

  #pickTake(name: SoundName, count: number, variant: number | undefined): number {
    if (variant !== undefined) return variant % count;
    const last = this.#lastTake.get(name);
    const roll = Math.floor(Math.random() * (last === undefined ? count : count - 1));
    const take = last !== undefined && count > 1 && roll >= last ? roll + 1 : roll;
    this.#lastTake.set(name, take);
    return take;
  }

  updateSurroundings({ isSheltered, hush, rain, day, car, fire, workstation }: Surroundings): void {
    if (!this.#mixer || !this.#synth || !this.#map) return;
    const isOutside = !isSheltered && locate(this.#map, this.#listener) === "outside";
    const calm = Math.max(0, 1 - rain * 1.6) * (1 - hush);
    const downpour = rain > 0.01 ? { ...RIGHT_HERE, gain: rain, echo: 0 } : null;
    this.#syncAmbience("rain", "weather", isOutside ? downpour : null);
    this.#syncAmbience("rainInside", "weather", isOutside ? null : downpour);
    this.#syncAmbience("breeze", "weather", calm > 0.05 ? { ...RIGHT_HERE, gain: calm * (0.45 + 0.55 * day) * (isOutside ? 1 : 0.16), cutoff: isOutside ? RIGHT_HERE.cutoff : 700, echo: 0 } : null);
    const passing = car && this.#hear(car, AMBIENCES.car.reach);
    this.#syncAmbience("car", "weather", passing && hush < 1 ? { ...passing, gain: passing.gain * (1 - hush) } : null);
    this.#syncAmbience("hearth", "sfx", fire && this.#hear(fire, AMBIENCES.hearth.reach));
    this.#syncAmbience("workstation", "sfx", workstation && this.#hear(workstation, AMBIENCES.workstation.reach));
    this.#syncJukebox();
    this.#callOfNature(this.#mixer.ctx.currentTime, this.#map, rain, day, 1 - hush);
  }

  #hear(point: AcousticPoint, reach: number): HeardSound | null {
    return this.#map && hearSound(this.#map, this.#listener, point, reach);
  }

  #callOfNature(now: number, map: AcousticMap, rain: number, day: number, gain: number): void {
    if (rain <= 0.35) this.#nextThunderAt = Infinity;
    else if (this.#nextThunderAt === Infinity) this.#nextThunderAt = now + randomBetween(7, 14);
    const spot = (from: number, to: number) =>
      pickSpotOutside(map, this.#listener, Math.random() * Math.PI * 2, randomBetween(from, to));
    if (now >= this.#nextThunderAt) {
      this.#nextThunderAt = now + randomBetween(18, 38);
      this.cue("thunder", { at: spot(30, 90), gain: 0.4 + rain * 0.6 });
    }
    if (now < this.#nextCallAt) return;
    const isBirdsong = day > 0.35;
    this.#nextCallAt = now + (isBirdsong ? randomBetween(2.2, 8) : randomBetween(0.7, 2.6));
    if (rain < 0.3) this.cue(isBirdsong ? "bird" : "cricket", { at: spot(9, 32), gain });
  }

  #syncAmbience(name: AmbienceName, bus: BusName, heard: HeardSound | null): void {
    if (!this.#mixer || !this.#synth) return;
    if (!heard) {
      this.#stopLoop(name);
      return;
    }
    const buffer = this.#ambienceBuffers.get(name);
    if (buffer) {
      this.#tune(this.#loops.get(name) ?? this.#startLoop(this.#mixer, name, bus, buffer, Math.random() * buffer.duration), heard);
    } else if (!this.#orderedAmbiences.has(name)) {
      this.#orderedAmbiences.add(name);
      this.#synth.order({ kind: "ambience", name });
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

  #mixLayers(): ReadonlyMap<RecordLayer, number> {
    return new Map<RecordLayer, number>([
      ["record", 1 - this.#tension * 0.15],
      ...TENSION_LAYER_NAMES.map((layer) => [layer, getLayerGain(layer, this.#tension)] as const),
    ]);
  }

  #orderRecord(): void {
    if (!this.#synth || !this.#jukebox) return;
    for (const [layer, gain] of this.#mixLayers()) {
      if (gain === 0 || this.#orderedLayers.has(layer)) continue;
      this.#orderedLayers.add(layer);
      this.#synth.order({ kind: "track", name: this.#jukebox.track, layer });
    }
  }

  #syncJukebox(): void {
    this.#orderRecord();
    if (!this.#mixer || !this.#jukebox) return;
    const { at } = this.#jukebox;
    const record = this.#recordLayers.get("record");
    if (!record) return;
    const heard = this.#map ? this.#hear(at, JUKEBOX_REACH) : RIGHT_HERE;
    if (!heard) {
      this.#liftNeedle();
      return;
    }
    this.#deck ??= this.#dropNeedle(this.#mixer, record);
    this.#tune(this.#deck, { ...heard, gain: heard.gain * JUKEBOX_GAIN, echo: heard.echo * JUKEBOX_GAIN * 0.5 });
    for (const [layer, gain] of this.#mixLayers()) this.#blendLayer(this.#mixer.ctx, this.#deck, layer, gain);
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

  playBallKnock(loudness: number): void {
    this.cue("ballKnock", { gain: loudness });
  }

  playBite(loudness: number): void {
    this.cue("bite", { gain: loudness });
  }

  playBicycleBell(loudness: number): void {
    this.cue("bikeBell", { gain: loudness });
  }

  playBookFlip(): void {
    this.cue("page");
  }

  playPaperRustle(): void {
    this.cue("paper");
  }

  playLampSwitch(on: boolean): void {
    this.cue(on ? "lampOn" : "lampOff");
  }

  playSitSound(): void {
    this.cue("sit");
  }

  playStandSound(): void {
    this.cue("stand");
  }

  #activeContext(): AudioContext | null {
    return this.#mixer?.ctx.state === "running" ? this.#mixer.ctx : null;
  }

  #routeOutput(node: AudioNode, hasEcho: boolean): void {
    if (!this.#mixer) return;
    node.connect(this.#mixer.buses.sfx);
    if (hasEcho) node.connect(this.#mixer.faintEcho);
  }

  playInstrument(id: string, phrase: Promise<Signal>, loudness: number): void {
    const ctx = this.#activeContext();
    if (ctx) void this.#instruments.play(ctx, id, phrase, loudness, (node) => this.#routeOutput(node, true));
  }

  playMusic(broadcasts: readonly Broadcast[], clock: number): void {
    const ctx = this.#activeContext();
    if (ctx) this.#loudspeakers.play(ctx, broadcasts, clock, (node) => this.#routeOutput(node, true));
    else this.#loudspeakers.hush();
  }

  levelInstrument(id: string, loudness: number): void {
    this.#instruments.level(id, loudness);
  }

  hushInstrument(id: string): void {
    this.#instruments.hush(id);
  }

  get outlet(): Outlet | null {
    const ctx = this.#activeContext();
    return ctx && { ctx, connect: (node) => this.#routeOutput(node, true) };
  }

  play(ring: (ctx: BaseAudioContext, volume: number) => AudioNode, volume: number): void {
    const ctx = this.#activeContext();
    if (ctx) this.#routeOutput(ring(ctx, volume), true);
  }

  playClaw(events: number, volume: number): void {
    this.play((ctx, loudness) => soundClaw(ctx, events, loudness), volume);
  }

  playSnip(volume: number): void {
    this.play(snipHair, volume);
  }

  playTramBell(distance: number): void {
    const ctx = this.#activeContext();
    const loudness = Math.max(0, 1 - distance / TRAM_BELL_REACH) ** 2;
    if (!ctx || loudness === 0) return;
    for (const start of [ctx.currentTime, ctx.currentTime + 0.24]) {
      for (const [partial, share, ring] of [[784, 1, 1.5], [1893, 0.5, 0.8], [3210, 0.26, 0.4], [4790, 0.12, 0.2]] as const) {
        this.#playTone({ ctx, type: "sine", start, duration: ring, freqStart: partial, peak: 0.13 * share * loudness, attack: 0.002, reverb: true });
      }
    }
  }

  playHonk(distance: number, pitch: number): void {
    const ctx = this.#activeContext();
    const loudness = Math.max(0, 1 - distance / HONK_REACH) ** 2;
    if (!ctx || loudness === 0) return;
    for (const [after, duration] of [[0, 0.11], [0.19, 0.26]] as const) {
      for (const [note, peak] of [[pitch, 0.07], [pitch * 1.26, 0.055]] as const) {
        this.#playTone({ ctx, type: "sawtooth", start: ctx.currentTime + after, duration, freqStart: note, peak: peak * loudness, attack: 0.012, reverb: true });
      }
    }
  }

  playBurner(distance: number): void {
    const ctx = this.#activeContext();
    const loudness = Math.max(0, 1 - distance / BURNER_REACH) ** 2;
    if (!ctx || !this.#whiteNoise || loudness === 0) return;
    for (const [filterType, freqStart, freqEnd, peak] of [["lowpass", 260, 420, 0.3], ["bandpass", 900, 640, 0.07]] as const) {
      this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType, start: ctx.currentTime, duration: 1.7, freqStart, freqEnd, q: 0.7, peak: peak * loudness, attack: 0.14, reverb: false });
    }
  }

  playTowerBell(distance: number): void {
    const ctx = this.#activeContext();
    const loudness = Math.max(0, 1 - distance / TOWER_BELL_REACH);
    if (!ctx || loudness === 0) return;
    for (const [partial, share, ring] of [[98, 0.5, 7], [196, 1, 6], [233, 0.6, 4], [294, 0.4, 3], [392, 0.5, 2.4], [587, 0.2, 1.2]] as const) {
      this.#playTone({ ctx, type: "sine", start: ctx.currentTime, duration: ring, freqStart: partial, peak: 0.035 * share * loudness, attack: 0.004, reverb: true });
    }
  }

  playBicycleClatter(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    for (const [i, frequency] of [310, 742, 1180, 1935, 2890].entries()) {
      const strike = start + i * 0.018 + Math.random() * 0.02;
      this.#playTone({ ctx, type: "triangle", start: strike, duration: 0.1 + Math.random() * 0.16, freqStart: frequency * (0.92 + Math.random() * 0.16), peak: (0.12 - i * 0.017) * loudness, attack: 0.001, reverb: true });
    }
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.09, freqStart: 2400, freqEnd: 900, q: 0.8, peak: 0.16 * loudness, attack: 0.001, reverb: true });
  }

  playSkateboardPop(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "triangle", start, duration: 0.07, freqStart: 520, freqEnd: 210, peak: 0.26 * loudness, attack: 0.001, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.05, freqStart: 2100, freqEnd: 900, q: 1.1, peak: 0.24 * loudness, attack: 0.001, reverb: true });
  }

  playMetalScrape(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime, duration: 0.09, freqStart: 3100 + Math.random() * 900, freqEnd: 2600, q: 5, peak: 0.09 * loudness, attack: 0.012, reverb: false });
  }

  playSip(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime + 0.34;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.3, freqStart: 1900, freqEnd: 3400, q: 3.2, peak: 0.07 * loudness, attack: 0.07, reverb: false });
    this.#playTone({ ctx, type: "sine", start: start + 0.36, duration: 0.14, freqStart: 200, freqMid: { value: 118, timeOffset: 0.06 }, freqEnd: 215, peak: 0.07 * loudness, attack: 0.02, reverb: false });
  }

  playLick(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime + 0.26;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.16, freqStart: 700, freqEnd: 2100, q: 2.4, peak: 0.06 * loudness, attack: 0.04, reverb: false });
    this.#playTone({ ctx, type: "sine", start: start + 0.15, duration: 0.05, freqStart: 420, freqEnd: 980, peak: 0.05 * loudness, attack: 0.004, reverb: false });
  }

  playUmbrellaOpen(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.16, freqStart: 500, freqEnd: 1700, q: 0.9, peak: 0.1 * loudness, attack: 0.1, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "lowpass", start: start + 0.15, duration: 0.13, freqStart: 1300, freqEnd: 180, q: 0.7, peak: 0.3 * loudness, attack: 0.002, reverb: true });
    this.#playTone({ ctx, type: "triangle", start: start + 0.16, duration: 0.05, freqStart: 1450, peak: 0.05 * loudness, attack: 0.001, reverb: true });
  }

  playPatter(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const pitch = 260 + Math.random() * 420;
    this.#playTone({ ctx, type: "sine", start: ctx.currentTime, duration: 0.05, freqStart: pitch * 1.6, freqEnd: pitch, peak: (0.035 + Math.random() * 0.04) * loudness, attack: 0.001, reverb: false });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime, duration: 0.03, freqStart: 1400 + Math.random() * 900, freqEnd: 800, q: 1.2, peak: 0.04 * loudness, attack: 0.001, reverb: false });
  }

  playBlow(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime + 0.08, duration: 0.75, freqStart: 900, freqMid: { value: 1350, timeOffset: 0.3 }, freqEnd: 800, q: 1.1, peak: 0.05 * loudness, attack: 0.16, reverb: false });
  }

  playClap(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime, duration: 0.07, freqStart: 1300 + Math.random() * 500, freqEnd: 800, q: 1.1, peak: 0.34 * loudness, attack: 0.001, reverb: true });
  }

  playBubblePop(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    const pitch = 900 + Math.random() * 1100;
    this.#playTone({ ctx, type: "sine", start: ctx.currentTime, duration: 0.045, freqStart: pitch, freqEnd: pitch * 1.9, peak: 0.045 * loudness, attack: 0.001, reverb: false });
  }

  playBalloonSqueak(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    const start = ctx.currentTime;
    for (const [delay, pitch] of [[0, 760], [0.09, 980]] as const) {
      this.#playTone({ ctx, type: "triangle", start: start + delay, duration: 0.09, freqStart: pitch, freqMid: { value: pitch * 1.25, timeOffset: 0.04 }, freqEnd: pitch * 0.9, peak: 0.03 * loudness, attack: 0.012, reverb: false });
    }
  }

  playBalloonPop(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "lowpass", start, duration: 0.09, freqStart: 7000, freqEnd: 500, q: 0.7, peak: 0.42 * loudness, attack: 0.001, reverb: true });
    this.#playTone({ ctx, type: "sine", start, duration: 0.08, freqStart: 330, freqEnd: 90, peak: 0.25 * loudness, attack: 0.001, reverb: true });
  }

  playSparklerLight(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "highpass", start: ctx.currentTime, duration: 0.7, freqStart: 1800, freqMid: { value: 5200, timeOffset: 0.18 }, freqEnd: 3600, q: 0.7, peak: 0.09 * loudness, attack: 0.05, reverb: true });
  }

  playCrackle(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "highpass", start: ctx.currentTime, duration: 0.02 + Math.random() * 0.03, freqStart: 3000 + Math.random() * 3500, freqEnd: 2400, q: 0.8, peak: (0.03 + Math.random() * 0.07) * loudness, attack: 0.001, reverb: false });
  }

  playTouch(material: Material, loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    const { rings, rustle } = TOUCHES[material];
    for (const [pitch, peak, duration] of rings) this.#playTone({ ctx, type: "sine", start, duration, freqStart: pitch * (0.96 + Math.random() * 0.08), freqEnd: pitch * 0.92, peak: peak * loudness, attack: 0.002, reverb: true });
    const [from, to, peak, duration] = rustle;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration, freqStart: from, freqEnd: to, q: 0.7, peak: peak * loudness, attack: 0.002, reverb: true });
  }

  playHum(pitch: number, seconds: number, loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    for (const [partial, share] of [[1, 1], [2.02, 0.5], [3.97, 0.2]] as const) this.#playTone({ ctx, type: "sawtooth", start: ctx.currentTime, duration: seconds, freqStart: pitch * partial, freqMid: { value: pitch * partial * 1.06, timeOffset: seconds * 0.3 }, freqEnd: pitch * partial * 0.97, peak: 0.022 * share * loudness, attack: 0.06, reverb: true });
  }

  playLampHum(loudness: number): void {
    this.playTouch("metal", loudness);
    this.playCrackle(loudness);
    this.playHum(100, 1, loudness);
  }

  playCrossing(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    for (let i = 0; i < 6; i += 1) this.#playTone({ ctx, type: "square", start: ctx.currentTime + i * 0.22, duration: 0.04, freqStart: 940, peak: 0.03 * loudness, attack: 0.002, reverb: true });
  }

  playCoin(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    const start = ctx.currentTime;
    for (const [pitch, peak, duration] of [[2960, 0.07, 0.34], [4730, 0.045, 0.24], [7150, 0.02, 0.12]] as const) {
      this.#playTone({ ctx, type: "sine", start, duration, freqStart: pitch * (0.98 + Math.random() * 0.04), peak: peak * loudness, attack: 0.001, reverb: true });
    }
  }

  playPlop(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "sine", start, duration: 0.11, freqStart: 320, freqEnd: 1180, peak: 0.2 * loudness, attack: 0.003, reverb: true });
    this.#playTone({ ctx, type: "sine", start: start + 0.09, duration: 0.08, freqStart: 620, freqEnd: 1650, peak: 0.09 * loudness, attack: 0.003, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.22, freqStart: 3200, freqEnd: 900, q: 0.8, peak: 0.08 * loudness, attack: 0.002, reverb: true });
    for (const [i, pitch] of [1318, 1760, 2637].entries()) this.#playTone({ ctx, type: "sine", start: start + 0.22 + i * 0.075, duration: 0.5, freqStart: pitch, peak: 0.035 * loudness, attack: 0.005, reverb: true });
  }

  playBinned(loudness: number, isLongShot: boolean): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "triangle", start, duration: 0.12, freqStart: 240, freqEnd: 130, peak: 0.22 * loudness, attack: 0.002, reverb: true });
    for (const delay of [0, 0.05, 0.11]) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: start + delay, duration: 0.07, freqStart: 2600 - delay * 9000, freqEnd: 700, q: 1.1, peak: (0.14 - delay) * loudness, attack: 0.002, reverb: false });
    const notes = isLongShot ? [784, 1047, 1319, 1568] : [784, 1047];
    for (const [i, pitch] of notes.entries()) this.#playTone({ ctx, type: "triangle", start: start + 0.1 + i * 0.07, duration: 0.2, freqStart: pitch, peak: 0.055 * loudness, attack: 0.004, reverb: true });
  }

  playCrumbs(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    for (let i = 0; i < 6; i += 1) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "highpass", start: ctx.currentTime + 0.12 + i * 0.045 + Math.random() * 0.03, duration: 0.03, freqStart: 2200 + Math.random() * 2000, freqEnd: 1700, q: 0.8, peak: 0.05 * loudness, attack: 0.001, reverb: false });
  }

  playPeck(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    for (const delay of [0.2, 0.6]) this.#playTone({ ctx, type: "triangle", start: ctx.currentTime + delay, duration: 0.025, freqStart: 1500 + Math.random() * 700, freqEnd: 800, peak: 0.035 * loudness, attack: 0.001, reverb: false });
  }

  playCoo(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    const [start, pitch] = [ctx.currentTime, 330 + Math.random() * 60];
    for (const [delay, duration, share] of [[0, 0.16, 0.9], [0.22, 0.42, 1.12], [0.7, 0.2, 0.86]] as const) {
      this.#playTone({ ctx, type: "sine", start: start + delay, duration, freqStart: pitch * share * 0.92, freqMid: { value: pitch * share, timeOffset: duration * 0.4 }, freqEnd: pitch * share * 0.85, peak: 0.05 * loudness, attack: 0.04, reverb: true });
      for (let beat = 0; beat < duration; beat += 0.045) this.#playTone({ ctx, type: "triangle", start: start + delay + beat, duration: 0.032, freqStart: pitch * share * 0.5, peak: 0.022 * loudness, attack: 0.008, reverb: false });
    }
  }

  playFlutter(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    for (let i = 0; i < 7; i += 1) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime + i * 0.072, duration: 0.055, freqStart: 1500, freqEnd: 520, q: 0.9, peak: 0.075 * (1 - i / 9) * loudness, attack: 0.012, reverb: false });
  }

  playPopper(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "lowpass", start, duration: 0.13, freqStart: 9000, freqEnd: 420, q: 0.7, peak: 0.38 * loudness, attack: 0.001, reverb: true });
    this.#playTone({ ctx, type: "sine", start, duration: 0.12, freqStart: 420, freqEnd: 80, peak: 0.25 * loudness, attack: 0.001, reverb: true });
    for (let i = 0; i < 9; i += 1) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "highpass", start: start + 0.15 + i * 0.09 + Math.random() * 0.06, duration: 0.05, freqStart: 4200 + Math.random() * 2600, freqEnd: 3200, q: 0.7, peak: 0.028 * (1 - i / 10) * loudness, attack: 0.008, reverb: false });
  }

  playSplash(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "lowpass", start, duration: 0.06, freqStart: 6500, freqEnd: 900, q: 0.7, peak: 0.34 * loudness, attack: 0.001, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: start + 0.015, duration: 0.42, freqStart: 2600, freqEnd: 620, q: 0.6, peak: 0.36 * loudness, attack: 0.012, reverb: true });
    this.#playTone({ ctx, type: "sine", start, duration: 0.12, freqStart: 260, freqEnd: 70, peak: 0.28 * loudness, attack: 0.002, reverb: true });
    for (let i = 0; i < 8; i += 1) {
      const pitch = 700 + Math.random() * 900;
      this.#playTone({ ctx, type: "sine", start: start + 0.16 + i * 0.07 + Math.random() * 0.05, duration: 0.05, freqStart: pitch, freqEnd: pitch * 1.7, peak: 0.05 * (1 - i / 10) * loudness, attack: 0.002, reverb: false });
    }
  }

  playSlosh(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    for (const [delay, pitch] of [[0, 520], [0.13, 380]] as const) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime + delay, duration: 0.17, freqStart: pitch, freqMid: { value: pitch * 1.9, timeOffset: 0.07 }, freqEnd: pitch * 0.8, q: 3, peak: 0.24 * loudness, attack: 0.03, reverb: false });
  }

  playPaper(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    for (const [delay, pitch] of [[0, 2600], [0.07, 3700], [0.12, 3000]] as const) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime + delay, duration: 0.07, freqStart: pitch, freqEnd: pitch * 0.7, q: 1.1, peak: 0.07 * loudness, attack: 0.01, reverb: false });
  }

  playChalk(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const pitch = 2300 + Math.random() * 900;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime, duration: 0.09, freqStart: pitch, freqEnd: pitch * 0.8, q: 1.6, peak: 0.06 * loudness, attack: 0.02, reverb: false });
  }

  playShutter(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    for (const [delay, pitch] of [[0, 3400], [0.055, 2300]] as const) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: start + delay, duration: 0.028, freqStart: pitch, freqEnd: pitch * 0.6, q: 1.1, peak: 0.26 * loudness, attack: 0.001, reverb: false });
    this.#playTone({ ctx, type: "sawtooth", start: start + 0.22, duration: 0.62, freqStart: 128, freqEnd: 152, peak: 0.035 * loudness, attack: 0.03, reverb: false });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: start + 0.22, duration: 0.62, freqStart: 900, freqEnd: 1300, q: 2.4, peak: 0.05 * loudness, attack: 0.05, reverb: false });
    this.#playTone({ ctx, type: "sine", start, duration: 0.9, freqStart: 5200, freqEnd: 7400, peak: 0.007 * loudness, attack: 0.3, reverb: false });
  }

  playHeave(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.2, freqStart: 520, freqEnd: 780, q: 5, peak: 0.24 * loudness, attack: 0.04, reverb: false });
    for (const [share, peak] of [[1, 0.09], [2.02, 0.05], [3.1, 0.02]] as const) this.#playTone({ ctx, type: "triangle", start, duration: 0.24, freqStart: 148 * share, freqEnd: 104 * share, peak: peak * loudness, attack: 0.03, reverb: false });
  }

  playPin(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime, duration: 0.03, freqStart: 2100, freqEnd: 900, q: 1.2, peak: 0.16 * loudness, attack: 0.001, reverb: false });
    this.#playTone({ ctx, type: "triangle", start: ctx.currentTime, duration: 0.07, freqStart: 310, freqEnd: 170, peak: 0.13 * loudness, attack: 0.001, reverb: false });
  }

  playCassette(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    for (const [delay, pitch] of [[0, 1500], [0.11, 1050]] as const) {
      this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime + delay, duration: 0.03, freqStart: pitch * 2, freqEnd: pitch, q: 1.4, peak: 0.2 * loudness, attack: 0.001, reverb: false });
      this.#playTone({ ctx, type: "triangle", start: ctx.currentTime + delay, duration: 0.05, freqStart: pitch / 5, freqEnd: pitch / 9, peak: 0.14 * loudness, attack: 0.001, reverb: false });
    }
  }

  playWhoosh(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start: ctx.currentTime, duration: 0.24, freqStart: 480, freqMid: { value: 1500, timeOffset: 0.09 }, freqEnd: 600, q: 1.3, peak: 0.12 * loudness, attack: 0.05, reverb: false });
  }

  playCatch(loudness: number, rally: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.06, freqStart: 2100, freqEnd: 700, q: 0.8, peak: 0.34 * loudness, attack: 0.001, reverb: false });
    this.#playTone({ ctx, type: "sine", start, duration: 0.09, freqStart: 260, freqEnd: 120, peak: 0.24 * loudness, attack: 0.001, reverb: false });
    const pitch = 523.25 * 2 ** (RALLY_SCALE[Math.min(rally, RALLY_SCALE.length) - 1]! / 12);
    for (const [share, peak] of [[1, 0.09], [2, 0.035]] as const) this.#playTone({ ctx, type: "triangle", start: start + 0.02, duration: 0.32, freqStart: pitch * share, peak: peak * loudness, attack: 0.004, reverb: true });
  }

  playSwish(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.26, freqStart: 5200, freqEnd: 1700, q: 1.1, peak: 0.3 * loudness, attack: 0.03, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "highpass", start: start + 0.13, duration: 0.2, freqStart: 3400, freqEnd: 6000, q: 0.7, peak: 0.1 * loudness, attack: 0.02, reverb: true });
  }

  playBouleClack(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoise) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "triangle", start, duration: 0.09, freqStart: 1850, freqEnd: 1620, peak: 0.1 * loudness, attack: 0.001, reverb: true });
    this.#playTone({ ctx, type: "sine", start, duration: 0.1, freqStart: 180, freqEnd: 95, peak: 0.2 * loudness, attack: 0.002, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoise, filterType: "bandpass", start, duration: 0.07, freqStart: 2600, freqEnd: 1200, q: 0.9, peak: 0.06 * loudness, attack: 0.001, reverb: false });
  }

  playQuack(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    for (let i = 0; i < 3; i += 1) {
      const start = ctx.currentTime + 0.35 + i * 0.17 + Math.random() * 0.03;
      const pitch = 300 + Math.random() * 40 - i * 12;
      this.#playTone({ ctx, type: "sawtooth", start, duration: 0.11, freqStart: pitch * 1.25, freqEnd: pitch * 0.8, peak: 0.045 * loudness, attack: 0.008, reverb: true });
      this.#playTone({ ctx, type: "square", start, duration: 0.1, freqStart: pitch * 2.5, freqEnd: pitch * 1.7, peak: 0.018 * loudness, attack: 0.008, reverb: true });
    }
  }

  playDrinkSip(kind: "soda" | "coffee"): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#brownNoise || !this.#whiteNoise) return;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    const scheduleGulp = (offset: number, scale: number) => {
      const t0 = now + offset;
      const base = (kind === "soda" ? 185 : 168) * jitter * (0.96 + Math.random() * 0.08);
      this.#playTone({
        ctx,
        type: "sine",
        start: t0,
        duration: 0.145,
        freqStart: base * 1.18,
        freqMid: { value: base * 0.72, timeOffset: 0.068 },
        freqEnd: base * 1.28,
        peak: 0.032 * scale,
        attack: 0.026,
        reverb: false,
      });
      this.#playTone({
        ctx,
        type: "triangle",
        start: t0 + 0.012,
        duration: 0.115,
        freqStart: base * 2.05,
        freqMid: { value: base * 1.35, timeOffset: 0.055 },
        freqEnd: base * 1.85,
        peak: 0.008 * scale,
        attack: 0.024,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#brownNoise!,
        filterType: "bandpass",
        start: t0,
        duration: 0.16,
        freqStart: (kind === "soda" ? 520 : 440) * jitter,
        freqMid: { value: 270 * jitter, timeOffset: 0.085 },
        freqEnd: 380 * jitter,
        q: 2.6,
        peak: 0.036 * scale,
        attack: 0.034,
        reverb: false,
      });
    };

    if (kind === "soda") {
      scheduleGulp(0, 1.0);
      scheduleGulp(0.24, 0.86);
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoise,
        filterType: "bandpass",
        start: now + 0.02,
        duration: 0.36,
        freqStart: 3600,
        freqEnd: 2800,
        q: 1.4,
        peak: 0.0045,
        attack: 0.06,
        reverb: false,
      });
    } else {
      scheduleGulp(0, 0.92);
      this.#playFilteredNoise({
        ctx,
        buffer: this.#brownNoise,
        filterType: "bandpass",
        start: now,
        duration: 0.24,
        freqStart: 780 * jitter,
        freqEnd: 420 * jitter,
        q: 2.1,
        peak: 0.022,
        attack: 0.045,
        reverb: true,
      });
    }
  }

  #playTone(spec: ToneSpec): OscillatorNode {
    const osc = spec.ctx.createOscillator();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.freqStart, spec.start);
    if (spec.freqMid !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        spec.freqMid.value,
        spec.start + spec.freqMid.timeOffset,
      );
    }
    if (spec.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(spec.freqEnd, spec.start + spec.duration);
    }

    const attack = Math.min(spec.attack, spec.duration * 0.45);
    const floor = Math.max(0.0001, spec.peak * 0.004);
    const gain = spec.ctx.createGain();
    gain.gain.setValueAtTime(0, spec.start);
    gain.gain.linearRampToValueAtTime(spec.peak, spec.start + attack);
    gain.gain.exponentialRampToValueAtTime(floor, spec.start + spec.duration);

    osc.connect(gain);
    if (spec.target !== undefined) {
      gain.connect(spec.target);
    } else {
      this.#routeOutput(gain, spec.reverb);
    }
    osc.start(spec.start);
    osc.stop(spec.start + spec.duration + 0.004);
    return osc;
  }

  #playFilteredNoise(spec: NoiseSpec): BiquadFilterNode {
    const source = spec.ctx.createBufferSource();
    source.buffer = spec.buffer;

    const filter = spec.ctx.createBiquadFilter();
    filter.type = spec.filterType;
    filter.frequency.setValueAtTime(spec.freqStart, spec.start);
    if (spec.freqMid !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        spec.freqMid.value,
        spec.start + spec.freqMid.timeOffset,
      );
    }
    if (spec.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(spec.freqEnd, spec.start + spec.duration);
    }
    filter.Q.setValueAtTime(spec.q, spec.start);

    const attack = Math.min(spec.attack, spec.duration * 0.45);
    const floor = Math.max(0.0001, spec.peak * 0.004);
    const gain = spec.ctx.createGain();
    gain.gain.setValueAtTime(0, spec.start);
    gain.gain.linearRampToValueAtTime(spec.peak, spec.start + attack);
    gain.gain.exponentialRampToValueAtTime(floor, spec.start + spec.duration);

    source.connect(filter);
    filter.connect(gain);
    if (spec.target !== undefined) {
      gain.connect(spec.target);
    } else {
      this.#routeOutput(gain, spec.reverb);
    }
    const maxOffset = Math.max(0, spec.buffer.duration - spec.duration);
    source.start(spec.start, Math.random() * maxOffset, spec.duration);
    return filter;
  }

  dispose(): void {
    document.removeEventListener("visibilitychange", this.#syncPower);
    this.#synth?.dispose();
    this.#synth = null;
    void this.#mixer?.ctx.close();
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
