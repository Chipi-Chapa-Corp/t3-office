import { DEFAULT_VINYL_TRACK_ID, type VinylTrackId } from "@t3-office/protocol";
import { publicAssetUrl } from "./appUrl.ts";
import { pageValue, setPageValue } from "./pageState.ts";
import { pressRecord } from "./audio/pressRecord.ts";
import { type Broadcast, Loudspeakers } from "./boombox/loudspeakers.ts";
import { Instruments } from "./guitar/instruments.ts";
import type { Signal } from "./guitar/phrase.ts";
import { soundClaw } from "./arcade/clawSound.ts";
import { ringShopBell } from "./shopBell.ts";
import { snipHair } from "./world/snip.ts";
import { type MakeNoise, makeNoise, type NoiseChannels, type NoiseName } from "./soundNoise.ts";
import type { Material } from "./things/goodKinds.ts";
import { TOUCHES } from "./things/touches.ts";

const RAIN_SAMPLE_PATH = "/sounds/rain_asmr.ogg";
const THUNDER_SAMPLE_PATHS: readonly string[] = [
  "/sounds/thunder_1.ogg",
  "/sounds/thunder_2.ogg",
  "/sounds/thunder_3.ogg",
];
const KEY_SAMPLE_PATHS: readonly string[] = [
  "/sounds/key_1.ogg",
  "/sounds/key_2.ogg",
  "/sounds/key_3.ogg",
  "/sounds/key_4.ogg",
  "/sounds/key_5.ogg",
  "/sounds/key_6.ogg",
];
const TRAM_BELL_REACH = 60;
const HONK_REACH = 45;
const TOWER_BELL_REACH = 160;
const BURNER_REACH = 60;
const RECORD_KEY = "playing-record";
const USER_TYPE_NOTES: readonly number[] = [440, 494, 523, 587, 659];
const USER_TYPE_MIN_GAP_SECONDS = 0.028;
const VINYL_BPM = 76;
const VINYL_BEAT_SECONDS = 60 / VINYL_BPM;
const VINYL_BAR_SECONDS = VINYL_BEAT_SECONDS * 4;
const VINYL_SWING_SECONDS = VINYL_BEAT_SECONDS * 0.07;

interface VinylMelodyNote {
  readonly beatOffset: number;
  readonly freq: number;
  readonly duration: number;
}

interface VinylBarSpec {
  readonly chord: readonly [number, number, number, number];
  readonly bassRoot: number;
  readonly bassFifth: number;
  readonly melody: readonly VinylMelodyNote[];
}

const VINYL_PROGRESSION: readonly VinylBarSpec[] = [
  {
    chord: [220.0, 261.63, 329.63, 392.0],
    bassRoot: 87.31,
    bassFifth: 130.81,
    melody: [
      { beatOffset: 1.5, freq: 440.0, duration: 0.72 },
      { beatOffset: 2.5, freq: 392.0, duration: 0.64 },
      { beatOffset: 3.25, freq: 329.63, duration: 0.78 },
    ],
  },
  {
    chord: [196.0, 246.94, 293.66, 392.0],
    bassRoot: 82.41,
    bassFifth: 123.47,
    melody: [
      { beatOffset: 1.75, freq: 493.88, duration: 0.78 },
      { beatOffset: 3.0, freq: 392.0, duration: 0.84 },
    ],
  },
  {
    chord: [174.61, 220.0, 261.63, 329.63],
    bassRoot: 73.42,
    bassFifth: 110.0,
    melody: [
      { beatOffset: 1.5, freq: 440.0, duration: 0.66 },
      { beatOffset: 2.5, freq: 523.25, duration: 0.72 },
      { beatOffset: 3.5, freq: 659.25, duration: 0.78 },
    ],
  },
  {
    chord: [164.81, 196.0, 246.94, 293.66],
    bassRoot: 130.81,
    bassFifth: 98.0,
    melody: [
      { beatOffset: 1.0, freq: 587.33, duration: 0.76 },
      { beatOffset: 2.25, freq: 523.25, duration: 0.72 },
      { beatOffset: 3.5, freq: 392.0, duration: 0.76 },
    ],
  },
  {
    chord: [196.0, 246.94, 261.63, 329.63],
    bassRoot: 110.0,
    bassFifth: 82.41,
    melody: [
      { beatOffset: 1.5, freq: 659.25, duration: 0.78 },
      { beatOffset: 2.75, freq: 523.25, duration: 0.68 },
      { beatOffset: 3.5, freq: 493.88, duration: 0.74 },
    ],
  },
  {
    chord: [185.0, 220.0, 261.63, 329.63],
    bassRoot: 146.83,
    bassFifth: 110.0,
    melody: [
      { beatOffset: 1.25, freq: 440.0, duration: 0.72 },
      { beatOffset: 2.5, freq: 523.25, duration: 0.72 },
      { beatOffset: 3.5, freq: 587.33, duration: 0.76 },
    ],
  },
  {
    chord: [174.61, 220.0, 233.08, 293.66],
    bassRoot: 98.0,
    bassFifth: 146.83,
    melody: [
      { beatOffset: 1.5, freq: 587.33, duration: 0.72 },
      { beatOffset: 2.5, freq: 523.25, duration: 0.64 },
      { beatOffset: 3.25, freq: 466.16, duration: 0.78 },
    ],
  },
  {
    chord: [164.81, 220.0, 233.08, 293.66],
    bassRoot: 130.81,
    bassFifth: 98.0,
    melody: [
      { beatOffset: 1.0, freq: 440.0, duration: 0.76 },
      { beatOffset: 2.25, freq: 392.0, duration: 0.74 },
      { beatOffset: 3.5, freq: 329.63, duration: 0.72 },
    ],
  },
];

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

export interface AudioMixerVolumes {
  readonly master: number;
  readonly weather: number;
  readonly music: number;
  readonly sfx: number;
}

export const DEFAULT_AUDIO_MIXER_VOLUMES: AudioMixerVolumes = {
  master: 1,
  weather: 0.37,
  music: 0.85,
  sfx: 1,
};

const AUDIO_MIXER_STORAGE_KEY = "t3-office:audio-mixer:v2";
const AUDIO_MUTED_STORAGE_KEY = "t3-office:audio-muted:v1";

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

interface PlayingRecord {
  readonly trackId: VinylTrackId;
  readonly startedAt: number;
}

function takeRecordStart(trackId: VinylTrackId): number {
  const record = pageValue<PlayingRecord | null>(RECORD_KEY, () => null);
  setPageValue(RECORD_KEY, null);
  return record?.trackId === trackId ? record.startedAt : Date.now();
}

const RALLY_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;

export function startBrowserAudioService(): void {
  if (window.isSecureContext) navigator.mediaDevices.enumerateDevices().catch(() => undefined);
}

export interface Outlet {
  readonly ctx: AudioContext;
  readonly connect: (node: AudioNode) => void;
}

export class OfficeSoundEngine {
  #ctx: AudioContext | null = null;
  #muted = loadAudioMuted();
  readonly #masterVolumeFollowers = new Set<(volume: number) => void>();
  #volumes: AudioMixerVolumes = loadAudioMixerVolumes();
  readonly #instruments = new Instruments();
  readonly #loudspeakers = new Loudspeakers();
  #masterGain: GainNode | null = null;
  #weatherBus: GainNode | null = null;
  #musicBus: GainNode | null = null;
  #sfxBus: GainNode | null = null;
  #compressor: DynamicsCompressorNode | null = null;
  #reverbSend: BiquadFilterNode | null = null;
  #convolver: ConvolverNode | null = null;
  #reverbWetGain: GainNode | null = null;
  #trafficOscA: OscillatorNode | null = null;
  #trafficOscB: OscillatorNode | null = null;
  #trafficEngineOscBGain: GainNode | null = null;
  #trafficEngineFilter: BiquadFilterNode | null = null;
  #trafficEngineGain: GainNode | null = null;
  #trafficTireSource: AudioBufferSourceNode | null = null;
  #trafficTireFilter: BiquadFilterNode | null = null;
  #trafficTireGain: GainNode | null = null;
  #trafficStopTimer: number | null = null;
  #lastTrafficEngineGain = 0;
  #lastTrafficEngineFilterFreq = 190;
  #lastTrafficOscAFreq = 56;
  #lastTrafficOscBFreq = 112;
  #lastTrafficTireGain = 0;
  #lastTrafficTireFilterFreq = 680;
  #murmurSource: AudioBufferSourceNode | null = null;
  #murmurGain: GainNode | null = null;
  #murmurFilter: BiquadFilterNode | null = null;
  #murmurStopTimer: number | null = null;
  #lastMurmurGain = 0;
  #lastMurmurFreq = 340;
  #vinylSource: AudioBufferSourceNode | null = null;
  #recordStartedAt = 0;
  #vinylMusicSource: AudioBufferSourceNode | null = null;
  #vinylLoopBuffer: AudioBuffer | null = null;
  #vinylLoopPromise: Promise<AudioBuffer | null> | null = null;
  #vinylGain: GainNode | null = null;
  #vinylFilter: BiquadFilterNode | null = null;
  #vinylCrackleGain: GainNode | null = null;
  #vinylMusicGain: GainNode | null = null;
  #vinylSampleFilter: BiquadFilterNode | null = null;
  #vinylMusicTimer: number | null = null;
  #vinylBarIndex = 0;
  #vinylNextBarTime = 0;
  #vinylPlaying = false;
  #vinylTrackId: VinylTrackId = DEFAULT_VINYL_TRACK_ID;
  #rainSource: AudioBufferSourceNode | null = null;
  #rainGain: GainNode | null = null;
  #rainWarmFilter: BiquadFilterNode | null = null;
  #rainWarmGain: GainNode | null = null;
  #rainDrizzleFilter: BiquadFilterNode | null = null;
  #rainDrizzleGain: GainNode | null = null;
  #rainSampleFilter: BiquadFilterNode | null = null;
  #rainUsingSample = false;
  #rainStopTimer: number | null = null;
  #rainPlinkTimer: number | null = null;
  #thunderTimer: number | null = null;
  #thunderHasRolled = false;
  #lastThunderIndex = -1;
  #activeThunderSources = new Set<AudioBufferSourceNode>();
  #activeThunderGains = new Set<GainNode>();
  #rainIntensity = 0;
  #rainIndoorFactor = 0.65;
  #lastRainGain = 0;
  #lastRainWarmFreq = 280;
  #lastRainDrizzleFreq = 1150;
  #lastRainDrizzleLevel = 0.26;
  #lastRainSampleFreq = 2735;
  #lastKeySampleIndex = -1;
  #lastKeyClickTime = -1;
  #lastMopStroke = -1;
  #keyClickBurstDensity = 0;
  #lastUserTypeTime = -1;
  #userTypeNoteIndex = 0;
  #sampleBuffers = new Map<string, AudioBuffer>();
  readonly #records = new Map<VinylTrackId, AudioBuffer>();
  readonly #pressing = new Set<VinylTrackId>();
  #samplesPreloadStarted = false;
  #fireplaceSource: AudioBufferSourceNode | null = null;
  #fireplaceGain: GainNode | null = null;
  #fireplaceRumbleFilter: BiquadFilterNode | null = null;
  #fireplaceRumbleGain: GainNode | null = null;
  #fireplaceFlameFilter: BiquadFilterNode | null = null;
  #fireplaceFlameGain: GainNode | null = null;
  #fireplaceStopTimer: number | null = null;
  #fireplaceCrackleTimer: number | null = null;
  #fireplaceProximity = 0;
  #lastFireplaceGain = 0;
  #lastFireplaceRumbleFreq = 150;
  #lastFireplaceFlameFreq = 340;
  #natureChirpTimer: number | null = null;
  #natureState = { day: 1, rain: 0, edge: 99 };
  #natureConfigured = false;
  #natureMode: "birds" | "crickets" | "none" = "none";
  #parkSource: AudioBufferSourceNode | null = null;
  #parkFilter: BiquadFilterNode | null = null;
  #parkGain: GainNode | null = null;
  #parkStopTimer: number | null = null;
  #lastParkGain = 0;
  #lastParkFreq = 420;
  #cricketAlternator = false;
  #noiseBuffer: AudioBuffer | null = null;
  #whiteNoiseBuffer: AudioBuffer | null = null;
  #rainNoiseBuffer: AudioBuffer | null = null;
  #visibilityHandler: (() => void) | null = null;
  #stateChangeHandler: (() => void) | null = null;
  #masterFadedIn = false;
  readonly #makeNoise: MakeNoise;

  constructor(noise: MakeNoise = makeNoise) {
    this.#makeNoise = noise;
  }

  #resumeContextAndLoops(): void {
    const ctx = this.#ctx;
    if (!ctx || document.hidden || this.#muted) return;
    if (ctx.state === "suspended") {
      const result = ctx.resume();
      if (result && typeof result.then === "function") {
        void result.then(() => {
          this.#startActiveLoopsIfRunning();
        }).catch(() => undefined);
      }
      this.#fadeMasterIn(0.25);
      this.#startActiveLoops();
      return;
    }
    if (ctx.state === "running") {
      if (!this.#masterFadedIn) {
        this.#fadeMasterIn(0.25);
      }
      this.#startActiveLoops();
    }
  }

  #startActiveLoopsIfRunning(): void {
    const ctx = this.#ctx;
    if (!ctx || document.hidden || this.#muted || ctx.state !== "running") return;
    if (!this.#masterFadedIn) {
      this.#fadeMasterIn(0.25);
    }
    this.#startActiveLoops();
  }

