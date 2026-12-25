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
import type { Ring } from "./audio/rings.ts";
import { TENSION_LAYER_NAMES, getLayerGain, getTension } from "./audio/tension.ts";
import { type Broadcast, Loudspeakers } from "./boombox/loudspeakers.ts";
import { Instruments } from "./guitar/instruments.ts";

export interface AudioMixerVolumes {
  readonly master: number;
  readonly weather: number;
  readonly music: number;
  readonly sfx: number;
}

export interface Whence {
  readonly at?: AcousticPoint;
  readonly reach?: number;
  readonly gain?: number;
}

export interface CueOptions extends Pick<Whence, "at" | "gain"> {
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

export interface SoundSpot {
  readonly isHeard: boolean;
  cue(name: SoundName, gain?: number): void;
  play(ring: Ring, gain?: number): void;
  sing(id: string, phrase: Promise<Signal>, gain?: number): void;
}

export interface Channel {
  readonly ctx: AudioContext;
  readonly input: AudioNode;
  place(whence: Whence): void;
  close(): void;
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

interface Tracked extends Placed {
  whence: Whence;
  readonly until: number;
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
const COMMON_REACH = 16;
const FAINT_ECHO = 0.1;
const TRACKED_SECONDS = 8;
const JUKEBOX_REACH = 70;
const JUKEBOX_GAIN = 0.6;
const NEEDLE_LEAD_SECONDS = 0.05;
const TENSION_GLIDE_SECONDS = 4;
const LOOP_FADE_SECONDS = 0.35;
const STEP_SOUNDS = { wood: "stepWood", stone: "stepStone", grass: "stepGrass", water: "stepWater" } as const;
const RIGHT_HERE: HeardSound = { gain: 1, pan: 0, cutoff: 15000, echo: 0.2, delay: 0 };
const UNHEARD: HeardSound = { ...RIGHT_HERE, gain: 0, echo: 0 };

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

export function toAudioBuffer(channels: readonly Signal[], sampleRate = SAMPLE_RATE): AudioBuffer {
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
  readonly #startSynth: StartSynth;
  readonly #masterVolumeFollowers = new Set<(volume: number) => void>();
  readonly #takes = new Map<SoundName, readonly AudioBuffer[]>();
  readonly #lastTake = new Map<SoundName, number>();
  readonly #lastStart = new Map<SoundName, number>();
  readonly #crowds = new Map<CrowdName, { readonly power: number; readonly at: number }>();
  readonly #ambienceBuffers = new Map<AmbienceName, AudioBuffer>();
  readonly #orderedAmbiences = new Set<AmbienceName>();
  readonly #loops = new Map<AmbienceName, Loop>();
  readonly #tracked = new Set<Tracked>();
  readonly #instruments = new Instruments();
  readonly #loudspeakers = new Loudspeakers();
  #synth: Synth | null = null;
  #roomEcho: readonly Signal[] | null = null;
  #mixer: Mixer | null = null;
  #muted = loadAudioMuted();
  #volumes: AudioMixerVolumes = loadAudioMixerVolumes();
  #map: AcousticMap | null = null;
  #listener: Listener = { x: 0, z: 0, yaw: 0 };
  #jukebox: Jukebox | null = null;
  readonly #recordLayers = new Map<RecordLayer, AudioBuffer>();
  readonly #orderedLayers = new Set<RecordLayer>();
  #deck: Deck | null = null;
  #premises: readonly AcousticRoom[] = [];
  #tension = 0;
  #nextCallAt = 0;
  #nextThunderAt = Infinity;

  constructor(startSynth: StartSynth = startWorkerSynth) {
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
    this.#map = createAcousticMap(layout, this.#premises);
    this.#tension = getTension(layout.rooms.length);
  }

  setPremises(premises: readonly AcousticRoom[]): void {
    this.#premises = premises;
    if (this.#map) this.#map = { ...this.#map, premises };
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
    this.#followTracked();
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

  #placeStrip(mixer: Mixer, bus: BusName, heard = UNHEARD): Placed {
    const strip = this.#createStrip(mixer, bus);
    strip.tone.frequency.value = heard.cutoff;
    strip.level.gain.value = heard.gain;
    strip.pan.pan.value = heard.pan;
    strip.echo.gain.value = heard.echo;
    return { strip, heard };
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

  #activeMixer(): Mixer | null {
    return this.#mixer?.ctx.state === "running" ? this.#mixer : null;
  }

  #hearFrom({ at, reach = COMMON_REACH, gain = 1 }: Whence): HeardSound | null {
    const heard = at && this.#map ? this.#hear(at, reach) : RIGHT_HERE;
    return heard && { ...heard, gain: heard.gain * gain, echo: heard.echo * gain * FAINT_ECHO };
  }

  #track(mixer: Mixer, whence: Whence, heard: HeardSound | null, until: number): Tracked {
    const tracked: Tracked = { ...this.#placeStrip(mixer, "sfx", heard ?? UNHEARD), whence, until };
    this.#tracked.add(tracked);
    return tracked;
  }

  #followTracked(): void {
    if (!this.#mixer) return;
    for (const tracked of this.#tracked) {
      if (tracked.until < this.#mixer.ctx.currentTime) this.#tracked.delete(tracked);
      else this.#tune(tracked, this.#hearFrom(tracked.whence) ?? UNHEARD);
    }
  }

  isHeard(whence: Whence): boolean {
    return this.#activeMixer() !== null && this.#hearFrom(whence) !== null;
  }

  play(ring: Ring, whence: Whence = {}): void {
    const mixer = this.#activeMixer();
    const heard = mixer && this.#hearFrom(whence);
    if (!heard || heard.gain === 0) return;
    const { strip } = this.#track(mixer, whence, heard, mixer.ctx.currentTime + TRACKED_SECONDS);
    ring(mixer.ctx, 1).connect(strip.tone);
  }

  open(whence: Whence = {}): Channel | null {
    const mixer = this.#activeMixer();
    if (!mixer) return null;
    const tracked = this.#track(mixer, whence, this.#hearFrom(whence), Infinity);
    return {
      ctx: mixer.ctx,
      input: tracked.strip.tone,
      place: (next) => {
        tracked.whence = next;
        this.#tune(tracked, this.#hearFrom(next) ?? UNHEARD);
      },
      close: () => {
        this.#tracked.delete(tracked);
      },
    };
  }

  at({ x, y, z }: AcousticPoint, reach = COMMON_REACH): SoundSpot {
    return this.#standAt({ at: { x, y, z }, reach });
  }

  get inHand(): SoundSpot {
    return this.#standAt({});
  }

  #standAt(whence: Whence): SoundSpot {
    return {
      isHeard: this.isHeard(whence),
      cue: (name, gain) => this.cue(name, { at: whence.at, gain }),
      play: (ring, gain) => this.play(ring, { ...whence, gain }),
      sing: (id, phrase, gain) => this.sing(id, phrase, { ...whence, gain }),
    };
  }

  sing(id: string, phrase: Promise<Signal>, whence: Whence = {}): void {
    if (this.#activeMixer()) void this.#instruments.play(id, phrase, () => this.open(whence));
  }

  hush(id: string): void {
    this.#instruments.hush(id);
  }

  broadcast(broadcasts: readonly Broadcast[], clock: number): void {
    this.#loudspeakers.play(this, broadcasts, clock);
  }

  dispose(): void {
    document.removeEventListener("visibilitychange", this.#syncPower);
    this.#synth?.dispose();
    this.#synth = null;
    void this.#mixer?.ctx.close();
    this.#mixer = null;
    this.#loops.clear();
    this.#tracked.clear();
    this.#takes.clear();
    this.#ambienceBuffers.clear();
    this.#orderedAmbiences.clear();
    this.#deck = null;
    this.#recordLayers.clear();
    this.#orderedLayers.clear();
  }
}