  #startActiveLoops(): void {
    if (this.#vinylPlaying) {
      this.#ensureVinylSource();
    }
    if (this.#rainIntensity > 0.01) {
      this.#applyActiveRain(this.#rainIntensity, this.#rainIndoorFactor);
    }
    if (this.#fireplaceProximity > 0.02) {
      this.#applyActiveFireplace(this.#fireplaceProximity);
    }
    if (this.#natureConfigured) {
      this.#syncNatureAmbience();
    }
  }

  warmUp(): void {
    if (this.#vinylPlaying && !this.#muted) void this.#pressRecord(this.#vinylTrackId);
  }

  unlock(): void {
    if (this.#ctx) {
      this.#resumeContextAndLoops();
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    let ctx: AudioContext;
    try {
      ctx = new Ctor({ latencyHint: "playback" });
    } catch {
      ctx = new Ctor();
    }
    this.#ctx = ctx;

    const masterGain = ctx.createGain();
    this.#masterGain = masterGain;
    if (!document.hidden && !this.#muted) {
      this.#fadeMasterIn(0.65);
    } else {
      this.#silenceMasterImmediately();
    }
    if (typeof ctx.createDynamicsCompressor === "function") {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.14;
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
      this.#compressor = compressor;
    } else {
      masterGain.connect(ctx.destination);
    }

    if (typeof ctx.createConvolver === "function") {
      const reverbSend = ctx.createBiquadFilter();
      reverbSend.type = "lowpass";
      reverbSend.frequency.value = 2600;
      reverbSend.Q.value = 0.707;

      const convolver = ctx.createConvolver();

      const reverbWetGain = ctx.createGain();
      reverbWetGain.gain.value = 0.13;

      reverbSend.connect(convolver);
      convolver.connect(reverbWetGain);
      reverbWetGain.connect(masterGain);

      this.#reverbSend = reverbSend;
      this.#convolver = convolver;
      this.#reverbWetGain = reverbWetGain;
    }

    const trafficEngineOscBGain = ctx.createGain();
    trafficEngineOscBGain.gain.value = 0.35;

    const trafficEngineFilter = ctx.createBiquadFilter();
    trafficEngineFilter.type = "lowpass";
    trafficEngineFilter.frequency.value = 190;
    trafficEngineFilter.Q.value = 0.7;

    const trafficEngineGain = ctx.createGain();
    trafficEngineGain.gain.value = 0;

    trafficEngineOscBGain.connect(trafficEngineFilter);
    trafficEngineFilter.connect(trafficEngineGain);

    const trafficTireFilter = ctx.createBiquadFilter();
    trafficTireFilter.type = "bandpass";
    trafficTireFilter.frequency.value = 680;
    trafficTireFilter.Q.value = 0.85;

    const trafficTireGain = ctx.createGain();
    trafficTireGain.gain.value = 0;

    trafficTireFilter.connect(trafficTireGain);

    this.#trafficEngineOscBGain = trafficEngineOscBGain;
    this.#trafficEngineFilter = trafficEngineFilter;
    this.#trafficEngineGain = trafficEngineGain;
    this.#trafficTireFilter = trafficTireFilter;
    this.#trafficTireGain = trafficTireGain;

    const murmurFilter = ctx.createBiquadFilter();
    murmurFilter.type = "bandpass";
    murmurFilter.frequency.value = 340;
    murmurFilter.Q.value = 0.95;

    const murmurGain = ctx.createGain();
    murmurGain.gain.value = 0;

    murmurFilter.connect(murmurGain);

    this.#murmurFilter = murmurFilter;
    this.#murmurGain = murmurGain;

    const vinylFilter = ctx.createBiquadFilter();
    vinylFilter.type = "bandpass";
    vinylFilter.frequency.value = 1100;
    vinylFilter.Q.value = 1.1;

    const vinylGain = ctx.createGain();
    vinylGain.gain.value = 0;

    vinylFilter.connect(vinylGain);

    this.#vinylFilter = vinylFilter;
    this.#vinylGain = vinylGain;

    const rainWarmFilter = ctx.createBiquadFilter();
    rainWarmFilter.type = "lowpass";
    rainWarmFilter.frequency.value = 280;
    rainWarmFilter.Q.value = 0.55;

    const rainWarmGain = ctx.createGain();
    rainWarmGain.gain.value = 0.52;

    const rainDrizzleFilter = ctx.createBiquadFilter();
    rainDrizzleFilter.type = "bandpass";
    rainDrizzleFilter.frequency.value = 1150;
    rainDrizzleFilter.Q.value = 0.42;

    const rainDrizzleGain = ctx.createGain();
    rainDrizzleGain.gain.value = 0.26;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;

    rainWarmFilter.connect(rainWarmGain);
    rainWarmGain.connect(rainGain);
    rainDrizzleFilter.connect(rainDrizzleGain);
    rainDrizzleGain.connect(rainGain);

    this.#rainWarmFilter = rainWarmFilter;
    this.#rainWarmGain = rainWarmGain;
    this.#rainDrizzleFilter = rainDrizzleFilter;
    this.#rainDrizzleGain = rainDrizzleGain;
    this.#rainGain = rainGain;

    const fireplaceRumbleFilter = ctx.createBiquadFilter();
    fireplaceRumbleFilter.type = "lowpass";
    fireplaceRumbleFilter.frequency.value = 150;
    fireplaceRumbleFilter.Q.value = 0.85;

    const fireplaceRumbleGain = ctx.createGain();
    fireplaceRumbleGain.gain.value = 0.85;

    const fireplaceFlameFilter = ctx.createBiquadFilter();
    fireplaceFlameFilter.type = "bandpass";
    fireplaceFlameFilter.frequency.value = 340;
    fireplaceFlameFilter.Q.value = 1.1;

    const fireplaceFlameGain = ctx.createGain();
    fireplaceFlameGain.gain.value = 0.22;

    const fireplaceGain = ctx.createGain();
    fireplaceGain.gain.value = 0;

    fireplaceRumbleFilter.connect(fireplaceRumbleGain);
    fireplaceRumbleGain.connect(fireplaceGain);
    fireplaceFlameFilter.connect(fireplaceFlameGain);
    fireplaceFlameGain.connect(fireplaceGain);
    this.#routeOutput(fireplaceGain, true);

    this.#fireplaceRumbleFilter = fireplaceRumbleFilter;
    this.#fireplaceRumbleGain = fireplaceRumbleGain;
    this.#fireplaceFlameFilter = fireplaceFlameFilter;
    this.#fireplaceFlameGain = fireplaceFlameGain;
    this.#fireplaceGain = fireplaceGain;

    const initialSampleCutoff = this.#indoorCutoffForRain(this.#rainIndoorFactor);
    const rainSampleFilter = ctx.createBiquadFilter();
    rainSampleFilter.type = "lowpass";
    rainSampleFilter.frequency.value = initialSampleCutoff;
    rainSampleFilter.Q.value = 0.6;
    rainSampleFilter.connect(rainGain);
    this.#rainSampleFilter = rainSampleFilter;
    this.#lastRainSampleFreq = initialSampleCutoff;

    const parkFilter = ctx.createBiquadFilter();
    parkFilter.type = "bandpass";
    parkFilter.frequency.value = 420;
    parkFilter.Q.value = 0.72;

    const parkGain = ctx.createGain();
    parkGain.gain.value = 0;

    parkFilter.connect(parkGain);

    this.#parkFilter = parkFilter;
    this.#parkGain = parkGain;

    const weatherBus = ctx.createGain();
    weatherBus.gain.value = this.#volumes.weather;
    weatherBus.connect(masterGain);
    if (this.#reverbSend) {
      weatherBus.connect(this.#reverbSend);
    }
    this.#weatherBus = weatherBus;

    const musicBus = ctx.createGain();
    musicBus.gain.value = this.#volumes.music;
    musicBus.connect(masterGain);
    if (this.#reverbSend) {
      musicBus.connect(this.#reverbSend);
    }
    this.#musicBus = musicBus;

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = this.#volumes.sfx;
    sfxBus.connect(masterGain);
    this.#sfxBus = sfxBus;

    trafficEngineGain.connect(weatherBus);
    trafficTireGain.connect(weatherBus);
    rainGain.connect(weatherBus);
    parkGain.connect(weatherBus);
    vinylGain.connect(musicBus);
    murmurGain.connect(sfxBus);
    fireplaceGain.disconnect();
    fireplaceGain.connect(sfxBus);
    if (this.#reverbSend) {
      fireplaceGain.connect(this.#reverbSend);
    }

    const onVisibility = () => {
      if (!this.#ctx) return;
      if (document.hidden) {
        this.#stopTrafficSourceImmediately();
        this.#stopMurmurSourceImmediately();
        this.#stopVinylSourceImmediately();
        this.#stopRainSourceImmediately();
        this.#stopFireplaceSourceImmediately();
        this.#stopParkSourceImmediately();
        this.#clearNatureChirpTimer();
        this.#silenceMasterImmediately();
        if (this.#ctx.state === "running") {
          void this.#ctx.suspend();
        }
      } else if (!this.#muted) {
        this.#resumeContextAndLoops();
      }
    };
    this.#visibilityHandler = onVisibility;
    document.addEventListener("visibilitychange", onVisibility);

    const onStateChange = () => {
      if (this.#ctx !== ctx) return;
      this.#startActiveLoopsIfRunning();
    };
    this.#stateChangeHandler = onStateChange;
    if (typeof ctx.addEventListener === "function") {
      ctx.addEventListener("statechange", onStateChange);
    }

    this.#makeNoise(ctx.sampleRate, (name, channels) => this.#receiveNoise(ctx, name, channels));

    if ((document.hidden || this.#muted) && ctx.state === "running") {
      void ctx.suspend();
    } else if (!document.hidden && !this.#muted && ctx.state === "running") {
      this.#startActiveLoops();
    } else if (!document.hidden && !this.#muted && ctx.state === "suspended") {
      const result = ctx.resume();
      if (result && typeof result.then === "function") {
        void result.then(() => {
          this.#startActiveLoopsIfRunning();
        }).catch(() => undefined);
      }
    }
  }

  #receiveNoise(ctx: AudioContext, name: NoiseName, channels: NoiseChannels): void {
    if (this.#ctx !== ctx) return;
    const buffer = ctx.createBuffer(channels.length, channels[0]!.length, ctx.sampleRate);
    channels.forEach((samples, channel) => buffer.getChannelData(channel).set(samples));
    switch (name) {
      case "white":
        this.#whiteNoiseBuffer = buffer;
        this.#preloadSamples(ctx);
        break;
      case "echo":
        if (this.#convolver) this.#convolver.buffer = buffer;
        break;
      case "brown":
        this.#noiseBuffer = buffer;
        break;
      case "rain":
        this.#rainNoiseBuffer = buffer;
        this.#startActiveLoopsIfRunning();
        break;
    }
  }

  #resolveSampleUrl(path: string): string {
    if (typeof window !== "undefined" && window.location) {
      return publicAssetUrl(path);
    }
    return path;
  }

  #indoorCutoffForRain(indoorFactor: number): number {
    const clamped = Number.isFinite(indoorFactor) ? Math.max(0, Math.min(1, indoorFactor)) : 0.65;
    return 6200 * Math.pow(1750 / 6200, clamped);
  }

  async #loadSampleBuffer(ctx: AudioContext, path: string): Promise<AudioBuffer | null> {
    try {
      const response = await fetch(this.#resolveSampleUrl(path));
      if (!response.ok) return null;
      const raw = await response.arrayBuffer();
      if (this.#ctx !== ctx) return null;
      const decoded = await ctx.decodeAudioData(raw);
      const stateAfter: AudioContextState = ctx.state;
      if (this.#ctx !== ctx || stateAfter === "closed") return null;
      this.#sampleBuffers.set(path, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  #preloadSamples(ctx: AudioContext): void {
    if (
      this.#samplesPreloadStarted ||
      typeof fetch !== "function" ||
      typeof ctx.decodeAudioData !== "function"
    ) {
      return;
    }
    this.#samplesPreloadStarted = true;
    void this.#loadSampleBuffer(ctx, RAIN_SAMPLE_PATH).then((buf) => {
      if (
        !buf ||
        this.#ctx !== ctx ||
        ctx.state !== "running" ||
        this.#muted ||
        document.hidden ||
        this.#rainIntensity <= 0.01 ||
        this.#rainUsingSample
      ) {
        return;
      }
      if (this.#rainSource) {
        try {
          this.#rainSource.stop();
        } catch {
        }
        this.#rainSource.disconnect();
        this.#rainSource = null;
      }
      this.#clearRainPlinkTimer();
      this.#applyActiveRain(this.#rainIntensity, this.#rainIndoorFactor);
    });
    for (const path of THUNDER_SAMPLE_PATHS) {
      void this.#loadSampleBuffer(ctx, path);
    }
    for (const path of KEY_SAMPLE_PATHS) {
      void this.#loadSampleBuffer(ctx, path);
    }
  }

  #silenceMasterImmediately(): void {
    this.#masterFadedIn = false;
    if (!this.#ctx || !this.#masterGain) return;
    const now = this.#ctx.currentTime;
    this.#masterGain.gain.cancelScheduledValues(now);
    this.#masterGain.gain.setValueAtTime(0.0001, now);
  }

  #fadeMasterIn(durationSeconds: number): void {
    if (!this.#ctx || !this.#masterGain) return;
    this.#masterFadedIn = true;
    const now = this.#ctx.currentTime;
    const target = Math.max(0.0001, 0.85 * this.#volumes.master);
    this.#masterGain.gain.cancelScheduledValues(now);
    this.#masterGain.gain.setValueAtTime(0.0001, now);
    this.#masterGain.gain.linearRampToValueAtTime(target, now + durationSeconds);
  }

  #activeContext(): AudioContext | null {
    const ctx = this.#ctx;
    if (this.#muted || document.hidden || !ctx || ctx.state !== "running") {
      return null;
    }
    return ctx;
  }

  #routeOutput(node: AudioNode, sendReverb: boolean): void {
    const target = this.#sfxBus ?? this.#masterGain;
    if (!target) return;
    node.connect(target);
    if (sendReverb && this.#reverbSend) {
      node.connect(this.#reverbSend);
    }
  }

  #createLowpassBus(
    ctx: AudioContext,
    start: number,
    freqStart: number,
    q: number,
    reverb: boolean,
  ): BiquadFilterNode {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(freqStart, start);
    filter.Q.setValueAtTime(q, start);
    this.#routeOutput(filter, reverb);
    return filter;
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

  #scheduleParam(
    param: AudioParam,
    next: number,
    prev: number,
    now: number,
    timeConstant: number,
    epsilon = 0.0004,
  ): number {
    if (Math.abs(next - prev) < epsilon && (next === 0) === (prev === 0)) {
      return prev;
    }
    param.setTargetAtTime(next, now, timeConstant);
    return next;
  }

  #ensureTrafficSource(): void {
    if (
      !this.#ctx ||
      !this.#noiseBuffer ||
      !this.#trafficEngineFilter ||
      !this.#trafficEngineOscBGain ||
      !this.#trafficEngineGain ||
      !this.#trafficTireFilter ||
      !this.#trafficTireGain
    ) {
      return;
    }
    if (this.#trafficStopTimer !== null) {
      window.clearTimeout(this.#trafficStopTimer);
      this.#trafficStopTimer = null;
    }
    if (this.#trafficOscA && this.#trafficOscB && this.#trafficTireSource) return;
    const now = this.#ctx.currentTime;
    this.#trafficEngineGain.gain.cancelScheduledValues(now);
    this.#trafficEngineGain.gain.setValueAtTime(0, now);
    this.#lastTrafficEngineGain = 0;

    this.#trafficTireGain.gain.cancelScheduledValues(now);
    this.#trafficTireGain.gain.setValueAtTime(0, now);
    this.#lastTrafficTireGain = 0;

    const oscA = this.#ctx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.setValueAtTime(56, now);
    oscA.connect(this.#trafficEngineFilter);
    oscA.start(now);
    this.#trafficOscA = oscA;
    this.#lastTrafficOscAFreq = 56;

    const oscB = this.#ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.setValueAtTime(112, now);
    oscB.connect(this.#trafficEngineOscBGain);
    oscB.start(now);
    this.#trafficOscB = oscB;
    this.#lastTrafficOscBFreq = 112;

    const src = this.#ctx.createBufferSource();
    src.buffer = this.#noiseBuffer;
    src.loop = true;
    src.connect(this.#trafficTireFilter);
    src.start(now, Math.random() * 4);
    this.#trafficTireSource = src;
  }

  #stopTrafficSourceImmediately(): void {
    if (this.#trafficStopTimer !== null) {
      window.clearTimeout(this.#trafficStopTimer);
      this.#trafficStopTimer = null;
    }
    if (this.#ctx) {
      const now = this.#ctx.currentTime;
      if (this.#trafficEngineGain) {
        this.#trafficEngineGain.gain.cancelScheduledValues(now);
        this.#trafficEngineGain.gain.setValueAtTime(0, now);
      }
      if (this.#trafficTireGain) {
        this.#trafficTireGain.gain.cancelScheduledValues(now);
        this.#trafficTireGain.gain.setValueAtTime(0, now);
      }
    }
    this.#lastTrafficEngineGain = 0;
    this.#lastTrafficTireGain = 0;
    if (this.#trafficOscA) {
      try {
        this.#trafficOscA.stop();
      } catch {
      }
      this.#trafficOscA.disconnect();
      this.#trafficOscA = null;
    }
    if (this.#trafficOscB) {
      try {
        this.#trafficOscB.stop();
      } catch {
      }
      this.#trafficOscB.disconnect();
      this.#trafficOscB = null;
    }
    if (this.#trafficTireSource) {
      try {
        this.#trafficTireSource.stop();
      } catch {
      }
      this.#trafficTireSource.disconnect();
      this.#trafficTireSource = null;
    }
  }

  #scheduleTrafficStop(): void {
    if (
      (!this.#trafficOscA && !this.#trafficOscB && !this.#trafficTireSource) ||
      this.#trafficStopTimer !== null
    ) {
      return;
    }
    this.#trafficStopTimer = window.setTimeout(() => {
      this.#trafficStopTimer = null;
      this.#stopTrafficSourceImmediately();
    }, 450);
  }

  #ensureMurmurSource(): void {
    if (!this.#ctx || !this.#noiseBuffer || !this.#murmurFilter || !this.#murmurGain) return;
    if (this.#murmurStopTimer !== null) {
      window.clearTimeout(this.#murmurStopTimer);
      this.#murmurStopTimer = null;
    }
    if (this.#murmurSource) return;
    const now = this.#ctx.currentTime;
    this.#murmurGain.gain.cancelScheduledValues(now);
    this.#murmurGain.gain.setValueAtTime(0, now);
    this.#lastMurmurGain = 0;
    const src = this.#ctx.createBufferSource();
    src.buffer = this.#noiseBuffer;
    src.loop = true;
    src.connect(this.#murmurFilter);
    src.start(now, Math.random() * 4);
    this.#murmurSource = src;
  }

  #stopMurmurSourceImmediately(): void {
    if (this.#murmurStopTimer !== null) {
      window.clearTimeout(this.#murmurStopTimer);
      this.#murmurStopTimer = null;
    }
    if (this.#murmurGain && this.#ctx) {
      this.#murmurGain.gain.cancelScheduledValues(this.#ctx.currentTime);
      this.#murmurGain.gain.setValueAtTime(0, this.#ctx.currentTime);
    }
    this.#lastMurmurGain = 0;
    if (this.#murmurSource) {
      try {
        this.#murmurSource.stop();
      } catch {
      }
      this.#murmurSource.disconnect();
      this.#murmurSource = null;
    }
  }

  #scheduleMurmurStop(): void {
    if (!this.#murmurSource || this.#murmurStopTimer !== null) return;
    this.#murmurStopTimer = window.setTimeout(() => {
      this.#murmurStopTimer = null;
      this.#stopMurmurSourceImmediately();
    }, 450);
  }

  #clearVinylMusicTimer(): void {
    if (this.#vinylMusicTimer !== null) {
      window.clearTimeout(this.#vinylMusicTimer);
      this.#vinylMusicTimer = null;
    }
  }

  #playSustainedTone(
    spec: ToneSpec,
    sustainRatio: number,
    sustainFraction: number,
  ): OscillatorNode {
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

    const attack = Math.min(spec.attack, spec.duration * 0.25);
    const holdEnd = Math.max(attack + 0.01, Math.min(spec.duration * sustainFraction, spec.duration - 0.02));
    const sustainLevel = Math.max(0.0002, spec.peak * sustainRatio);
    const floor = Math.max(0.0001, spec.peak * 0.004);
    const gain = spec.ctx.createGain();
    gain.gain.setValueAtTime(0, spec.start);
    gain.gain.linearRampToValueAtTime(spec.peak, spec.start + attack);
    gain.gain.exponentialRampToValueAtTime(sustainLevel, spec.start + holdEnd);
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

  #scheduleVinylRhodesChord(
    ctx: BaseAudioContext,
    rhodesBus: BiquadFilterNode,
    chord: readonly [number, number, number, number],
    start: number,
    duration: number,
    velocity: number,
    strumStep: number,
  ): void {
    for (let i = 0; i < chord.length; i += 1) {
      const freq = chord[i];
      if (freq === undefined) continue;
      const noteStart = start + i * strumStep;
      const noteDuration = Math.max(0.24, duration - i * 0.022);
      this.#playSustainedTone(
        {
          ctx,
          type: "sine",
          start: noteStart,
          duration: noteDuration,
          freqStart: freq * 1.0018,
          freqMid: { value: freq * 0.9985, timeOffset: noteDuration * 0.48 },
          freqEnd: freq * 1.0008,
          peak: 0.036 * velocity,
          attack: 0.032,
          reverb: false,
          target: rhodesBus,
        },
        0.58,
        0.65,
      );
      this.#playSustainedTone(
        {
          ctx,
          type: "triangle",
          start: noteStart,
          duration: noteDuration * 0.92,
          freqStart: freq * 0.9977,
          freqEnd: freq * 0.9992,
          peak: 0.013 * velocity,
          attack: 0.038,
          reverb: false,
          target: rhodesBus,
        },
        0.52,
        0.62,
      );
      this.#playTone({
        ctx,
        type: "sine",
        start: noteStart,
        duration: 0.13,
        freqStart: freq * 2,
        peak: 0.011 * velocity,
        attack: 0.004,
        reverb: false,
        target: rhodesBus,
      });
    }
  }

  #scheduleVinylBassNote(
    ctx: BaseAudioContext,
    bassBus: BiquadFilterNode,
    freq: number,
    start: number,
    duration: number,
    velocity: number,
  ): void {
    this.#playSustainedTone(
      {
        ctx,
        type: "sine",
        start,
        duration,
        freqStart: freq * 1.001,
        freqEnd: freq * 0.999,
        peak: 0.068 * velocity,
        attack: 0.028,
        reverb: false,
        target: bassBus,
      },
      0.56,
      0.62,
    );
    this.#playSustainedTone(
      {
        ctx,
        type: "triangle",
        start,
        duration: duration * 0.72,
        freqStart: freq,
        peak: 0.024 * velocity,
        attack: 0.018,
        reverb: false,
        target: bassBus,
      },
      0.45,
      0.55,
    );
  }

  #scheduleVinylBar(
    ctx: BaseAudioContext,
    musicGain: GainNode,
    barIndex: number,
    barStart: number,
    noiseBuffer: AudioBuffer,
  ): void {
    const bar = VINYL_PROGRESSION[barIndex % VINYL_PROGRESSION.length];
    if (!bar) return;

    const rhodesBus = ctx.createBiquadFilter();
    rhodesBus.type = "lowpass";
    rhodesBus.frequency.setValueAtTime(1800, barStart);
    rhodesBus.frequency.exponentialRampToValueAtTime(1320, barStart + VINYL_BAR_SECONDS * 0.62);
    rhodesBus.frequency.exponentialRampToValueAtTime(1680, barStart + VINYL_BAR_SECONDS * 0.72);
    rhodesBus.frequency.exponentialRampToValueAtTime(1240, barStart + VINYL_BAR_SECONDS);
    rhodesBus.Q.setValueAtTime(0.75, barStart);
    rhodesBus.connect(musicGain);

    const bassBus = ctx.createBiquadFilter();
    bassBus.type = "lowpass";
    bassBus.frequency.setValueAtTime(320, barStart);
    bassBus.Q.setValueAtTime(0.7, barStart);
    bassBus.connect(musicGain);

    const beatThreeAnd = barStart + VINYL_BEAT_SECONDS * 2.5 + VINYL_SWING_SECONDS;

    this.#scheduleVinylRhodesChord(
      ctx,
      rhodesBus,
      bar.chord,
      barStart,
      VINYL_BEAT_SECONDS * 2.45,
      1,
      0.018,
    );
    this.#scheduleVinylRhodesChord(
      ctx,
      rhodesBus,
      bar.chord,
      beatThreeAnd,
      VINYL_BEAT_SECONDS * 1.35,
      0.58,
      0.015,
    );

    this.#scheduleVinylBassNote(ctx, bassBus, bar.bassRoot, barStart, VINYL_BEAT_SECONDS * 2.2, 1);
    this.#scheduleVinylBassNote(
      ctx,
      bassBus,
      bar.bassFifth,
      beatThreeAnd,
      VINYL_BEAT_SECONDS * 1.25,
      0.78,
    );

    for (const note of bar.melody) {
      const swing = Math.abs((note.beatOffset % 1) - 0.5) < 0.01 ? VINYL_SWING_SECONDS : 0;
      const noteStart = barStart + note.beatOffset * VINYL_BEAT_SECONDS + swing;
      this.#playSustainedTone(
        {
          ctx,
          type: "sine",
          start: noteStart,
          duration: note.duration,
          freqStart: note.freq * 1.0015,
          freqMid: { value: note.freq * 0.9988, timeOffset: note.duration * 0.5 },
          freqEnd: note.freq * 1.0005,
          peak: 0.026,
          attack: 0.016,
          reverb: false,
          target: rhodesBus,
        },
        0.5,
        0.58,
      );
      this.#playTone({
        ctx,
        type: "triangle",
        start: noteStart,
        duration: 0.09,
        freqStart: note.freq * 2,
        peak: 0.007,
        attack: 0.003,
        reverb: false,
        target: rhodesBus,
      });
    }

    const kickHits: ReadonlyArray<{ readonly offset: number; readonly peak: number }> =
      barIndex % 2 === 1
        ? [
            { offset: 0, peak: 0.055 },
            { offset: VINYL_BEAT_SECONDS * 1.5 + VINYL_SWING_SECONDS, peak: 0.028 },
            { offset: VINYL_BEAT_SECONDS * 2, peak: 0.044 },
          ]
        : [
            { offset: 0, peak: 0.055 },
            { offset: VINYL_BEAT_SECONDS * 2, peak: 0.044 },
          ];
    for (const kick of kickHits) {
      this.#playTone({
        ctx,
        type: "sine",
        start: barStart + kick.offset,
        duration: 0.14,
        freqStart: 108,
        freqEnd: 44,
        peak: kick.peak,
        attack: 0.003,
        reverb: false,
        target: bassBus,
      });
    }

    const snareBeats = [1, 3];
    for (const beat of snareBeats) {
      const snareStart = barStart + beat * VINYL_BEAT_SECONDS;
      this.#playFilteredNoise({
        ctx,
        buffer: noiseBuffer,
        filterType: "bandpass",
        start: snareStart,
        duration: 0.085,
        freqStart: 1650,
        q: 1.3,
        peak: 0.014,
        attack: 0.004,
        reverb: false,
        target: musicGain,
      });
      this.#playTone({
        ctx,
        type: "triangle",
        start: snareStart,
        duration: 0.032,
        freqStart: 260,
        freqEnd: 165,
        peak: 0.011,
        attack: 0.0015,
        reverb: false,
        target: musicGain,
      });
    }

    for (let step = 0; step < 8; step += 1) {
      const isOffbeat = step % 2 === 1;
      const hatStart =
        barStart + step * VINYL_BEAT_SECONDS * 0.5 + (isOffbeat ? VINYL_SWING_SECONDS : 0);
      this.#playFilteredNoise({
        ctx,
        buffer: noiseBuffer,
        filterType: "bandpass",
        start: hatStart,
        duration: 0.028,
        freqStart: isOffbeat ? 5100 : 4600,
        q: 2.2,
        peak: isOffbeat ? 0.0042 : 0.0065,
        attack: 0.003,
        reverb: false,
        target: musicGain,
      });
    }

    const popOffsets = [0.42 + Math.random() * 0.75, 1.9 + Math.random() * 0.9];
    for (const popOffset of popOffsets) {
      this.#playFilteredNoise({
        ctx,
        buffer: noiseBuffer,
        filterType: "bandpass",
        start: barStart + popOffset,
        duration: 0.0045,
        freqStart: 1500 + Math.random() * 700,
        q: 2.4,
        peak: 0.0038,
        attack: 0.0005,
        reverb: false,
        target: musicGain,
      });
    }
  }

  #ensureVinylLoopBuffer(sampleRate: number): Promise<AudioBuffer | null> {
    if (this.#vinylLoopBuffer) {
      return Promise.resolve(this.#vinylLoopBuffer);
    }
    if (this.#vinylLoopPromise) {
      return this.#vinylLoopPromise;
    }
    const OfflineCtor =
      typeof window !== "undefined" ? window.OfflineAudioContext : undefined;
    if (typeof OfflineCtor !== "function") {
      return Promise.resolve(null);
    }

    const totalDuration = VINYL_PROGRESSION.length * VINYL_BAR_SECONDS;
    const rate = Number.isFinite(sampleRate) && sampleRate >= 8000 ? Math.round(sampleRate) : 44100;
    const frameCount = Math.ceil(totalDuration * rate);

    this.#vinylLoopPromise = (async () => {
      try {
        const offline = new OfflineCtor(2, frameCount, rate);
        const noiseFrames = Math.ceil(rate * 1.5);
        const whiteNoise = offline.createBuffer(1, noiseFrames, rate);
        const noiseData = whiteNoise.getChannelData(0);
        for (let i = 0; i < noiseFrames; i += 1) {
          noiseData[i] = Math.random() * 2 - 1;
        }

        const loopGain = offline.createGain();
        loopGain.gain.setValueAtTime(0, 0);
        loopGain.gain.linearRampToValueAtTime(1, 0.012);
        loopGain.gain.setValueAtTime(1, Math.max(0.02, totalDuration - 0.015));
        loopGain.gain.linearRampToValueAtTime(0, totalDuration);
        loopGain.connect(offline.destination);

        for (let barIndex = 0; barIndex < VINYL_PROGRESSION.length; barIndex += 1) {
          this.#scheduleVinylBar(
            offline,
            loopGain,
            barIndex,
            barIndex * VINYL_BAR_SECONDS,
            whiteNoise,
          );
        }

        const rendered = await offline.startRendering();
        if (!this.#ctx) {
          return null;
        }
        this.#vinylLoopBuffer = rendered;
        if (
          this.#vinylPlaying &&
          this.#vinylSource &&
          !this.#vinylMusicSource &&
          this.#vinylMusicGain &&
          !this.#muted &&
          !document.hidden &&
          this.#ctx.state !== "closed"
        ) {
          this.#switchVinylToPrerenderedLoop(rendered);
        }
        return rendered;
      } catch {
        this.#vinylLoopPromise = null;
        return null;
      }
    })();

    return this.#vinylLoopPromise;
  }

  #switchVinylToPrerenderedLoop(buffer: AudioBuffer): void {
    const ctx = this.#ctx;
    const vinylGain = this.#vinylGain;
    if (!ctx || !vinylGain || this.#vinylMusicSource || !this.#vinylPlaying) return;
    this.#clearVinylMusicTimer();
    const now = ctx.currentTime;
    const oldMusicGain = this.#vinylMusicGain;
    if (oldMusicGain) {
      oldMusicGain.gain.cancelScheduledValues(now);
      oldMusicGain.gain.setValueAtTime(oldMusicGain.gain.value, now);
      oldMusicGain.gain.linearRampToValueAtTime(0, now + 0.18);
    }

    const nextGain = ctx.createGain();
    nextGain.gain.setValueAtTime(0, now);
    nextGain.gain.linearRampToValueAtTime(1, now + 0.18);
    nextGain.connect(vinylGain);
    this.#vinylMusicGain = nextGain;

    const musicSrc = ctx.createBufferSource();
    musicSrc.buffer = buffer;
    musicSrc.loop = true;
    musicSrc.connect(nextGain);
    musicSrc.start(now, (this.#vinylBarIndex * VINYL_BAR_SECONDS) % buffer.duration);
    this.#vinylMusicSource = musicSrc;
  }

  #pumpVinylMusic(): void {
    this.#clearVinylMusicTimer();
    const ctx = this.#ctx;
    const musicGain = this.#vinylMusicGain;
    if (
      !ctx ||
      !musicGain ||
      !this.#whiteNoiseBuffer ||
      !this.#vinylPlaying ||
      this.#vinylMusicSource !== null ||
      this.#muted ||
      document.hidden ||
      ctx.state === "closed"
    ) {
      return;
    }

    const barStart = Math.max(ctx.currentTime + 0.04, this.#vinylNextBarTime);
    this.#scheduleVinylBar(
      ctx,
      musicGain,
      this.#vinylBarIndex,
      barStart,
      this.#whiteNoiseBuffer,
    );
    this.#vinylBarIndex = (this.#vinylBarIndex + 1) % VINYL_PROGRESSION.length;
    this.#vinylNextBarTime = barStart + VINYL_BAR_SECONDS;

    const remainingSeconds = this.#vinylNextBarTime - ctx.currentTime - 0.25;
    const delayMs = Math.max(
      100,
      Math.min(Math.round(VINYL_BAR_SECONDS * 1000), Math.round(remainingSeconds * 1000)),
    );
    this.#vinylMusicTimer = window.setTimeout(() => {
      this.#vinylMusicTimer = null;
      this.#pumpVinylMusic();
    }, delayMs);
  }

  async #pressRecord(trackId: VinylTrackId): Promise<void> {
    if (this.#records.has(trackId) || this.#pressing.has(trackId)) return;
    this.#pressing.add(trackId);
    const record = await pressRecord(trackId);
    this.#pressing.delete(trackId);
    if (record) this.#records.set(trackId, record);
    const ctx = this.#ctx;
    if (!ctx || !this.#vinylSource || this.#vinylTrackId !== trackId) return;
    if (record) {
      this.#startVinylRecord(ctx, record, 0.04);
      return;
    }
    this.#startVinylProceduralFallback(ctx, 0.04);
    void this.#ensureVinylLoopBuffer(ctx.sampleRate);
  }

  #startVinylRecord(ctx: AudioContext, buffer: AudioBuffer, initialDelay: number): void {
    const vinylGain = this.#vinylGain;
    if (!vinylGain || !this.#vinylPlaying || this.#muted || document.hidden || ctx.state === "closed") {
      return;
    }
    this.#clearVinylMusicTimer();
    const now = ctx.currentTime;
    if (this.#vinylMusicSource) {
      try {
        this.#vinylMusicSource.stop();
      } catch {
      }
      this.#vinylMusicSource.disconnect();
      this.#vinylMusicSource = null;
    }
    if (this.#vinylSampleFilter) {
      this.#vinylSampleFilter.disconnect();
      this.#vinylSampleFilter = null;
    }
    if (this.#vinylMusicGain) {
      this.#vinylMusicGain.gain.cancelScheduledValues(now);
      this.#vinylMusicGain.gain.setValueAtTime(0, now);
      this.#vinylMusicGain = null;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(9200, now);
    filter.Q.setValueAtTime(0.6, now);

    const musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(0, now);
    musicGain.gain.linearRampToValueAtTime(0.24, now + 0.2);

    filter.connect(musicGain);
    musicGain.connect(vinylGain);
    this.#vinylSampleFilter = filter;
    this.#vinylMusicGain = musicGain;

    const musicSrc = ctx.createBufferSource();
    musicSrc.buffer = buffer;
    musicSrc.loop = true;
    musicSrc.connect(filter);
    this.#recordStartedAt = takeRecordStart(this.#vinylTrackId);
    musicSrc.start(now + initialDelay, ((Date.now() - this.#recordStartedAt) / 1000) % buffer.duration);
    this.#vinylMusicSource = musicSrc;
  }

  #startVinylProceduralFallback(ctx: AudioContext, initialDelay: number): void {
    if (!this.#vinylGain || !this.#vinylPlaying || this.#muted || document.hidden || ctx.state === "closed") {
      return;
    }
    const now = ctx.currentTime;
    const musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(1, now);
    musicGain.connect(this.#vinylGain);
    this.#vinylMusicGain = musicGain;

    if (this.#vinylLoopBuffer) {
      const musicSrc = ctx.createBufferSource();
      musicSrc.buffer = this.#vinylLoopBuffer;
      musicSrc.loop = true;
      musicSrc.connect(musicGain);
      musicSrc.start(now + initialDelay);
      this.#vinylMusicSource = musicSrc;
      return;
    }

    this.#vinylNextBarTime = now + initialDelay;
    this.#pumpVinylMusic();
  }

  #ensureVinylSource(initialDelay = 0.04): void {
    if (
      !this.#ctx ||
      !this.#noiseBuffer ||
      !this.#whiteNoiseBuffer ||
      !this.#vinylFilter ||
      !this.#vinylGain
    ) {
      return;
    }
    if (this.#muted || document.hidden || this.#ctx.state === "closed") return;
    if (this.#vinylSource) return;
    const ctx = this.#ctx;
    const now = ctx.currentTime;
    if (!this.#vinylCrackleGain) {
      const crackleGain = ctx.createGain();
      crackleGain.gain.setValueAtTime(0.0024, now);
      crackleGain.connect(this.#vinylFilter);
      this.#vinylCrackleGain = crackleGain;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.#noiseBuffer;
    src.loop = true;
    src.connect(this.#vinylCrackleGain);
    src.start(now, Math.random() * 4);
    this.#vinylSource = src;

    this.#vinylGain.gain.cancelScheduledValues(now);
    this.#vinylGain.gain.setValueAtTime(0, now);
    this.#vinylGain.gain.setTargetAtTime(1, now, 0.22);

    const record = this.#records.get(this.#vinylTrackId);
    if (record) this.#startVinylRecord(ctx, record, initialDelay);
    else void this.#pressRecord(this.#vinylTrackId);
  }

  #stopVinylSourceImmediately(): void {
    this.#clearVinylMusicTimer();
    if (this.#ctx) {
      const now = this.#ctx.currentTime;
      if (this.#vinylGain) {
        this.#vinylGain.gain.cancelScheduledValues(now);
        this.#vinylGain.gain.setValueAtTime(0, now);
      }
      if (this.#vinylMusicGain) {
        this.#vinylMusicGain.gain.cancelScheduledValues(now);
        this.#vinylMusicGain.gain.setValueAtTime(0, now);
      }
    }
    if (this.#vinylSampleFilter) {
      this.#vinylSampleFilter.disconnect();
      this.#vinylSampleFilter = null;
    }
    this.#vinylMusicGain = null;
    if (this.#vinylMusicSource) {
      try {
        this.#vinylMusicSource.stop();
      } catch {
      }
      this.#vinylMusicSource.disconnect();
      this.#vinylMusicSource = null;
    }
    if (this.#vinylSource) {
      try {
        this.#vinylSource.stop();
      } catch {
      }
      this.#vinylSource.disconnect();
      this.#vinylSource = null;
    }
  }

  #ensureRainSource(): void {
    if (
      !this.#ctx ||
      !this.#rainNoiseBuffer ||
      !this.#rainWarmFilter ||
      !this.#rainDrizzleFilter ||
      !this.#rainSampleFilter ||
      !this.#rainGain
    ) {
      return;
    }
    if (this.#muted || document.hidden || this.#ctx.state === "closed") return;
    if (this.#rainStopTimer !== null) {
      window.clearTimeout(this.#rainStopTimer);
      this.#rainStopTimer = null;
    }
    if (this.#rainSource) return;
    const now = this.#ctx.currentTime;
    this.#rainGain.gain.cancelScheduledValues(now);
    this.#rainGain.gain.setValueAtTime(0, now);
    this.#lastRainGain = 0;
    const sampleBuf = this.#sampleBuffers.get(RAIN_SAMPLE_PATH);
    const src = this.#ctx.createBufferSource();
    src.loop = true;
    if (sampleBuf) {
      src.buffer = sampleBuf;
      src.connect(this.#rainSampleFilter);
      src.start(now, Math.random() * Math.max(0, sampleBuf.duration - 0.1));
      this.#rainUsingSample = true;
    } else {
      src.buffer = this.#rainNoiseBuffer;
      src.connect(this.#rainWarmFilter);
      src.connect(this.#rainDrizzleFilter);
      src.start(now, Math.random() * 8);
      this.#rainUsingSample = false;
    }
    this.#rainSource = src;
  }

  #clearRainPlinkTimer(): void {
    if (this.#rainPlinkTimer !== null) {
      window.clearTimeout(this.#rainPlinkTimer);
      this.#rainPlinkTimer = null;
    }
  }

  #playRaindropPlink(ctx: AudioContext, intensity: number): void {
    const now = ctx.currentTime;
    const baseFreq = 620 + Math.random() * 360;
    const peak = (0.0014 + Math.random() * 0.0008) * intensity;
    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.032 + Math.random() * 0.014,
      freqStart: baseFreq,
      freqEnd: baseFreq * 1.18,
      peak,
      attack: 0.004,
      reverb: true,
    });
  }

  #ensureRainPlinkTimer(): void {
    if (
      this.#rainPlinkTimer !== null ||
      !this.#rainSource ||
      this.#rainUsingSample ||
      this.#rainIntensity <= 0.35
    ) {
      return;
    }
    const delayMs = Math.round(1800 + Math.random() * 2400);
    this.#rainPlinkTimer = window.setTimeout(() => {
      this.#rainPlinkTimer = null;
      const ctx = this.#activeContext();
      if (!ctx || !this.#rainSource || this.#rainUsingSample || this.#rainIntensity <= 0.35) {
        return;
      }
      this.#playRaindropPlink(ctx, this.#rainIntensity);
      this.#ensureRainPlinkTimer();
    }, delayMs);
  }

  #clearThunderTimer(): void {
    if (this.#thunderTimer !== null) {
      window.clearTimeout(this.#thunderTimer);
      this.#thunderTimer = null;
    }
  }

  #stopThunderImmediately(): void {
    this.#clearThunderTimer();
    if (this.#ctx) {
      const now = this.#ctx.currentTime;
      for (const gain of this.#activeThunderGains) {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(0, now);
      }
    }
    this.#activeThunderGains.clear();
    for (const src of this.#activeThunderSources) {
      try {
        src.stop();
      } catch {
      }
      src.disconnect();
    }
    this.#activeThunderSources.clear();
  }

  #playDistantThunder(ctx: AudioContext, intensity: number, indoorFactor: number): void {
    const now = ctx.currentTime;
    const indoor = Math.max(0, Math.min(1, indoorFactor));
    const targetGain = (0.08 + Math.random() * 0.08) * intensity * (1 - indoor * 0.25);
    const cutoff = 900 * Math.pow(260 / 900, indoor);

    const loadedThunder: AudioBuffer[] = [];
    for (const path of THUNDER_SAMPLE_PATHS) {
      const buf = this.#sampleBuffers.get(path);
      if (buf) {
        loadedThunder.push(buf);
      }
    }

    if (loadedThunder.length > 0) {
      let pick = Math.floor(Math.random() * loadedThunder.length);
      if (loadedThunder.length > 1 && pick === this.#lastThunderIndex) {
        pick = (pick + 1 + Math.floor(Math.random() * (loadedThunder.length - 1))) % loadedThunder.length;
      }
      this.#lastThunderIndex = pick;
      const buffer = loadedThunder[pick];
      if (!buffer) return;

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.setValueAtTime(0.94 + Math.random() * 0.12, now);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(cutoff, now);
      filter.Q.setValueAtTime(0.65, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(targetGain, now);

      src.connect(filter);
      filter.connect(gain);
      this.#routeOutput(gain, true);

      this.#activeThunderSources.add(src);
      this.#activeThunderGains.add(gain);
      src.onended = () => {
        this.#activeThunderSources.delete(src);
        this.#activeThunderGains.delete(gain);
        try {
          src.disconnect();
        } catch {
        }
      };
      src.start(now, 0, buffer.duration);
      return;
    }

    if (!this.#noiseBuffer) return;
    const duration = Math.min(4.8, this.#noiseBuffer.duration);
    const src = ctx.createBufferSource();
    src.buffer = this.#noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.max(70, 145 * (1 - indoor * 0.38)), now);
    filter.frequency.exponentialRampToValueAtTime(48, now + duration);
    filter.Q.setValueAtTime(0.7, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(targetGain * 0.45, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    this.#routeOutput(gain, true);

    this.#activeThunderSources.add(src);
    this.#activeThunderGains.add(gain);
    src.onended = () => {
      this.#activeThunderSources.delete(src);
      this.#activeThunderGains.delete(gain);
      try {
        src.disconnect();
      } catch {
      }
    };
    src.start(now, 0, duration);
  }

  #ensureThunderTimer(): void {
    if (
      this.#thunderTimer !== null ||
      !this.#rainSource ||
      this.#rainIntensity <= 0.35 ||
      this.#muted ||
      document.hidden ||
      !this.#ctx ||
      this.#ctx.state !== "running"
    ) {
      return;
    }
    const delayMs = this.#thunderHasRolled
      ? Math.round(18000 + Math.random() * 20000)
      : Math.round(7000 + Math.random() * 7000);
    this.#thunderTimer = window.setTimeout(() => {
      this.#thunderTimer = null;
      const ctx = this.#activeContext();
      if (!ctx || !this.#rainSource || this.#rainIntensity <= 0.35) {
        return;
      }
      this.#thunderHasRolled = true;
      this.#playDistantThunder(ctx, this.#rainIntensity, this.#rainIndoorFactor);
      this.#ensureThunderTimer();
    }, delayMs);
  }

  #applyActiveRain(intensity: number, indoorFactor: number): void {
    if (
      !this.#ctx ||
      !this.#rainGain ||
      !this.#rainWarmFilter ||
      !this.#rainDrizzleFilter ||
      !this.#rainDrizzleGain ||
      !this.#rainSampleFilter
    ) {
      return;
    }
    this.#ensureRainSource();
    if (!this.#rainSource) return;
    const now = this.#ctx.currentTime;
    if (this.#rainUsingSample) {
      const targetGain = Math.pow(intensity, 0.9) * 0.075;
      const sampleCutoff = this.#indoorCutoffForRain(indoorFactor);
      this.#lastRainGain = this.#scheduleParam(
        this.#rainGain.gain,
        targetGain,
        this.#lastRainGain,
        now,
        0.35,
      );
      this.#lastRainSampleFreq = this.#scheduleParam(
        this.#rainSampleFilter.frequency,
        sampleCutoff,
        this.#lastRainSampleFreq,
        now,
        0.35,
        0.5,
      );
      this.#clearRainPlinkTimer();
    } else {
      const targetGain = Math.pow(intensity, 0.9) * 0.017;
      const warmFreq = 240 + intensity * 120;
      const drizzleFreq = 980 + intensity * 380;
      const drizzleLevel = 0.2 + intensity * 0.12;
      this.#lastRainGain = this.#scheduleParam(
        this.#rainGain.gain,
        targetGain,
        this.#lastRainGain,
        now,
        0.35,
      );
      this.#lastRainWarmFreq = this.#scheduleParam(
        this.#rainWarmFilter.frequency,
        warmFreq,
        this.#lastRainWarmFreq,
        now,
        0.38,
        0.1,
      );
      this.#lastRainDrizzleFreq = this.#scheduleParam(
        this.#rainDrizzleFilter.frequency,
        drizzleFreq,
        this.#lastRainDrizzleFreq,
        now,
        0.38,
        0.1,
      );
      this.#lastRainDrizzleLevel = this.#scheduleParam(
        this.#rainDrizzleGain.gain,
        drizzleLevel,
        this.#lastRainDrizzleLevel,
        now,
        0.38,
      );
      if (intensity > 0.35) {
        this.#ensureRainPlinkTimer();
      } else {
        this.#clearRainPlinkTimer();
      }
    }
    if (intensity > 0.35) {
      this.#ensureThunderTimer();
    } else {
      this.#clearThunderTimer();
      this.#thunderHasRolled = false;
    }
  }

  #stopRainSourceImmediately(): void {
    if (this.#rainStopTimer !== null) {
      window.clearTimeout(this.#rainStopTimer);
      this.#rainStopTimer = null;
    }
    this.#clearRainPlinkTimer();
    this.#stopThunderImmediately();
    if (this.#rainGain && this.#ctx) {
      this.#rainGain.gain.cancelScheduledValues(this.#ctx.currentTime);
      this.#rainGain.gain.setValueAtTime(0, this.#ctx.currentTime);
    }
    this.#lastRainGain = 0;
    this.#rainUsingSample = false;
    if (this.#rainSource) {
      try {
        this.#rainSource.stop();
      } catch {
      }
      this.#rainSource.disconnect();
      this.#rainSource = null;
    }
  }

  #scheduleRainStop(): void {
    if (!this.#rainSource || this.#rainStopTimer !== null) return;
    this.#rainStopTimer = window.setTimeout(() => {
      this.#rainStopTimer = null;
      this.#stopRainSourceImmediately();
    }, 450);
  }

  #ensureFireplaceSource(): void {
    if (
      !this.#ctx ||
      !this.#noiseBuffer ||
      !this.#fireplaceRumbleFilter ||
      !this.#fireplaceFlameFilter ||
      !this.#fireplaceGain
    ) {
      return;
    }
    if (this.#muted || document.hidden || this.#ctx.state === "closed") return;
    if (this.#fireplaceStopTimer !== null) {
      window.clearTimeout(this.#fireplaceStopTimer);
      this.#fireplaceStopTimer = null;
    }
    if (this.#fireplaceSource) return;
    const now = this.#ctx.currentTime;
    this.#fireplaceGain.gain.cancelScheduledValues(now);
    this.#fireplaceGain.gain.setValueAtTime(0, now);
    this.#lastFireplaceGain = 0;
    const src = this.#ctx.createBufferSource();
    src.buffer = this.#noiseBuffer;
    src.loop = true;
    src.connect(this.#fireplaceRumbleFilter);
    src.connect(this.#fireplaceFlameFilter);
    src.start(now, Math.random() * 4);
    this.#fireplaceSource = src;
  }

  #clearFireplaceCrackleTimer(): void {
    if (this.#fireplaceCrackleTimer !== null) {
      window.clearTimeout(this.#fireplaceCrackleTimer);
      this.#fireplaceCrackleTimer = null;
    }
  }

  #playWoodCrackle(ctx: AudioContext, proximity: number): void {
    if (!this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const snapFreq = 2300 + Math.random() * 2300;
    const snapPeak = (0.012 + Math.random() * 0.014) * proximity;
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.005 + Math.random() * 0.005,
      freqStart: snapFreq,
      q: 3.1 + Math.random() * 1.1,
      peak: snapPeak,
      attack: 0.0005,
      reverb: true,
    });
    if (Math.random() < 0.45) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + 0.018 + Math.random() * 0.032,
        duration: 0.0045 + Math.random() * 0.004,
        freqStart: 2700 + Math.random() * 1900,
        q: 3.5,
        peak: snapPeak * 0.65,
        attack: 0.0005,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.004,
        duration: 0.016,
        freqStart: 210 + Math.random() * 80,
        freqEnd: 95,
        peak: 0.009 * proximity,
        attack: 0.0008,
        reverb: true,
      });
    }
  }

  #ensureFireplaceCrackleTimer(): void {
    if (
      this.#fireplaceCrackleTimer !== null ||
      !this.#fireplaceSource ||
      this.#fireplaceProximity <= 0.02
    ) {
      return;
    }
    const density = 0.5 + this.#fireplaceProximity * 0.6;
    const delayMs = Math.round((220 + Math.random() * 620) / density);
    this.#fireplaceCrackleTimer = window.setTimeout(() => {
      this.#fireplaceCrackleTimer = null;
      const ctx = this.#activeContext();
      if (
        !ctx ||
        !this.#fireplaceSource ||
        this.#fireplaceProximity <= 0.02
      ) {
        return;
      }
      this.#playWoodCrackle(ctx, this.#fireplaceProximity);
      this.#ensureFireplaceCrackleTimer();
    }, delayMs);
  }

  #applyActiveFireplace(proximity: number): void {
    if (
      !this.#ctx ||
      !this.#fireplaceGain ||
      !this.#fireplaceRumbleFilter ||
      !this.#fireplaceFlameFilter
    ) {
      return;
    }
    this.#ensureFireplaceSource();
    if (!this.#fireplaceSource) return;
    const now = this.#ctx.currentTime;
    const targetGain = Math.pow(proximity, 0.9) * 0.045;
    const rumbleFreq = 115 + proximity * 110;
    const flameFreq = 290 + proximity * 160;
    this.#lastFireplaceGain = this.#scheduleParam(
      this.#fireplaceGain.gain,
      targetGain,
      this.#lastFireplaceGain,
      now,
      0.18,
    );
    this.#lastFireplaceRumbleFreq = this.#scheduleParam(
      this.#fireplaceRumbleFilter.frequency,
      rumbleFreq,
      this.#lastFireplaceRumbleFreq,
      now,
      0.2,
      0.1,
    );
    this.#lastFireplaceFlameFreq = this.#scheduleParam(
      this.#fireplaceFlameFilter.frequency,
      flameFreq,
      this.#lastFireplaceFlameFreq,
      now,
      0.2,
      0.1,
    );
    this.#ensureFireplaceCrackleTimer();
  }

  #stopFireplaceSourceImmediately(): void {
    if (this.#fireplaceStopTimer !== null) {
      window.clearTimeout(this.#fireplaceStopTimer);
      this.#fireplaceStopTimer = null;
    }
    this.#clearFireplaceCrackleTimer();
    if (this.#fireplaceGain && this.#ctx) {
      this.#fireplaceGain.gain.cancelScheduledValues(this.#ctx.currentTime);
      this.#fireplaceGain.gain.setValueAtTime(0, this.#ctx.currentTime);
    }
    this.#lastFireplaceGain = 0;
    if (this.#fireplaceSource) {
      try {
        this.#fireplaceSource.stop();
      } catch {
      }
      this.#fireplaceSource.disconnect();
      this.#fireplaceSource = null;
    }
  }

  #scheduleFireplaceStop(): void {
    if (!this.#fireplaceSource || this.#fireplaceStopTimer !== null) return;
    this.#fireplaceStopTimer = window.setTimeout(() => {
      this.#fireplaceStopTimer = null;
      this.#stopFireplaceSourceImmediately();
    }, 450);
  }

  setMuted(muted: boolean): void {
    this.#muted = muted;
    saveAudioSetting(AUDIO_MUTED_STORAGE_KEY, muted);
    this.#notifyMasterVolumeFollowers();
    if (muted) {
      this.#stopTrafficSourceImmediately();
      this.#stopMurmurSourceImmediately();
      this.#stopVinylSourceImmediately();
      this.#stopRainSourceImmediately();
      this.#stopFireplaceSourceImmediately();
      this.#stopParkSourceImmediately();
      this.#clearNatureChirpTimer();
      this.#silenceMasterImmediately();
      if (this.#ctx && this.#ctx.state === "running") {
        void this.#ctx.suspend();
      }
    } else if (!document.hidden && this.#ctx) {
      this.#resumeContextAndLoops();
    }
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
    if (this.#ctx) {
      const now = this.#ctx.currentTime;
      if (this.#masterGain && !this.#muted && this.#masterFadedIn) {
        this.#masterGain.gain.cancelScheduledValues(now);
        this.#masterGain.gain.setTargetAtTime(Math.max(0.0001, 0.85 * next.master), now, 0.04);
      }
      if (this.#weatherBus) {
        this.#weatherBus.gain.setTargetAtTime(next.weather, now, 0.04);
      }
      if (this.#musicBus) {
        this.#musicBus.gain.setTargetAtTime(next.music, now, 0.04);
      }
      if (this.#sfxBus) {
        this.#sfxBus.gain.setTargetAtTime(next.sfx, now, 0.04);
      }
    }
    return next;
  }

  playMopStroke(volume = 1): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    if (start - this.#lastMopStroke < 0.16) return;
    this.#lastMopStroke = start;
    const duration = 0.19 + Math.random() * 0.05;
    const stroke = {
      ctx,
      start,
      duration,
      attack: duration * 0.36,
      filterType: "bandpass",
      q: 0.55,
      reverb: false,
    } as const;
    this.#playFilteredNoise({
      ...stroke,
      buffer: this.#noiseBuffer,
      freqStart: 480 + Math.random() * 120,
      freqEnd: 340,
      peak: 0.12 * volume,
    });
    this.#playFilteredNoise({
      ...stroke,
      buffer: this.#whiteNoiseBuffer,
      freqStart: 1650 + Math.random() * 280,
      freqEnd: 1050,
      peak: 0.018 * volume,
    });
  }

  playSprayBurst(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.085,
      freqStart: 4200,
      freqEnd: 5400,
      q: 1.4,
      peak: 0.055,
      attack: 0.008,
      reverb: false,
    });
  }

  playVehicleTrickSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.14,
      freqStart: 220,
      freqEnd: 620,
      peak: 0.075,
      attack: 0.008,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.05,
      duration: 0.24,
      freqStart: 1200,
      freqEnd: 2900,
      q: 2.2,
      peak: 0.06,
      attack: 0.02,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: now + 0.72,
      duration: 0.12,
      freqStart: 140,
      freqEnd: 55,
      peak: 0.09,
      attack: 0.005,
      reverb: false,
    });
  }

  playFootstep(surface: "wood" | "stone"): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const pitch = 0.92 + Math.random() * 0.16;
    const vel = 0.9 + Math.random() * 0.2;
    const toeDelay = 0.015 + Math.random() * 0.006;

    if (surface === "wood") {
      this.#playTone({
        ctx,
        type: "sine",
        start: now,
        duration: 0.036,
        freqStart: 118 * pitch,
        freqEnd: 62 * pitch,
        peak: 0.026 * vel,
        attack: 0.002,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.024,
        freqStart: 430 * pitch,
        freqEnd: 290 * pitch,
        q: 2.1,
        peak: 0.015 * vel,
        attack: 0.0018,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + toeDelay,
        duration: 0.018,
        freqStart: 980 * pitch,
        q: 1.5,
        peak: 0.006 * vel,
        attack: 0.0015,
        reverb: false,
      });
      return;
    }

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.024,
      freqStart: 168 * pitch,
      freqEnd: 88 * pitch,
      peak: 0.018 * vel,
      attack: 0.0015,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.02,
      freqStart: 1620 * pitch,
      freqEnd: 1180 * pitch,
      q: 2.0,
      peak: 0.012 * vel,
      attack: 0.0012,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + toeDelay,
      duration: 0.015,
      freqStart: 2750 * pitch,
      q: 1.6,
      peak: 0.0052 * vel,
      attack: 0.001,
      reverb: true,
    });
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

  playClaw(events: number, volume: number): void {
    this.play((ctx, loudness) => soundClaw(ctx, events, loudness), volume);
  }

  playSnip(volume: number): void {
    this.play(snipHair, volume);
  }

  play(ring: (ctx: BaseAudioContext, volume: number) => AudioNode, volume: number): void {
    const ctx = this.#activeContext();
    if (ctx) this.#routeOutput(ring(ctx, volume), true);
  }

  playShopBell(volume: number): void {
    this.play(ringShopBell, volume);
  }

  playSitSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.14,
      freqStart: 104,
      freqEnd: 48,
      peak: 0.042,
      attack: 0.008,
      reverb: false,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now + 0.014,
      duration: 0.075,
      freqStart: 192,
      freqEnd: 134,
      peak: 0.012,
      attack: 0.008,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#noiseBuffer,
      filterType: "lowpass",
      start: now,
      duration: 0.165,
      freqStart: 760,
      freqEnd: 210,
      q: 0.9,
      peak: 0.03,
      attack: 0.026,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.018,
      duration: 0.095,
      freqStart: 1420,
      freqEnd: 880,
      q: 1.3,
      peak: 0.011,
      attack: 0.016,
      reverb: true,
    });
  }

  playStandSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.088,
      freqStart: 58,
      freqEnd: 108,
      peak: 0.024,
      attack: 0.008,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#noiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.098,
      freqStart: 680,
      freqEnd: 1480,
      q: 1.2,
      peak: 0.021,
      attack: 0.018,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.016,
      duration: 0.068,
      freqStart: 1550,
      freqEnd: 2280,
      q: 1.4,
      peak: 0.0095,
      attack: 0.012,
      reverb: true,
    });
  }

  playKeyClick(volume = 1, variant?: "key" | "space" | "enter" | "mouse"): void {
    const ctx = this.#activeContext();
    if (!ctx || !Number.isFinite(volume) || volume <= 0.001) {
      return;
    }
    const now = ctx.currentTime;
    const v = Math.min(1.2, volume);

    if (variant !== "mouse") {
      const loadedKeys: Array<{ readonly idx: number; readonly buffer: AudioBuffer }> = [];
      for (let i = 0; i < KEY_SAMPLE_PATHS.length; i += 1) {
        const path = KEY_SAMPLE_PATHS[i];
        if (!path) continue;
        const buf = this.#sampleBuffers.get(path);
        if (buf) {
          loadedKeys.push({ idx: i, buffer: buf });
        }
      }
      if (loadedKeys.length > 0) {
        let chosen = loadedKeys[0];
        if (loadedKeys.length > 1) {
          const preferDeep = variant === "space" || variant === "enter";
          const deepEntry = preferDeep ? loadedKeys.find((entry) => entry.idx === 5) : undefined;
          if (deepEntry && deepEntry.idx !== this.#lastKeySampleIndex) {
            chosen = deepEntry;
          } else {
            const candidates = loadedKeys.filter((entry) => entry.idx !== this.#lastKeySampleIndex);
            const pool = candidates.length > 0 ? candidates : loadedKeys;
            chosen = pool[Math.floor(Math.random() * pool.length)];
          }
        }
        if (chosen) {
          this.#lastKeySampleIndex = chosen.idx;
          if (this.#lastKeyClickTime >= 0) {
            const dt = Math.max(0, now - this.#lastKeyClickTime);
            this.#keyClickBurstDensity *= Math.exp(-dt / 0.12);
          }
          this.#keyClickBurstDensity = Math.min(4, this.#keyClickBurstDensity + 1);
          this.#lastKeyClickTime = now;
          const burstScale = 1 / (1 + Math.max(0, this.#keyClickBurstDensity - 1) * 0.16);
          const targetGain = Math.min(0.24, 0.22 * v * burstScale);
          const rate =
            variant === "space"
              ? 0.95 + Math.random() * 0.04
              : 0.95 + Math.random() * 0.11;

          const src = ctx.createBufferSource();
          src.buffer = chosen.buffer;
          src.playbackRate.setValueAtTime(rate, now);

          const gain = ctx.createGain();
          gain.gain.setValueAtTime(targetGain, now);
          src.connect(gain);

          if (typeof ctx.createStereoPanner === "function") {
            const panner = ctx.createStereoPanner();
            panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.28, now);
            gain.connect(panner);
            this.#routeOutput(panner, true);
          } else {
            this.#routeOutput(gain, true);
          }
          src.start(now, 0, chosen.buffer.duration);
          return;
        }
      }
    }

    if (!this.#whiteNoiseBuffer) {
      return;
    }
    const kind =
      variant ??
      (Math.random() < 0.14
        ? "space"
        : Math.random() < 0.09
          ? "enter"
          : Math.random() < 0.08
            ? "mouse"
            : "key");
    const pitch = 0.94 + Math.random() * 0.12;

    if (kind === "mouse") {
      this.#playTone({
        ctx,
        type: "triangle",
        start: now,
        duration: 0.009,
        freqStart: 780 * pitch,
        freqEnd: 410 * pitch,
        peak: 0.018 * v,
        attack: 0.0006,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.0065,
        freqStart: 3450 * pitch,
        q: 2.3,
        peak: 0.036 * v,
        attack: 0.0005,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + 0.04,
        duration: 0.0055,
        freqStart: 2750 * pitch,
        q: 2.1,
        peak: 0.017 * v,
        attack: 0.0005,
        reverb: false,
      });
      return;
    }

    const thockStart = kind === "space" ? 158 : kind === "enter" ? 174 : 184;
    const thockEnd = kind === "space" ? 82 : kind === "enter" ? 92 : 98;
    const thockDur = kind === "space" ? 0.028 : kind === "enter" ? 0.024 : 0.02;
    const thockPeak = (kind === "space" ? 0.062 : kind === "enter" ? 0.054 : 0.044) * v;
    const stemFreq = kind === "space" ? 1900 : kind === "enter" ? 2100 : 2200;
    const stemPeak = (kind === "space" ? 0.034 : kind === "enter" ? 0.036 : 0.034) * v;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: thockDur,
      freqStart: thockStart * pitch,
      freqEnd: thockEnd * pitch,
      peak: thockPeak,
      attack: 0.001,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.008,
      freqStart: stemFreq * pitch,
      freqEnd: stemFreq * 0.8 * pitch,
      q: 1.5,
      peak: stemPeak,
      attack: 0.0005,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.024 + Math.random() * 0.008,
      duration: 0.006,
      freqStart: 780 * pitch,
      q: 1.4,
      peak: 0.012 * v,
      attack: 0.0008,
      reverb: false,
    });
  }

  playUserTypeSound(volume = 1): void {
    const ctx = this.#activeContext();
    if (!ctx || !Number.isFinite(volume) || volume <= 0.001) {
      return;
    }
    const now = ctx.currentTime;
    if (this.#lastUserTypeTime >= 0 && now - this.#lastUserTypeTime < USER_TYPE_MIN_GAP_SECONDS) {
      return;
    }
    this.#lastUserTypeTime = now;
    const v = Math.min(1.2, volume);
    const baseFreq = USER_TYPE_NOTES[this.#userTypeNoteIndex] ?? 440;
    if (this.#userTypeNoteIndex <= 0) {
      this.#userTypeNoteIndex = 1;
    } else if (this.#userTypeNoteIndex >= USER_TYPE_NOTES.length - 1) {
      this.#userTypeNoteIndex = USER_TYPE_NOTES.length - 2;
    } else {
      this.#userTypeNoteIndex += Math.random() < 0.5 ? -1 : 1;
    }
    const note = baseFreq * (0.98 + Math.random() * 0.04);

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.036,
      freqStart: note * 1.06,
      freqEnd: note * 0.94,
      peak: 0.028 * v,
      attack: 0.002,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.022,
      freqStart: note * 2.0,
      freqEnd: note * 1.85,
      peak: 0.009 * v,
      attack: 0.0015,
      reverb: true,
    });
    if (this.#whiteNoiseBuffer) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.007,
        freqStart: 2800,
        q: 3.2,
        peak: 0.006 * v,
        attack: 0.0008,
        reverb: false,
      });
    }
  }

  playShoutPop(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const base = 275 + Math.random() * 75;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.088,
      freqStart: base,
      freqMid: { value: base * 1.92, timeOffset: 0.036 },
      freqEnd: base * 1.62,
      peak: 0.046,
      attack: 0.003,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.044,
      freqStart: base * 2,
      freqEnd: base * 3.1,
      peak: 0.014,
      attack: 0.002,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.012,
      freqStart: 1380,
      q: 2.2,
      peak: 0.013,
      attack: 0.001,
      reverb: true,
    });
  }

  playTeleportSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.34,
      freqStart: 320,
      freqMid: { value: 2100, timeOffset: 0.17 },
      freqEnd: 680,
      q: 1.15,
      peak: 0.038,
      attack: 0.075,
      reverb: true,
    });

    const bus = this.#createLowpassBus(ctx, now, 1450, 0.85, true);
    bus.frequency.exponentialRampToValueAtTime(3900, now + 0.16);
    bus.frequency.exponentialRampToValueAtTime(1750, now + 0.38);

    const chord = [349.23, 440, 523.25, 659.25, 783.99];
    for (let i = 0; i < chord.length; i += 1) {
      const freq = chord[i];
      if (freq === undefined) continue;
      const noteStart = now + i * 0.016;
      this.#playTone({
        ctx,
        type: i % 2 === 0 ? "sine" : "triangle",
        start: noteStart,
        duration: 0.32 - i * 0.018,
        freqStart: freq * 0.975,
        freqEnd: freq * 1.004,
        peak: 0.024,
        attack: 0.022,
        reverb: true,
        target: bus,
      });
    }
  }

  playChairThrowSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.19,
      freqStart: 260,
      freqMid: { value: 920, timeOffset: 0.08 },
      freqEnd: 340,
      q: 1.4,
      peak: 0.06,
      attack: 0.025,
      reverb: true,
    });
  }

  playBodyFallSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    for (const [delay, strength] of [
      [0, 1],
      [0.13, 0.45],
    ] as const) {
      this.#playTone({
        ctx,
        type: "sine",
        start: now + delay,
        duration: 0.2,
        freqStart: 108,
        freqEnd: 42,
        peak: 0.2 * strength,
        attack: 0.003,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "lowpass",
        start: now + delay,
        duration: 0.16,
        freqStart: 620,
        freqEnd: 130,
        q: 0.7,
        peak: 0.1 * strength,
        attack: 0.003,
        reverb: true,
      });
    }
  }

  playChairBonkSound(hitPlayer: boolean): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.16,
      freqStart: hitPlayer ? 240 : 145,
      freqEnd: hitPlayer ? 82 : 64,
      peak: hitPlayer ? 0.18 : 0.11,
      attack: 0.004,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "lowpass",
      start: now,
      duration: 0.12,
      freqStart: hitPlayer ? 1500 : 900,
      freqEnd: 240,
      q: 0.9,
      peak: hitPlayer ? 0.09 : 0.055,
      attack: 0.002,
      reverb: true,
    });
    if (hitPlayer) {
      const notes = [659.25, 523.25, 783.99];
      for (let i = 0; i < notes.length; i += 1) {
        this.#playTone({
          ctx,
          type: "sine",
          start: now + 0.04 + i * 0.07,
          duration: 0.15,
          freqStart: notes[i]!,
          freqEnd: notes[i]! * 0.94,
          peak: 0.055,
          attack: 0.008,
          reverb: true,
        });
      }
    }
  }

  playErrorSparkSound(volume = 0.7): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer || !Number.isFinite(volume) || volume <= 0.001) return;
    const v = Math.min(1.4, volume);
    const now = ctx.currentTime;
    const pitch = 132 + Math.random() * 24;

    const metalBus = ctx.createBiquadFilter();
    metalBus.type = "bandpass";
    metalBus.frequency.setValueAtTime(980, now);
    metalBus.Q.setValueAtTime(1.6, now);
    this.#routeOutput(metalBus, true);

    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.064,
      freqStart: pitch,
      freqEnd: pitch * 0.82,
      peak: 0.014 * v,
      attack: 0.004,
      reverb: true,
      target: metalBus,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now + 0.006,
      duration: 0.046,
      freqStart: pitch * 2.45,
      freqEnd: pitch * 2.1,
      peak: 0.008 * v,
      attack: 0.003,
      reverb: true,
      target: metalBus,
    });

    const offsets = [0, 0.021, 0.048, 0.082];
    for (const offset of offsets) {
      const sparkStart = now + offset + Math.random() * 0.006;
      const sparkFreq = 2400 + Math.random() * 1800;
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: sparkStart,
        duration: 0.007 + Math.random() * 0.004,
        freqStart: sparkFreq,
        q: 3.6,
        peak: 0.024 * v,
        attack: 0.001,
        reverb: true,
      });
    }
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.016,
      duration: 0.056,
      freqStart: 3100,
      freqEnd: 1900,
      q: 1.8,
      peak: 0.007 * v,
      attack: 0.007,
      reverb: true,
    });
  }

  playSlotSpinStart(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.068,
      freqStart: 148,
      freqEnd: 54,
      peak: 0.068,
      attack: 0.002,
      reverb: false,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.04,
      freqStart: 690,
      freqEnd: 410,
      peak: 0.034,
      attack: 0.0015,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.019,
      freqStart: 1280,
      q: 2.2,
      peak: 0.042,
      attack: 0.001,
      reverb: true,
    });

    const springBus = this.#createLowpassBus(ctx, now + 0.042, 2100, 0.9, true);
    this.#playTone({
      ctx,
      type: "triangle",
      start: now + 0.045,
      duration: 0.165,
      freqStart: 330,
      freqEnd: 790,
      peak: 0.018,
      attack: 0.015,
      reverb: true,
      target: springBus,
    });

    const ratchetTimes = [0.048, 0.076, 0.102, 0.126, 0.148, 0.168];
    for (let i = 0; i < ratchetTimes.length; i += 1) {
      const offset = ratchetTimes[i];
      if (offset === undefined) continue;
      const toothStart = now + offset;
      const toothFreq = 960 + i * 220;
      this.#playTone({
        ctx,
        type: "triangle",
        start: toothStart,
        duration: 0.014,
        freqStart: toothFreq,
        freqEnd: toothFreq * 0.72,
        peak: 0.022,
        attack: 0.0008,
        reverb: true,
        target: springBus,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: toothStart,
        duration: 0.009,
        freqStart: 1850 + i * 240,
        q: 2.6,
        peak: 0.026,
        attack: 0.0006,
        reverb: true,
      });
    }
  }

  playSlotTick(step = 0): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const clampedStep = Number.isFinite(step) ? Math.max(-12, Math.min(36, step)) : 0;
    const ratio = Math.pow(2, clampedStep / 28);

    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.018,
      freqStart: 420 * ratio,
      freqEnd: 230 * ratio,
      peak: 0.042,
      attack: 0.0008,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.012,
      freqStart: 1380 * ratio,
      freqEnd: 960 * ratio,
      peak: 0.022,
      attack: 0.0006,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.008,
      freqStart: 2350 * ratio,
      q: 2.4,
      peak: 0.028,
      attack: 0.0005,
      reverb: true,
    });
  }

  playSlotJackpot(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const brassBus = this.#createLowpassBus(ctx, now, 3200, 0.85, true);
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.62,
      freqStart: 261.63,
      peak: 0.046,
      attack: 0.012,
      reverb: true,
      target: brassBus,
    });

    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i];
      if (freq === undefined) continue;
      const start = now + i * 0.048;
      this.#playTone({
        ctx,
        type: "triangle",
        start,
        duration: 0.52,
        freqStart: freq,
        peak: 0.035,
        attack: 0.008,
        reverb: true,
        target: brassBus,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: 0.2,
        freqStart: freq * 2,
        peak: 0.015,
        attack: 0.004,
        reverb: true,
      });
    }

    for (let i = 0; i < 8; i += 1) {
      const coinStart = now + 0.085 + i * 0.058 + Math.random() * 0.016;
      const coinFreq = 2680 + (i % 4) * 340 + Math.random() * 140;
      this.#playTone({
        ctx,
        type: "sine",
        start: coinStart,
        duration: 0.075,
        freqStart: coinFreq,
        peak: 0.018,
        attack: 0.001,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: coinStart,
        duration: 0.018,
        freqStart: 3950 + (i % 3) * 380,
        q: 3.2,
        peak: 0.02,
        attack: 0.0008,
        reverb: true,
      });
    }
  }

  playSlotWin(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const chimeBus = this.#createLowpassBus(ctx, now, 3400, 0.75, true);
    const notes = [523.25, 659.25, 783.99];

    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i];
      if (freq === undefined) continue;
      const start = now + i * 0.076;
      const dur = i === 2 ? 0.38 : 0.26;
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: dur,
        freqStart: freq,
        peak: 0.044,
        attack: 0.005,
        reverb: true,
        target: chimeBus,
      });
      this.#playTone({
        ctx,
        type: "triangle",
        start,
        duration: 0.055,
        freqStart: freq * 2,
        peak: 0.014,
        attack: 0.002,
        reverb: true,
        target: chimeBus,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start,
        duration: 0.009,
        freqStart: 1850 + i * 220,
        q: 2.0,
        peak: 0.012,
        attack: 0.0008,
        reverb: true,
      });
    }
  }

  playSlotLose(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const tones = [
      { start: now, freqStart: 196, freqEnd: 191, duration: 0.15 },
      { start: now + 0.128, freqStart: 146.83, freqEnd: 138.5, duration: 0.24 },
    ];

    for (const tone of tones) {
      this.#playTone({
        ctx,
        type: "sine",
        start: tone.start,
        duration: tone.duration,
        freqStart: tone.freqStart,
        freqEnd: tone.freqEnd,
        peak: 0.064,
        attack: 0.004,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: tone.start,
        duration: 0.038,
        freqStart: tone.freqStart * 3.98,
        peak: 0.016,
        attack: 0.0015,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: tone.start,
        duration: 0.014,
        freqStart: 540,
        q: 1.8,
        peak: 0.022,
        attack: 0.0012,
        reverb: true,
      });
    }
  }

  playEspressoSteam(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const steamCeil = this.#createLowpassBus(ctx, now, 4100, 0.7, true);
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.76,
      freqStart: 1450,
      freqMid: { value: 2720, timeOffset: 0.28 },
      freqEnd: 1780,
      q: 1.15,
      peak: 0.04,
      attack: 0.068,
      reverb: true,
      target: steamCeil,
    });

    const bubbleOffsets = [0.09, 0.185, 0.29, 0.395, 0.51, 0.625];
    for (const offset of bubbleOffsets) {
      const start = now + offset + Math.random() * 0.022;
      const baseFreq = 250 + Math.random() * 160;
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: 0.028 + Math.random() * 0.008,
        freqStart: baseFreq,
        freqEnd: baseFreq * 2.1,
        peak: 0.019,
        attack: 0.003,
        reverb: true,
      });
    }
  }

  playPaperRustle(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const strokes = [
      { offset: 0, duration: 0.075, freqStart: 1320, freqEnd: 2380, peak: 0.028 },
      { offset: 0.062, duration: 0.088, freqStart: 2150, freqEnd: 1420, peak: 0.03 },
      { offset: 0.138, duration: 0.064, freqStart: 1620, freqEnd: 2520, peak: 0.024 },
    ];
    for (const stroke of strokes) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + stroke.offset,
        duration: stroke.duration,
        freqStart: stroke.freqStart,
        freqEnd: stroke.freqEnd,
        q: 1.35,
        peak: stroke.peak,
        attack: 0.012,
        reverb: true,
      });
    }

    const clinkStart = now + 0.105;
    this.#playTone({
      ctx,
      type: "sine",
      start: clinkStart,
      duration: 0.115,
      freqStart: 2180,
      peak: 0.017,
      attack: 0.001,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: clinkStart,
      duration: 0.065,
      freqStart: 3490,
      peak: 0.009,
      attack: 0.0008,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: clinkStart,
      duration: 0.007,
      freqStart: 2650,
      q: 2.5,
      peak: 0.014,
      attack: 0.0006,
      reverb: true,
    });
  }

  playBicycleBell(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    for (const [ring, start] of [ctx.currentTime, ctx.currentTime + 0.17].entries()) {
      for (const [partial, share] of [[2093, 1], [4310, 0.45], [6480, 0.2]] as const) {
        this.#playTone({
          ctx,
          type: "sine",
          start,
          duration: (ring === 0 ? 0.35 : 0.9) * (0.5 + share / 2),
          freqStart: partial * (ring === 0 ? 1 : 0.94),
          peak: 0.11 * share * loudness,
          attack: 0.002,
          reverb: true,
        });
      }
    }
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
    if (!ctx || !this.#whiteNoiseBuffer || loudness === 0) return;
    for (const [filterType, freqStart, freqEnd, peak] of [["lowpass", 260, 420, 0.3], ["bandpass", 900, 640, 0.07]] as const) {
      this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType, start: ctx.currentTime, duration: 1.7, freqStart, freqEnd, q: 0.7, peak: peak * loudness, attack: 0.14, reverb: false });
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
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    for (const [i, frequency] of [310, 742, 1180, 1935, 2890].entries()) {
      const strike = start + i * 0.018 + Math.random() * 0.02;
      this.#playTone({ ctx, type: "triangle", start: strike, duration: 0.1 + Math.random() * 0.16, freqStart: frequency * (0.92 + Math.random() * 0.16), peak: (0.12 - i * 0.017) * loudness, attack: 0.001, reverb: true });
    }
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.09, freqStart: 2400, freqEnd: 900, q: 0.8, peak: 0.16 * loudness, attack: 0.001, reverb: true });
  }

  playSkateboardPop(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "triangle", start, duration: 0.07, freqStart: 520, freqEnd: 210, peak: 0.26 * loudness, attack: 0.001, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.05, freqStart: 2100, freqEnd: 900, q: 1.1, peak: 0.24 * loudness, attack: 0.001, reverb: true });
  }

  playMetalScrape(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime, duration: 0.09, freqStart: 3100 + Math.random() * 900, freqEnd: 2600, q: 5, peak: 0.09 * loudness, attack: 0.012, reverb: false });
  }

  playBite(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    for (let i = 0; i < 5; i += 1) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: ctx.currentTime + 0.24 + i * 0.022 + Math.random() * 0.01,
        duration: 0.03,
        freqStart: 1500 + Math.random() * 1700,
        freqEnd: 700,
        q: 1.4,
        peak: 0.13 * loudness * (1 - i * 0.14),
        attack: 0.001,
        reverb: false,
      });
    }
  }

  playSip(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime + 0.34;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.3, freqStart: 1900, freqEnd: 3400, q: 3.2, peak: 0.07 * loudness, attack: 0.07, reverb: false });
    this.#playTone({ ctx, type: "sine", start: start + 0.36, duration: 0.14, freqStart: 200, freqMid: { value: 118, timeOffset: 0.06 }, freqEnd: 215, peak: 0.07 * loudness, attack: 0.02, reverb: false });
  }

  playLick(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime + 0.26;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.16, freqStart: 700, freqEnd: 2100, q: 2.4, peak: 0.06 * loudness, attack: 0.04, reverb: false });
    this.#playTone({ ctx, type: "sine", start: start + 0.15, duration: 0.05, freqStart: 420, freqEnd: 980, peak: 0.05 * loudness, attack: 0.004, reverb: false });
  }

  playUmbrellaOpen(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.16, freqStart: 500, freqEnd: 1700, q: 0.9, peak: 0.1 * loudness, attack: 0.1, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "lowpass", start: start + 0.15, duration: 0.13, freqStart: 1300, freqEnd: 180, q: 0.7, peak: 0.3 * loudness, attack: 0.002, reverb: true });
    this.#playTone({ ctx, type: "triangle", start: start + 0.16, duration: 0.05, freqStart: 1450, peak: 0.05 * loudness, attack: 0.001, reverb: true });
  }

  playPatter(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const pitch = 260 + Math.random() * 420;
    this.#playTone({ ctx, type: "sine", start: ctx.currentTime, duration: 0.05, freqStart: pitch * 1.6, freqEnd: pitch, peak: (0.035 + Math.random() * 0.04) * loudness, attack: 0.001, reverb: false });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime, duration: 0.03, freqStart: 1400 + Math.random() * 900, freqEnd: 800, q: 1.2, peak: 0.04 * loudness, attack: 0.001, reverb: false });
  }

  playBlow(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime + 0.08, duration: 0.75, freqStart: 900, freqMid: { value: 1350, timeOffset: 0.3 }, freqEnd: 800, q: 1.1, peak: 0.05 * loudness, attack: 0.16, reverb: false });
  }

  playClap(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime, duration: 0.07, freqStart: 1300 + Math.random() * 500, freqEnd: 800, q: 1.1, peak: 0.34 * loudness, attack: 0.001, reverb: true });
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
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "lowpass", start, duration: 0.09, freqStart: 7000, freqEnd: 500, q: 0.7, peak: 0.42 * loudness, attack: 0.001, reverb: true });
    this.#playTone({ ctx, type: "sine", start, duration: 0.08, freqStart: 330, freqEnd: 90, peak: 0.25 * loudness, attack: 0.001, reverb: true });
  }

  playSparklerLight(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "highpass", start: ctx.currentTime, duration: 0.7, freqStart: 1800, freqMid: { value: 5200, timeOffset: 0.18 }, freqEnd: 3600, q: 0.7, peak: 0.09 * loudness, attack: 0.05, reverb: true });
  }

  playCrackle(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "highpass", start: ctx.currentTime, duration: 0.02 + Math.random() * 0.03, freqStart: 3000 + Math.random() * 3500, freqEnd: 2400, q: 0.8, peak: (0.03 + Math.random() * 0.07) * loudness, attack: 0.001, reverb: false });
  }

  playBallKnock(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "sine", start, duration: 0.13, freqStart: 210, freqEnd: 92, peak: 0.24 * loudness, attack: 0.002, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "lowpass", start, duration: 0.05, freqStart: 1400, freqEnd: 300, q: 0.8, peak: 0.1 * loudness, attack: 0.001, reverb: true });
  }

  playTouch(material: Material, loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    const { rings, rustle } = TOUCHES[material];
    for (const [pitch, peak, duration] of rings) this.#playTone({ ctx, type: "sine", start, duration, freqStart: pitch * (0.96 + Math.random() * 0.08), freqEnd: pitch * 0.92, peak: peak * loudness, attack: 0.002, reverb: true });
    const [from, to, peak, duration] = rustle;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration, freqStart: from, freqEnd: to, q: 0.7, peak: peak * loudness, attack: 0.002, reverb: true });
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
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "sine", start, duration: 0.11, freqStart: 320, freqEnd: 1180, peak: 0.2 * loudness, attack: 0.003, reverb: true });
    this.#playTone({ ctx, type: "sine", start: start + 0.09, duration: 0.08, freqStart: 620, freqEnd: 1650, peak: 0.09 * loudness, attack: 0.003, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.22, freqStart: 3200, freqEnd: 900, q: 0.8, peak: 0.08 * loudness, attack: 0.002, reverb: true });
    for (const [i, pitch] of [1318, 1760, 2637].entries()) this.#playTone({ ctx, type: "sine", start: start + 0.22 + i * 0.075, duration: 0.5, freqStart: pitch, peak: 0.035 * loudness, attack: 0.005, reverb: true });
  }

  playBinned(loudness: number, isLongShot: boolean): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "triangle", start, duration: 0.12, freqStart: 240, freqEnd: 130, peak: 0.22 * loudness, attack: 0.002, reverb: true });
    for (const delay of [0, 0.05, 0.11]) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: start + delay, duration: 0.07, freqStart: 2600 - delay * 9000, freqEnd: 700, q: 1.1, peak: (0.14 - delay) * loudness, attack: 0.002, reverb: false });
    const notes = isLongShot ? [784, 1047, 1319, 1568] : [784, 1047];
    for (const [i, pitch] of notes.entries()) this.#playTone({ ctx, type: "triangle", start: start + 0.1 + i * 0.07, duration: 0.2, freqStart: pitch, peak: 0.055 * loudness, attack: 0.004, reverb: true });
  }

  playCrumbs(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    for (let i = 0; i < 6; i += 1) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "highpass", start: ctx.currentTime + 0.12 + i * 0.045 + Math.random() * 0.03, duration: 0.03, freqStart: 2200 + Math.random() * 2000, freqEnd: 1700, q: 0.8, peak: 0.05 * loudness, attack: 0.001, reverb: false });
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
    if (!ctx || !this.#whiteNoiseBuffer) return;
    for (let i = 0; i < 7; i += 1) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime + i * 0.072, duration: 0.055, freqStart: 1500, freqEnd: 520, q: 0.9, peak: 0.075 * (1 - i / 9) * loudness, attack: 0.012, reverb: false });
  }

  playPopper(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "lowpass", start, duration: 0.13, freqStart: 9000, freqEnd: 420, q: 0.7, peak: 0.38 * loudness, attack: 0.001, reverb: true });
    this.#playTone({ ctx, type: "sine", start, duration: 0.12, freqStart: 420, freqEnd: 80, peak: 0.25 * loudness, attack: 0.001, reverb: true });
    for (let i = 0; i < 9; i += 1) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "highpass", start: start + 0.15 + i * 0.09 + Math.random() * 0.06, duration: 0.05, freqStart: 4200 + Math.random() * 2600, freqEnd: 3200, q: 0.7, peak: 0.028 * (1 - i / 10) * loudness, attack: 0.008, reverb: false });
  }

  playSplash(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "lowpass", start, duration: 0.06, freqStart: 6500, freqEnd: 900, q: 0.7, peak: 0.34 * loudness, attack: 0.001, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: start + 0.015, duration: 0.42, freqStart: 2600, freqEnd: 620, q: 0.6, peak: 0.36 * loudness, attack: 0.012, reverb: true });
    this.#playTone({ ctx, type: "sine", start, duration: 0.12, freqStart: 260, freqEnd: 70, peak: 0.28 * loudness, attack: 0.002, reverb: true });
    for (let i = 0; i < 8; i += 1) {
      const pitch = 700 + Math.random() * 900;
      this.#playTone({ ctx, type: "sine", start: start + 0.16 + i * 0.07 + Math.random() * 0.05, duration: 0.05, freqStart: pitch, freqEnd: pitch * 1.7, peak: 0.05 * (1 - i / 10) * loudness, attack: 0.002, reverb: false });
    }
  }

  playSlosh(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    for (const [delay, pitch] of [[0, 520], [0.13, 380]] as const) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime + delay, duration: 0.17, freqStart: pitch, freqMid: { value: pitch * 1.9, timeOffset: 0.07 }, freqEnd: pitch * 0.8, q: 3, peak: 0.24 * loudness, attack: 0.03, reverb: false });
  }

  playPaper(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    for (const [delay, pitch] of [[0, 2600], [0.07, 3700], [0.12, 3000]] as const) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime + delay, duration: 0.07, freqStart: pitch, freqEnd: pitch * 0.7, q: 1.1, peak: 0.07 * loudness, attack: 0.01, reverb: false });
  }

  playChalk(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const pitch = 2300 + Math.random() * 900;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime, duration: 0.09, freqStart: pitch, freqEnd: pitch * 0.8, q: 1.6, peak: 0.06 * loudness, attack: 0.02, reverb: false });
  }

  playShutter(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    for (const [delay, pitch] of [[0, 3400], [0.055, 2300]] as const) this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: start + delay, duration: 0.028, freqStart: pitch, freqEnd: pitch * 0.6, q: 1.1, peak: 0.26 * loudness, attack: 0.001, reverb: false });
    this.#playTone({ ctx, type: "sawtooth", start: start + 0.22, duration: 0.62, freqStart: 128, freqEnd: 152, peak: 0.035 * loudness, attack: 0.03, reverb: false });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: start + 0.22, duration: 0.62, freqStart: 900, freqEnd: 1300, q: 2.4, peak: 0.05 * loudness, attack: 0.05, reverb: false });
    this.#playTone({ ctx, type: "sine", start, duration: 0.9, freqStart: 5200, freqEnd: 7400, peak: 0.007 * loudness, attack: 0.3, reverb: false });
  }

  playHeave(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.2, freqStart: 520, freqEnd: 780, q: 5, peak: 0.24 * loudness, attack: 0.04, reverb: false });
    for (const [share, peak] of [[1, 0.09], [2.02, 0.05], [3.1, 0.02]] as const) this.#playTone({ ctx, type: "triangle", start, duration: 0.24, freqStart: 148 * share, freqEnd: 104 * share, peak: peak * loudness, attack: 0.03, reverb: false });
  }

  playPin(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime, duration: 0.03, freqStart: 2100, freqEnd: 900, q: 1.2, peak: 0.16 * loudness, attack: 0.001, reverb: false });
    this.#playTone({ ctx, type: "triangle", start: ctx.currentTime, duration: 0.07, freqStart: 310, freqEnd: 170, peak: 0.13 * loudness, attack: 0.001, reverb: false });
  }

  playCassette(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    for (const [delay, pitch] of [[0, 1500], [0.11, 1050]] as const) {
      this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime + delay, duration: 0.03, freqStart: pitch * 2, freqEnd: pitch, q: 1.4, peak: 0.2 * loudness, attack: 0.001, reverb: false });
      this.#playTone({ ctx, type: "triangle", start: ctx.currentTime + delay, duration: 0.05, freqStart: pitch / 5, freqEnd: pitch / 9, peak: 0.14 * loudness, attack: 0.001, reverb: false });
    }
  }

  playWhoosh(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start: ctx.currentTime, duration: 0.24, freqStart: 480, freqMid: { value: 1500, timeOffset: 0.09 }, freqEnd: 600, q: 1.3, peak: 0.12 * loudness, attack: 0.05, reverb: false });
  }

  playCatch(loudness: number, rally: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.06, freqStart: 2100, freqEnd: 700, q: 0.8, peak: 0.34 * loudness, attack: 0.001, reverb: false });
    this.#playTone({ ctx, type: "sine", start, duration: 0.09, freqStart: 260, freqEnd: 120, peak: 0.24 * loudness, attack: 0.001, reverb: false });
    const pitch = 523.25 * 2 ** (RALLY_SCALE[Math.min(rally, RALLY_SCALE.length) - 1]! / 12);
    for (const [share, peak] of [[1, 0.09], [2, 0.035]] as const) this.#playTone({ ctx, type: "triangle", start: start + 0.02, duration: 0.32, freqStart: pitch * share, peak: peak * loudness, attack: 0.004, reverb: true });
  }

  playSwish(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.26, freqStart: 5200, freqEnd: 1700, q: 1.1, peak: 0.3 * loudness, attack: 0.03, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "highpass", start: start + 0.13, duration: 0.2, freqStart: 3400, freqEnd: 6000, q: 0.7, peak: 0.1 * loudness, attack: 0.02, reverb: true });
  }

  playBouleClack(loudness: number): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const start = ctx.currentTime;
    this.#playTone({ ctx, type: "triangle", start, duration: 0.09, freqStart: 1850, freqEnd: 1620, peak: 0.1 * loudness, attack: 0.001, reverb: true });
    this.#playTone({ ctx, type: "sine", start, duration: 0.1, freqStart: 180, freqEnd: 95, peak: 0.2 * loudness, attack: 0.002, reverb: true });
    this.#playFilteredNoise({ ctx, buffer: this.#whiteNoiseBuffer, filterType: "bandpass", start, duration: 0.07, freqStart: 2600, freqEnd: 1200, q: 0.9, peak: 0.06 * loudness, attack: 0.001, reverb: false });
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

  playBookFlip(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    for (let i = 0; i < 4; i += 1) {
      const start = now + i * 0.046 + Math.random() * 0.006;
      const taper = 1 - i * 0.08;
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start,
        duration: 0.034,
        freqStart: (2380 + i * 90) * (0.95 + Math.random() * 0.1),
        freqEnd: 1320,
        q: 1.7,
        peak: 0.029 * taper,
        attack: 0.003,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: start + 0.004,
        duration: 0.026,
        freqStart: 620,
        q: 1.2,
        peak: 0.011 * taper,
        attack: 0.003,
        reverb: false,
      });
    }
  }

  playPlantRustle(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playFilteredNoise({
      ctx,
      buffer: this.#noiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.17,
      freqStart: 480,
      freqEnd: 320,
      q: 1.1,
      peak: 0.014,
      attack: 0.028,
      reverb: true,
    });

    const leaves = [
      { offset: 0, duration: 0.11, freqStart: 1550, freqEnd: 2650, peak: 0.021 },
      { offset: 0.052, duration: 0.125, freqStart: 2750, freqEnd: 1850, peak: 0.024 },
      { offset: 0.112, duration: 0.105, freqStart: 1950, freqEnd: 2850, peak: 0.018 },
    ];
    for (const leaf of leaves) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + leaf.offset,
        duration: leaf.duration,
        freqStart: leaf.freqStart,
        freqEnd: leaf.freqEnd,
        q: 1.25,
        peak: leaf.peak,
        attack: 0.024,
        reverb: true,
      });
    }
  }

  playLampSwitch(on: boolean): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    if (on) {
      this.#playTone({
        ctx,
        type: "triangle",
        start: now,
        duration: 0.014,
        freqStart: 920,
        freqEnd: 540,
        peak: 0.034,
        attack: 0.0007,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.008,
        freqStart: 2920,
        q: 2.4,
        peak: 0.04,
        attack: 0.0005,
        reverb: true,
      });

      const latchStart = now + 0.026;
      this.#playTone({
        ctx,
        type: "triangle",
        start: latchStart,
        duration: 0.017,
        freqStart: 1380,
        freqEnd: 860,
        peak: 0.042,
        attack: 0.0007,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: latchStart,
        duration: 0.009,
        freqStart: 3580,
        q: 2.5,
        peak: 0.046,
        attack: 0.0005,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: latchStart,
        duration: 0.035,
        freqStart: 240,
        freqEnd: 320,
        peak: 0.011,
        attack: 0.004,
        reverb: true,
      });
      return;
    }

    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.0065,
      freqStart: 2100,
      q: 2.1,
      peak: 0.02,
      attack: 0.0005,
      reverb: true,
    });
    const restStart = now + 0.016;
    this.#playTone({
      ctx,
      type: "triangle",
      start: restStart,
      duration: 0.022,
      freqStart: 640,
      freqEnd: 310,
      peak: 0.044,
      attack: 0.0008,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: restStart,
      duration: 0.026,
      freqStart: 188,
      freqEnd: 94,
      peak: 0.03,
      attack: 0.001,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: restStart,
      duration: 0.011,
      freqStart: 1820,
      q: 2.0,
      peak: 0.036,
      attack: 0.0007,
      reverb: true,
    });
  }

  playWhiteboardDraw(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const strokes = [
      { offset: 0, duration: 0.072, freqStart: 1280, freqEnd: 2150, peak: 0.026 },
      { offset: 0.088, duration: 0.066, freqStart: 2220, freqEnd: 1440, peak: 0.028 },
      { offset: 0.168, duration: 0.044, freqStart: 1760, freqEnd: 2420, peak: 0.023 },
    ];
    for (const stroke of strokes) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + stroke.offset,
        duration: stroke.duration,
        freqStart: stroke.freqStart,
        freqEnd: stroke.freqEnd,
        q: 3.5,
        peak: stroke.peak,
        attack: 0.008,
        reverb: true,
      });
    }
    this.#playTone({
      ctx,
      type: "sine",
      start: now + 0.008,
      duration: 0.055,
      freqStart: 1680,
      freqEnd: 2080,
      peak: 0.0055,
      attack: 0.01,
      reverb: true,
    });
  }

  playArcadeCoin(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.042,
      freqStart: 2480,
      peak: 0.028,
      attack: 0.001,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.012,
      freqStart: 3400,
      q: 2.8,
      peak: 0.032,
      attack: 0.0007,
      reverb: true,
    });

    const chuteStart = now + 0.056;
    this.#playTone({
      ctx,
      type: "sine",
      start: chuteStart,
      duration: 0.068,
      freqStart: 3120,
      peak: 0.03,
      attack: 0.001,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: chuteStart,
      duration: 0.028,
      freqStart: 320,
      freqEnd: 145,
      peak: 0.036,
      attack: 0.001,
      reverb: false,
    });

    const chipBus = this.#createLowpassBus(ctx, now + 0.1, 2900, 0.8, true);
    const notes = [659.25, 783.99, 987.77, 1318.51];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i];
      if (freq === undefined) continue;
      const start = now + 0.105 + i * 0.05;
      const duration = i === 3 ? 0.165 : 0.052;
      this.#playTone({
        ctx,
        type: "square",
        start,
        duration,
        freqStart: freq,
        peak: 0.032,
        attack: 0.002,
        reverb: true,
        target: chipBus,
      });
    }
  }

  syncVinylState(playing: boolean, trackId?: VinylTrackId | null): void {
    if (!playing) {
      if (!this.#vinylPlaying && !this.#vinylSource) return;
      this.#vinylPlaying = false;
      this.#vinylBarIndex = 0;
      this.#vinylNextBarTime = 0;
      this.#stopVinylSourceImmediately();
      return;
    }
    const nextTrack = trackId ?? this.#vinylTrackId;
    const trackChanged = nextTrack !== this.#vinylTrackId;
    this.#vinylTrackId = nextTrack;
    this.#vinylPlaying = true;
    if (!this.#activeContext()) return;
    if (trackChanged) {
      this.#stopVinylSourceImmediately();
      this.#ensureVinylSource(0.08);
    } else if (!this.#vinylSource) {
      this.#ensureVinylSource(0.08);
    }
  }

  playVinylToggle(playing: boolean, trackId?: VinylTrackId | null): void {
    if (!playing) {
      this.#vinylPlaying = false;
      this.#vinylBarIndex = 0;
      this.#vinylNextBarTime = 0;
      this.#stopVinylSourceImmediately();
      const ctx = this.#activeContext();
      if (!ctx || !this.#whiteNoiseBuffer) return;
      const now = ctx.currentTime;

      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.01,
        freqStart: 2150,
        q: 2.2,
        peak: 0.026,
        attack: 0.0006,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now,
        duration: 0.022,
        freqStart: 340,
        freqEnd: 180,
        peak: 0.024,
        attack: 0.001,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.038,
        duration: 0.032,
        freqStart: 112,
        freqEnd: 62,
        peak: 0.02,
        attack: 0.002,
        reverb: false,
      });
      return;
    }

    if (trackId) {
      this.#vinylTrackId = trackId;
    }
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#vinylPlaying = true;
    this.#vinylBarIndex = 0;
    this.#stopVinylSourceImmediately();
    this.#ensureVinylSource(0.12);

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.055,
      freqStart: 122,
      freqEnd: 46,
      peak: 0.052,
      attack: 0.002,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.009,
      freqStart: 2350,
      q: 2.6,
      peak: 0.028,
      attack: 0.0006,
      reverb: true,
    });

    const popOffsets = [0.028, 0.085];
    for (const offset of popOffsets) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + offset,
        duration: 0.005,
        freqStart: 1850 + Math.random() * 900,
        q: 2.8,
        peak: 0.012,
        attack: 0.0005,
        reverb: true,
      });
    }
  }

  playPingPongRally(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const offsets = [0, 0.186, 0.376, 0.568, 0.76];

    for (let i = 0; i < offsets.length; i += 1) {
      const baseOffset = offsets[i];
      if (baseOffset === undefined) continue;
      const jitter = i === 0 ? 0 : (Math.random() - 0.5) * 0.012;
      const start = Math.max(now, now + baseOffset + jitter);
      const pitch = 0.96 + Math.random() * 0.08;
      const decay = 1 - i * 0.055;

      if (i % 2 === 0) {
        this.#playTone({
          ctx,
          type: "sine",
          start,
          duration: 0.036,
          freqStart: 1480 * pitch,
          freqEnd: 1290 * pitch,
          peak: 0.038 * decay,
          attack: 0.0008,
          reverb: true,
        });
        this.#playTone({
          ctx,
          type: "triangle",
          start,
          duration: 0.024,
          freqStart: 640 * pitch,
          freqEnd: 410 * pitch,
          peak: 0.028 * decay,
          attack: 0.0008,
          reverb: true,
        });
        this.#playFilteredNoise({
          ctx,
          buffer: this.#whiteNoiseBuffer,
          filterType: "bandpass",
          start,
          duration: 0.011,
          freqStart: 2250 * pitch,
          q: 4.5,
          peak: 0.024 * decay,
          attack: 0.0005,
          reverb: true,
        });
      } else {
        this.#playTone({
          ctx,
          type: "sine",
          start,
          duration: 0.032,
          freqStart: 1840 * pitch,
          freqEnd: 1620 * pitch,
          peak: 0.036 * decay,
          attack: 0.0006,
          reverb: true,
        });
        this.#playTone({
          ctx,
          type: "sine",
          start,
          duration: 0.018,
          freqStart: 2960 * pitch,
          freqEnd: 2680 * pitch,
          peak: 0.014 * decay,
          attack: 0.0005,
          reverb: true,
        });
        this.#playFilteredNoise({
          ctx,
          buffer: this.#whiteNoiseBuffer,
          filterType: "bandpass",
          start,
          duration: 0.009,
          freqStart: 3100 * pitch,
          q: 5.2,
          peak: 0.022 * decay,
          attack: 0.0004,
          reverb: true,
        });
      }
    }
  }

  playAquariumFeed(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.16,
      freqStart: 1350,
      freqMid: { value: 2300, timeOffset: 0.045 },
      freqEnd: 920,
      q: 1.45,
      peak: 0.028,
      attack: 0.012,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#noiseBuffer,
      filterType: "bandpass",
      start: now + 0.008,
      duration: 0.18,
      freqStart: 580,
      freqEnd: 340,
      q: 1.3,
      peak: 0.022,
      attack: 0.018,
      reverb: true,
    });

    const bubbles: ReadonlyArray<{
      readonly offset: number;
      readonly duration: number;
      readonly freqStart: number;
      readonly freqEnd: number;
      readonly peak: number;
    }> = [
      { offset: 0.055, duration: 0.048, freqStart: 320, freqEnd: 510, peak: 0.024 },
      { offset: 0.125, duration: 0.046, freqStart: 410, freqEnd: 630, peak: 0.026 },
      { offset: 0.195, duration: 0.044, freqStart: 510, freqEnd: 760, peak: 0.027 },
      { offset: 0.27, duration: 0.042, freqStart: 610, freqEnd: 880, peak: 0.025 },
      { offset: 0.348, duration: 0.046, freqStart: 710, freqEnd: 980, peak: 0.023 },
    ];
    for (let i = 0; i < bubbles.length; i += 1) {
      const bubble = bubbles[i];
      if (!bubble) continue;
      const start = now + bubble.offset + Math.random() * 0.008;
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: bubble.duration,
        freqStart: bubble.freqStart,
        freqEnd: bubble.freqEnd,
        peak: bubble.peak,
        attack: 0.004,
        reverb: true,
      });
      if (i === 0 || i === 4) {
        this.#playFilteredNoise({
          ctx,
          buffer: this.#whiteNoiseBuffer,
          filterType: "bandpass",
          start: start + 0.012,
          duration: 0.018,
          freqStart: 1950 + i * 140,
          q: 2.6,
          peak: 0.01,
          attack: 0.002,
          reverb: true,
        });
      }
    }
  }

  playFireplaceToggle(lit: boolean): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    if (lit) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.014,
        freqStart: 4100,
        freqEnd: 2600,
        q: 3.6,
        peak: 0.042,
        attack: 0.0005,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "triangle",
        start: now,
        duration: 0.012,
        freqStart: 1850,
        freqEnd: 920,
        peak: 0.024,
        attack: 0.0005,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + 0.022,
        duration: 0.01,
        freqStart: 4650,
        q: 4.0,
        peak: 0.028,
        attack: 0.0005,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#noiseBuffer,
        filterType: "lowpass",
        start: now + 0.032,
        duration: 0.36,
        freqStart: 140,
        freqMid: { value: 680, timeOffset: 0.11 },
        freqEnd: 210,
        q: 0.9,
        peak: 0.052,
        attack: 0.055,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + 0.036,
        duration: 0.28,
        freqStart: 480,
        freqMid: { value: 1220, timeOffset: 0.1 },
        freqEnd: 420,
        q: 1.1,
        peak: 0.022,
        attack: 0.045,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.034,
        duration: 0.13,
        freqStart: 96,
        freqEnd: 46,
        peak: 0.036,
        attack: 0.012,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + 0.19,
        duration: 0.012,
        freqStart: 2750,
        q: 3.4,
        peak: 0.03,
        attack: 0.0006,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.19,
        duration: 0.028,
        freqStart: 280,
        freqEnd: 135,
        peak: 0.022,
        attack: 0.001,
        reverb: true,
      });
      return;
    }

    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.44,
      freqStart: 3200,
      freqMid: { value: 1850, timeOffset: 0.18 },
      freqEnd: 780,
      q: 1.3,
      peak: 0.032,
      attack: 0.018,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#noiseBuffer,
      filterType: "lowpass",
      start: now,
      duration: 0.36,
      freqStart: 380,
      freqEnd: 110,
      q: 0.85,
      peak: 0.028,
      attack: 0.02,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.07,
      duration: 0.009,
      freqStart: 3600,
      q: 3.2,
      peak: 0.018,
      attack: 0.0006,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.18,
      duration: 0.009,
      freqStart: 2600,
      q: 3.2,
      peak: 0.011,
      attack: 0.0006,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: now + 0.02,
      duration: 0.09,
      freqStart: 165,
      freqEnd: 78,
      peak: 0.016,
      attack: 0.008,
      reverb: true,
    });
  }

  playChessMove(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const pitch = 0.94 + Math.random() * 0.12;

    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.026,
      freqStart: 1250 * pitch,
      freqEnd: 820 * pitch,
      q: 1.4,
      peak: 0.012,
      attack: 0.004,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.022,
      freqStart: 185 * pitch,
      freqEnd: 240 * pitch,
      peak: 0.013,
      attack: 0.002,
      reverb: false,
    });

    const placeStart = now + 0.068;
    this.#playTone({
      ctx,
      type: "triangle",
      start: placeStart,
      duration: 0.042,
      freqStart: 340 * pitch,
      freqEnd: 142 * pitch,
      peak: 0.048,
      attack: 0.0012,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: placeStart,
      duration: 0.052,
      freqStart: 138 * pitch,
      freqEnd: 64 * pitch,
      peak: 0.046,
      attack: 0.0015,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: placeStart,
      duration: 0.012,
      freqStart: 2450 * pitch,
      freqEnd: 1680 * pitch,
      q: 2.6,
      peak: 0.034,
      attack: 0.0006,
      reverb: true,
    });

    const settleStart = now + 0.094;
    this.#playTone({
      ctx,
      type: "triangle",
      start: settleStart,
      duration: 0.028,
      freqStart: 275 * pitch,
      freqEnd: 128 * pitch,
      peak: 0.024,
      attack: 0.001,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: settleStart,
      duration: 0.009,
      freqStart: 1920 * pitch,
      q: 2.4,
      peak: 0.015,
      attack: 0.0006,
      reverb: true,
    });
  }

  playVendingDispense(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const servoBus = this.#createLowpassBus(ctx, now, 720, 1.1, true);
    this.#playTone({
      ctx,
      type: "sawtooth",
      start: now,
      duration: 0.24,
      freqStart: 112,
      freqMid: { value: 126, timeOffset: 0.08 },
      freqEnd: 104,
      peak: 0.024,
      attack: 0.025,
      reverb: true,
      target: servoBus,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now + 0.008,
      duration: 0.22,
      freqStart: 336,
      freqMid: { value: 378, timeOffset: 0.08 },
      freqEnd: 312,
      peak: 0.012,
      attack: 0.03,
      reverb: true,
      target: servoBus,
    });

    const spiralStart = now + 0.21;
    this.#playTone({
      ctx,
      type: "sine",
      start: spiralStart,
      duration: 0.055,
      freqStart: 1420,
      freqEnd: 1680,
      peak: 0.02,
      attack: 0.0015,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: spiralStart,
      duration: 0.028,
      freqStart: 3150,
      freqEnd: 2100,
      q: 3.2,
      peak: 0.028,
      attack: 0.001,
      reverb: true,
    });

    const dropStart = now + 0.34;
    this.#playTone({
      ctx,
      type: "sine",
      start: dropStart,
      duration: 0.095,
      freqStart: 132,
      freqEnd: 46,
      peak: 0.064,
      attack: 0.002,
      reverb: false,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: dropStart,
      duration: 0.085,
      freqStart: 520,
      freqEnd: 465,
      peak: 0.026,
      attack: 0.0012,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: dropStart,
      duration: 0.048,
      freqStart: 1650,
      freqEnd: 980,
      q: 2.2,
      peak: 0.038,
      attack: 0.001,
      reverb: true,
    });

    const bounceStart = now + 0.455;
    this.#playTone({
      ctx,
      type: "sine",
      start: bounceStart,
      duration: 0.062,
      freqStart: 118,
      freqEnd: 54,
      peak: 0.036,
      attack: 0.0015,
      reverb: false,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: bounceStart,
      duration: 0.055,
      freqStart: 690,
      freqEnd: 640,
      peak: 0.016,
      attack: 0.001,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: bounceStart,
      duration: 0.024,
      freqStart: 1920,
      q: 2.5,
      peak: 0.02,
      attack: 0.001,
      reverb: true,
    });
  }

  playSynthChord(step = 0): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const rawStep = Number.isFinite(step) ? Math.trunc(step) : 0;
    const chordIndex = ((rawStep % 4) + 4) % 4;
    const voicings: ReadonlyArray<ReadonlyArray<number>> = [
      [174.61, 220, 261.63, 329.63, 392],
      [146.83, 174.61, 220, 261.63, 329.63],
      [116.54, 174.61, 220, 293.66, 329.63],
      [130.81, 196, 233.08, 293.66, 311.13],
    ];
    const chord = voicings[chordIndex];
    if (!chord) return;

    const synthBus = this.#createLowpassBus(ctx, now, 620, 1.35, true);
    synthBus.frequency.exponentialRampToValueAtTime(1950, now + 0.16);
    synthBus.frequency.exponentialRampToValueAtTime(820, now + 0.98);

    if (this.#reverbSend) {
      const synthReverbBoost = ctx.createGain();
      synthReverbBoost.gain.setValueAtTime(0.55, now);
      synthBus.connect(synthReverbBoost);
      synthReverbBoost.connect(this.#reverbSend);
    }

    for (let i = 0; i < chord.length; i += 1) {
      const freq = chord[i];
      if (freq === undefined) continue;
      const start = now + i * 0.028;
      this.#playTone({
        ctx,
        type: "triangle",
        start,
        duration: 0.92 - i * 0.03,
        freqStart: freq * 0.9965,
        freqEnd: freq * 0.998,
        peak: 0.021,
        attack: 0.045,
        reverb: true,
        target: synthBus,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: 0.96 - i * 0.03,
        freqStart: freq * 1.0035,
        freqEnd: freq * 1.0015,
        peak: 0.024,
        attack: 0.052,
        reverb: true,
        target: synthBus,
      });
    }
  }

  updateRain(rainIntensity: number, indoorFactor?: number): void {
    const clamped = Number.isFinite(rainIntensity) ? Math.max(0, Math.min(1, rainIntensity)) : 0;
    this.#rainIntensity = clamped > 0.01 ? clamped : 0;
    if (indoorFactor !== undefined && Number.isFinite(indoorFactor)) {
      this.#rainIndoorFactor = Math.max(0, Math.min(1, indoorFactor));
    }
    if (
      !this.#ctx ||
      !this.#rainGain ||
      !this.#rainWarmFilter ||
      !this.#rainDrizzleFilter ||
      !this.#rainDrizzleGain ||
      !this.#rainSampleFilter
    ) {
      return;
    }
    if (
      this.#muted ||
      document.hidden ||
      this.#ctx.state !== "running" ||
      this.#rainIntensity <= 0.01
    ) {
      this.#clearRainPlinkTimer();
      this.#stopThunderImmediately();
      this.#thunderHasRolled = false;
      this.#lastRainGain = this.#scheduleParam(
        this.#rainGain.gain,
        0,
        this.#lastRainGain,
        this.#ctx.currentTime,
        0.14,
      );
      this.#scheduleRainStop();
      return;
    }
    this.#applyActiveRain(this.#rainIntensity, this.#rainIndoorFactor);
  }

  updateFireplace(proximity: number): void {
    const clamped = Number.isFinite(proximity) ? Math.max(0, Math.min(1, proximity)) : 0;
    this.#fireplaceProximity = clamped > 0.02 ? clamped : 0;
    if (
      !this.#ctx ||
      !this.#fireplaceGain ||
      !this.#fireplaceRumbleFilter ||
      !this.#fireplaceFlameFilter
    ) {
      return;
    }
    if (
      this.#muted ||
      document.hidden ||
      this.#ctx.state !== "running" ||
      this.#fireplaceProximity <= 0.02
    ) {
      this.#clearFireplaceCrackleTimer();
      this.#lastFireplaceGain = this.#scheduleParam(
        this.#fireplaceGain.gain,
        0,
        this.#lastFireplaceGain,
        this.#ctx.currentTime,
        0.12,
      );
      this.#scheduleFireplaceStop();
      return;
    }
    this.#applyActiveFireplace(this.#fireplaceProximity);
  }

  playDrinkSip(kind: "soda" | "coffee"): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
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
        buffer: this.#noiseBuffer!,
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
        buffer: this.#whiteNoiseBuffer,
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
        buffer: this.#noiseBuffer,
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

  playQteHit(streak = 1): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(16, Number.isFinite(streak) ? streak : 1));
    const baseFreq = 440 * Math.pow(1.06, clamped);
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.14,
      freqStart: baseFreq,
      freqEnd: baseFreq * 1.25,
      peak: 0.036,
      attack: 0.004,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: now + 0.04,
      duration: 0.16,
      freqStart: baseFreq * 1.5,
      peak: 0.024,
      attack: 0.004,
      reverb: true,
    });
  }

  playQteMiss(): void {
    const ctx = this.#activeContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.22,
      freqStart: 230,
      freqEnd: 145,
      peak: 0.038,
      attack: 0.008,
      reverb: true,
    });
  }

  #clearNatureChirpTimer(): void {
    if (this.#natureChirpTimer !== null) {
      window.clearTimeout(this.#natureChirpTimer);
      this.#natureChirpTimer = null;
    }
  }

  #playBirdSong(ctx: AudioContext, gainScale: number): void {
    const scale = Math.max(0, Math.min(1, gainScale));
    if (scale <= 0.02) return;
    const now = ctx.currentTime;
    const birdBus = this.#createLowpassBus(ctx, now, 2700, 0.65, true);
    const j = 0.94 + Math.random() * 0.12;
    const phrase = Math.floor(Math.random() * 4);

    if (phrase === 0) {
      this.#playTone({
        ctx,
        type: "sine",
        start: now,
        duration: 0.13,
        freqStart: 1580 * j,
        freqMid: { value: 1760 * j, timeOffset: 0.055 },
        freqEnd: 1710 * j,
        peak: 0.0068 * scale,
        attack: 0.022,
        reverb: true,
        target: birdBus,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.19,
        duration: 0.16,
        freqStart: 1790 * j,
        freqMid: { value: 2040 * j, timeOffset: 0.07 },
        freqEnd: 1960 * j,
        peak: 0.0076 * scale,
        attack: 0.024,
        reverb: true,
        target: birdBus,
      });
      return;
    }

    if (phrase === 1) {
      this.#playTone({
        ctx,
        type: "sine",
        start: now,
        duration: 0.11,
        freqStart: 1860 * j,
        freqEnd: 2080 * j,
        peak: 0.0058 * scale,
        attack: 0.019,
        reverb: true,
        target: birdBus,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.145,
        duration: 0.105,
        freqStart: 2140 * j,
        freqEnd: 1920 * j,
        peak: 0.0065 * scale,
        attack: 0.018,
        reverb: true,
        target: birdBus,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.285,
        duration: 0.15,
        freqStart: 1680 * j,
        freqMid: { value: 1880 * j, timeOffset: 0.06 },
        freqEnd: 1780 * j,
        peak: 0.0062 * scale,
        attack: 0.022,
        reverb: true,
        target: birdBus,
      });
      return;
    }

    if (phrase === 2) {
      this.#playTone({
        ctx,
        type: "sine",
        start: now,
        duration: 0.16,
        freqStart: 1760 * j,
        freqEnd: 1720 * j,
        peak: 0.0078 * scale,
        attack: 0.026,
        reverb: true,
        target: birdBus,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.24,
        duration: 0.21,
        freqStart: 1490 * j,
        freqEnd: 1445 * j,
        peak: 0.0072 * scale,
        attack: 0.026,
        reverb: true,
        target: birdBus,
      });
      return;
    }

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.12,
      freqStart: 1520 * j,
      freqEnd: 1740 * j,
      peak: 0.0055 * scale,
      attack: 0.02,
      reverb: true,
      target: birdBus,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: now + 0.155,
      duration: 0.12,
      freqStart: 1820 * j,
      freqEnd: 2020 * j,
      peak: 0.0068 * scale,
      attack: 0.02,
      reverb: true,
      target: birdBus,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: now + 0.31,
      duration: 0.17,
      freqStart: 1940 * j,
      freqMid: { value: 1780 * j, timeOffset: 0.08 },
      freqEnd: 1620 * j,
      peak: 0.0052 * scale,
      attack: 0.024,
      reverb: true,
      target: birdBus,
    });
  }

  #ensureParkSource(): void {
    if (!this.#ctx || !this.#parkFilter || !this.#parkGain) return;
    const buffer = this.#rainNoiseBuffer;
    if (!buffer) return;
    if (this.#parkStopTimer !== null) {
      window.clearTimeout(this.#parkStopTimer);
      this.#parkStopTimer = null;
    }
    if (this.#parkSource) return;
    const now = this.#ctx.currentTime;
    this.#parkGain.gain.cancelScheduledValues(now);
    this.#parkGain.gain.setValueAtTime(0, now);
    this.#lastParkGain = 0;
    const src = this.#ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.#parkFilter);
    const maxOffset = Math.max(0.1, buffer.duration - 1);
    src.start(now, Math.random() * maxOffset);
    this.#parkSource = src;
  }

  #stopParkSourceImmediately(): void {
    if (this.#parkStopTimer !== null) {
      window.clearTimeout(this.#parkStopTimer);
      this.#parkStopTimer = null;
    }
    if (this.#ctx && this.#parkGain) {
      const now = this.#ctx.currentTime;
      this.#parkGain.gain.cancelScheduledValues(now);
      this.#parkGain.gain.setValueAtTime(0, now);
    }
    this.#lastParkGain = 0;
    if (this.#parkSource) {
      try {
        this.#parkSource.stop();
      } catch {
      }
      this.#parkSource.disconnect();
      this.#parkSource = null;
    }
  }

  #scheduleParkStop(): void {
    if (!this.#parkSource || this.#parkStopTimer !== null) return;
    this.#parkStopTimer = window.setTimeout(() => {
      this.#parkStopTimer = null;
      this.#stopParkSourceImmediately();
    }, 450);
  }

  #syncParkBed(): void {
    if (!this.#ctx || !this.#parkGain || !this.#parkFilter) return;
    const now = this.#ctx.currentTime;
    const { day, rain, edge } = this.#natureState;
    if (
      this.#muted ||
      document.hidden ||
      this.#ctx.state !== "running" ||
      day <= 0.35 ||
      edge >= 5.5 ||
      rain >= 0.75
    ) {
      this.#lastParkGain = this.#scheduleParam(
        this.#parkGain.gain,
        0,
        this.#lastParkGain,
        now,
        0.16,
      );
      this.#scheduleParkStop();
      return;
    }
    const dayStrength = Math.max(0, Math.min(1, (day - 0.35) / 0.65));
    const edgeFactor = Math.max(0, Math.min(1, 1 - edge / 5.5));
    const rainDamp = Math.max(0, Math.min(1, 1 - rain / 0.75));
    const targetGain = 0.015 * dayStrength * edgeFactor * edgeFactor * rainDamp;
    if (targetGain <= 0.0004) {
      this.#lastParkGain = this.#scheduleParam(
        this.#parkGain.gain,
        0,
        this.#lastParkGain,
        now,
        0.16,
      );
      this.#scheduleParkStop();
      return;
    }
    this.#ensureParkSource();
    const targetFreq = 290 + dayStrength * 120 + edgeFactor * 220;
    this.#lastParkGain = this.#scheduleParam(
      this.#parkGain.gain,
      targetGain,
      this.#lastParkGain,
      now,
      0.32,
    );
    this.#lastParkFreq = this.#scheduleParam(
      this.#parkFilter.frequency,
      targetFreq,
      this.#lastParkFreq,
      now,
      0.32,
      0.5,
    );
  }

  #playNightCricket(ctx: AudioContext, gainScale: number, proximity: number): void {
    const scale = Math.max(0, Math.min(1, gainScale));
    const clampedProximity = Math.max(0, Math.min(1, proximity));
    const basePeak = (0.009 + Math.random() * 0.0042) * scale;
    if (basePeak <= 0.00025) return;

    const now = ctx.currentTime;
    this.#cricketAlternator = !this.#cricketAlternator;
    const isHighVoice = this.#cricketAlternator;
    const baseFreq = isHighVoice
      ? 4170 + Math.random() * 210
      : 3970 + Math.random() * 180;
    const amBeatHz = 36 + Math.random() * 20;
    const pairFreq = Math.min(4448, baseFreq + amBeatHz);
    const panSide = isHighVoice ? 1 : -1;
    const panValue = panSide * (0.18 + Math.random() * 0.42);

    const cricketBus = ctx.createBiquadFilter();
    cricketBus.type = "lowpass";
    cricketBus.frequency.setValueAtTime(4600 + clampedProximity * 1600, now);
    cricketBus.Q.setValueAtTime(0.65, now);

    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(panValue, now);
      cricketBus.connect(panner);
      this.#routeOutput(panner, true);
    } else {
      this.#routeOutput(cricketBus, true);
    }

    const pulseCount = Math.random() < 0.5 ? 3 : 4;
    const pulseDur = 0.028 + Math.random() * 0.014;
    const pulseGap = 0.022 + Math.random() * 0.014;
    const pulseStep = pulseDur + pulseGap;
    for (let p = 0; p < pulseCount; p += 1) {
      const contour = p === 0 ? 0.82 : p === pulseCount - 1 ? 0.86 : 1;
      const pulsePeak = basePeak * contour;
      const pulseStart = now + p * pulseStep;
      const attack = pulseDur * 0.34;
      this.#playTone({
        ctx,
        type: "sine",
        start: pulseStart,
        duration: pulseDur,
        freqStart: baseFreq,
        freqEnd: baseFreq * 0.996,
        peak: pulsePeak * 0.72,
        attack,
        reverb: true,
        target: cricketBus,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: pulseStart,
        duration: pulseDur,
        freqStart: pairFreq,
        freqEnd: pairFreq * 0.996,
        peak: pulsePeak * 0.28,
        attack,
        reverb: true,
        target: cricketBus,
      });
    }
  }

  #syncNatureAmbience(): void {
    this.#syncParkBed();
    this.#syncNatureTimer();
  }

  #syncNatureTimer(): void {
    const { day, rain, edge } = this.#natureState;
    const nextMode: "birds" | "crickets" | "none" =
      day > 0.35 && rain < 0.38
        ? "birds"
        : day < 0.35 && rain < 0.35 && edge < 5.5
          ? "crickets"
          : "none";
    if (nextMode === "none") {
      this.#clearNatureChirpTimer();
      this.#natureMode = "none";
      return;
    }
    if (nextMode !== this.#natureMode) {
      this.#clearNatureChirpTimer();
      this.#natureMode = nextMode;
    }
    this.#ensureNatureChirpTimer();
  }

  #ensureNatureChirpTimer(): void {
    if (this.#natureChirpTimer !== null || this.#natureMode === "none") return;
    const delayMs =
      this.#natureMode === "birds"
        ? Math.round(3800 + Math.random() * 4700)
        : Math.round(2200 + Math.random() * 2600);
    this.#natureChirpTimer = window.setTimeout(() => {
      this.#natureChirpTimer = null;
      const ctx = this.#activeContext();
      if (!ctx) return;
      const { day, rain, edge } = this.#natureState;
      if (day > 0.35 && rain < 0.38) {
        const dayStrength = Math.min(1, 0.25 + ((day - 0.35) / 0.65) * 0.75);
        const dryStrength = Math.max(0, Math.min(1, (0.38 - rain) / 0.38));
        const edgeFactor = edge < 10 ? 0.35 + 0.65 * (1 - edge / 10) : 0.35;
        this.#playBirdSong(ctx, dayStrength * dryStrength * edgeFactor);
        this.#natureMode = "birds";
        this.#ensureNatureChirpTimer();
      } else if (day < 0.35 && rain < 0.35 && edge < 5.5) {
        const proximity = Math.max(0, Math.min(1, 1 - edge / 5.5));
        const indoorAtten = proximity * proximity * proximity * proximity;
        const nightDepth = Math.max(0, Math.min(1, (0.35 - day) / 0.35));
        const dryStrength = Math.max(0, Math.min(1, (0.35 - rain) / 0.35));
        this.#playNightCricket(ctx, indoorAtten * nightDepth * dryStrength, proximity);
        this.#natureMode = "crickets";
        this.#ensureNatureChirpTimer();
      } else {
        this.#natureMode = "none";
      }
    }, delayMs);
  }

  updateNature(dayFactor: number, rainFactor: number, distToOuterEdgeWorld = 99): void {
    const day = Math.max(0, Math.min(1, Number.isFinite(dayFactor) ? dayFactor : 1));
    const rain = Math.max(0, Math.min(1, Number.isFinite(rainFactor) ? rainFactor : 0));
    const edge = Math.max(0, Number.isFinite(distToOuterEdgeWorld) ? distToOuterEdgeWorld : 99);
    const prev = this.#natureState;
    const unchanged =
      this.#natureConfigured &&
      Math.abs(day - prev.day) < 0.0004 &&
      Math.abs(rain - prev.rain) < 0.0004 &&
      Math.abs(edge - prev.edge) < 0.0004;
    if (!unchanged) {
      this.#natureState = { day, rain, edge };
      this.#natureConfigured = true;
    }

    if (!this.#ctx) return;
    if (this.#muted || document.hidden || this.#ctx.state !== "running") {
      this.#clearNatureChirpTimer();
      this.#stopParkSourceImmediately();
      this.#natureMode = "none";
      return;
    }
    this.#syncNatureAmbience();
  }

  updateTraffic(closestCarDistWorld: number, distToOuterEdgeWorld = 99): void {
    if (
      !this.#ctx ||
      !this.#trafficEngineGain ||
      !this.#trafficEngineFilter ||
      !this.#trafficTireGain ||
      !this.#trafficTireFilter
    ) {
      return;
    }
    const now = this.#ctx.currentTime;
    const carDist = Number.isFinite(closestCarDistWorld) ? closestCarDistWorld : 99;
    const edgeDist = Number.isFinite(distToOuterEdgeWorld) ? distToOuterEdgeWorld : 99;
    if (
      this.#muted ||
      document.hidden ||
      this.#ctx.state !== "running" ||
      edgeDist >= 5.5 ||
      carDist >= 15
    ) {
      this.#lastTrafficEngineGain = this.#scheduleParam(
        this.#trafficEngineGain.gain,
        0,
        this.#lastTrafficEngineGain,
        now,
        0.08,
      );
      this.#lastTrafficTireGain = this.#scheduleParam(
        this.#trafficTireGain.gain,
        0,
        this.#lastTrafficTireGain,
        now,
        0.08,
      );
      this.#scheduleTrafficStop();
      return;
    }
    this.#ensureTrafficSource();
    if (!this.#trafficOscA || !this.#trafficOscB) return;
    const edgeFactor = Math.max(0, Math.min(1, 1 - edgeDist / 5.5));
    const carFactor = Math.max(0, Math.min(1, 1 - (carDist - 2) / 13));
    const engineGain = edgeFactor * carFactor * (0.3 + 0.7 * carFactor) * 0.032;
    const engineFreqA = 56 + carFactor * 28;
    const engineFreqB = engineFreqA * 2;
    const engineFilterFreq = 190 + carFactor * 90;
    const tireGain = edgeFactor * carFactor * carFactor * 0.012;
    const tireFilterFreq = 680 + carFactor * 370;

    this.#lastTrafficEngineGain = this.#scheduleParam(
      this.#trafficEngineGain.gain,
      engineGain,
      this.#lastTrafficEngineGain,
      now,
      0.14,
    );
    this.#lastTrafficEngineFilterFreq = this.#scheduleParam(
      this.#trafficEngineFilter.frequency,
      engineFilterFreq,
      this.#lastTrafficEngineFilterFreq,
      now,
      0.14,
      0.1,
    );
    this.#lastTrafficOscAFreq = this.#scheduleParam(
      this.#trafficOscA.frequency,
      engineFreqA,
      this.#lastTrafficOscAFreq,
      now,
      0.14,
      0.1,
    );
    this.#lastTrafficOscBFreq = this.#scheduleParam(
      this.#trafficOscB.frequency,
      engineFreqB,
      this.#lastTrafficOscBFreq,
      now,
      0.14,
      0.1,
    );
    this.#lastTrafficTireGain = this.#scheduleParam(
      this.#trafficTireGain.gain,
      tireGain,
      this.#lastTrafficTireGain,
      now,
      0.14,
    );
    this.#lastTrafficTireFilterFreq = this.#scheduleParam(
      this.#trafficTireFilter.frequency,
      tireFilterFreq,
      this.#lastTrafficTireFilterFreq,
      now,
      0.14,
      0.1,
    );
  }

  updateOfficeMurmur(workingAgentsNearby: number, closestDistWorld: number): void {
    if (!this.#ctx || !this.#murmurGain || !this.#murmurFilter) return;
    const now = this.#ctx.currentTime;
    if (
      this.#muted ||
      document.hidden ||
      this.#ctx.state !== "running" ||
      workingAgentsNearby < 2 ||
      closestDistWorld >= 16
    ) {
      this.#lastMurmurGain = this.#scheduleParam(
        this.#murmurGain.gain,
        0,
        this.#lastMurmurGain,
        now,
        0.14,
      );
      this.#scheduleMurmurStop();
      return;
    }
    this.#ensureMurmurSource();
    const crowd = Math.min(1, (workingAgentsNearby - 1) / 5);
    const prox = Math.max(0, Math.min(1, 1 - closestDistWorld / 16));
    const targetGain = (0.004 + crowd * 0.012) * (0.35 + 0.65 * prox);
    const targetFreq = 260 + crowd * 220;
    this.#lastMurmurGain = this.#scheduleParam(
      this.#murmurGain.gain,
      targetGain,
      this.#lastMurmurGain,
      now,
      0.25,
    );
    this.#lastMurmurFreq = this.#scheduleParam(
      this.#murmurFilter.frequency,
      targetFreq,
      this.#lastMurmurFreq,
      now,
      0.25,
      0.1,
    );
  }

  dispose(): void {
    if (this.#visibilityHandler) {
      document.removeEventListener("visibilitychange", this.#visibilityHandler);
      this.#visibilityHandler = null;
    }
    if (this.#ctx && this.#stateChangeHandler && typeof this.#ctx.removeEventListener === "function") {
      this.#ctx.removeEventListener("statechange", this.#stateChangeHandler);
    }
    this.#stateChangeHandler = null;
    this.#masterFadedIn = false;
    if (this.#vinylMusicSource) {
      setPageValue(RECORD_KEY, {
        trackId: this.#vinylTrackId,
        startedAt: this.#recordStartedAt,
      } satisfies PlayingRecord);
    }
    this.#vinylPlaying = false;
    this.#vinylBarIndex = 0;
    this.#vinylNextBarTime = 0;
    this.#vinylLoopBuffer = null;
    this.#vinylLoopPromise = null;
    this.#rainIntensity = 0;
    this.#rainIndoorFactor = 0.65;
    this.#rainUsingSample = false;
    this.#thunderHasRolled = false;
    this.#lastThunderIndex = -1;
    this.#lastKeySampleIndex = -1;
    this.#lastKeyClickTime = -1;
    this.#lastMopStroke = -1;
    this.#keyClickBurstDensity = 0;
    this.#lastUserTypeTime = -1;
    this.#userTypeNoteIndex = 0;
    this.#samplesPreloadStarted = false;
    this.#sampleBuffers.clear();
    this.#records.clear();
    this.#pressing.clear();
    this.#fireplaceProximity = 0;
    this.#natureConfigured = false;
    this.#natureMode = "none";
    this.#cricketAlternator = false;
    this.#stopTrafficSourceImmediately();
    this.#stopMurmurSourceImmediately();
    this.#stopVinylSourceImmediately();
    this.#stopRainSourceImmediately();
    this.#stopFireplaceSourceImmediately();
    this.#stopParkSourceImmediately();
    this.#clearNatureChirpTimer();
    this.#lastTrafficEngineGain = 0;
    this.#lastTrafficEngineFilterFreq = 190;
    this.#lastTrafficOscAFreq = 56;
    this.#lastTrafficOscBFreq = 112;
    this.#lastTrafficTireGain = 0;
    this.#lastTrafficTireFilterFreq = 680;
    this.#lastMurmurGain = 0;
    this.#lastMurmurFreq = 340;
    this.#lastRainGain = 0;
    this.#lastRainWarmFreq = 280;
    this.#lastRainDrizzleFreq = 1150;
    this.#lastRainDrizzleLevel = 0.26;
    this.#lastRainSampleFreq = 2735;
    this.#lastFireplaceGain = 0;
    this.#lastFireplaceRumbleFreq = 150;
    this.#lastFireplaceFlameFreq = 340;
    this.#lastParkGain = 0;
    this.#lastParkFreq = 420;
    if (this.#ctx) {
      void this.#ctx.close();
      this.#ctx = null;
      this.#masterGain = null;
      this.#weatherBus = null;
      this.#musicBus = null;
      this.#sfxBus = null;
      this.#compressor = null;
      this.#reverbSend = null;
      this.#convolver = null;
      this.#reverbWetGain = null;
      this.#trafficEngineOscBGain = null;
      this.#trafficEngineFilter = null;
      this.#trafficEngineGain = null;
      this.#trafficTireFilter = null;
      this.#trafficTireGain = null;
      this.#murmurGain = null;
      this.#murmurFilter = null;
      this.#vinylGain = null;
      this.#vinylFilter = null;
      this.#vinylCrackleGain = null;
      this.#vinylMusicGain = null;
      this.#vinylSampleFilter = null;
      this.#rainGain = null;
      this.#rainWarmFilter = null;
      this.#rainWarmGain = null;
      this.#rainDrizzleFilter = null;
      this.#rainDrizzleGain = null;
      this.#rainSampleFilter = null;
      this.#fireplaceGain = null;
      this.#fireplaceRumbleFilter = null;
      this.#fireplaceRumbleGain = null;
      this.#fireplaceFlameFilter = null;
      this.#fireplaceFlameGain = null;
      this.#parkFilter = null;
      this.#parkGain = null;
      this.#noiseBuffer = null;
      this.#whiteNoiseBuffer = null;
      this.#rainNoiseBuffer = null;
    }
  }
}
