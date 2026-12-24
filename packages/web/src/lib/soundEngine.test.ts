import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ring } from "./audio/rings.ts";
import type { SynthOrder, SynthResult } from "./audio/synth.ts";
import { SOUNDS, SOUND_NAMES } from "./audio/sounds.ts";
import { TENSION_LAYER_NAMES } from "./audio/tension.ts";
import { OfficeSoundEngine, type Surroundings } from "./soundEngine.ts";
import * as things from "./things/thingSounds.ts";
import * as eggs from "./world/easterEggSounds.ts";
import * as town from "./world/townSounds.ts";

class FakeParam {
  static glides = 0;
  value = 0;
  setValueAtTime(value: number): void {
    if (!Number.isFinite(value)) throw new TypeError("A parameter needs a finite value");
    this.value = value;
  }
  linearRampToValueAtTime(value: number): void {
    this.setValueAtTime(value);
  }
  exponentialRampToValueAtTime(value: number): void {
    if (value === 0) throw new RangeError("An exponential ramp cannot reach zero");
    this.setValueAtTime(value);
  }
  setTargetAtTime(value: number): void {
    FakeParam.glides += 1;
    this.value = value;
  }
  cancelScheduledValues(): void {}
}

class FakeNode {
  readonly gain = new FakeParam();
  readonly frequency = new FakeParam();
  readonly pan = new FakeParam();
  readonly Q = new FakeParam();
  readonly playbackRate = new FakeParam();
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
  buffer: FakeBuffer | null = null;
  loop = false;
  isStopped = false;
  offset = 0;
  onended: (() => void) | null = null;
  target: FakeNode | null = null;
  connect(node: FakeNode): FakeNode {
    this.target ??= node;
    return node;
  }
  disconnect(): void {}
  startedAt = 0;
  start(when = 0, offset = 0): void {
    this.startedAt = when;
    this.offset = offset;
  }
  stop(): void {
    this.isStopped = true;
  }
}

class FakeBuffer {
  readonly duration: number;
  data = new Float32Array();
  readonly sampleRate: number;
  constructor({ length, sampleRate }: AudioBufferOptions) {
    this.sampleRate = sampleRate;
    this.duration = length / sampleRate;
  }
  copyToChannel(data: Float32Array<ArrayBuffer>): void {
    this.data = data;
  }
  getChannelData(): Float32Array {
    return this.data;
  }
}

class FakeAudioContext {
  static latest: FakeAudioContext;
  state = "suspended";
  currentTime = 0;
  readonly sampleRate = 48000;
  readonly destination = new FakeNode();
  readonly sources: FakeNode[] = [];
  nodeCount = 0;
  constructor() {
    FakeAudioContext.latest = this;
  }
  createNode = (): FakeNode => {
    this.nodeCount += 1;
    return new FakeNode();
  };
  createGain = this.createNode;
  createBiquadFilter = this.createNode;
  createStereoPanner = this.createNode;
  createDynamicsCompressor = this.createNode;
  createConvolver = this.createNode;
  createOscillator(): FakeNode {
    return this.createBufferSource();
  }
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): FakeBuffer {
    return new FakeBuffer({ numberOfChannels, length, sampleRate });
  }
  createBufferSource(): FakeNode {
    const source = this.createNode();
    this.sources.push(source);
    return source;
  }
  async resume(): Promise<void> {
    this.state = "running";
  }
  async suspend(): Promise<void> {
    this.state = "suspended";
  }
  async close(): Promise<void> {
    this.state = "closed";
  }
  levelOf(source: FakeNode): number {
    return source.target!.target!.gain.value;
  }
  get playing(): FakeNode[] {
    return this.sources.filter((source) => !source.isStopped);
  }
}

const QUIET_DAY: Surroundings = { isSheltered: false, hush: 0, rain: 0, day: 1, car: null, fire: null, workstation: null };
const HALL_ONLY = {
  width: 1000,
  height: 300,
  hallwayRect: { x: 0, y: 0, w: 1000, h: 300 },
  rooms: [],
  zones: [],
  newRoomDoor: { rect: { x: 900, y: 0, w: 100, h: 100 } },
} as unknown as Parameters<OfficeSoundEngine["setLayout"]>[0];

const FAR_ROOM = {
  rect: { x: 0, y: -900, w: 100, h: 100 },
  doorRect: { x: 40, y: -800, w: 20, h: 0 },
} as unknown as Parameters<OfficeSoundEngine["setLayout"]>[0]["rooms"][number];

function start({ isUnlocked = true } = {}) {
  const orders: SynthOrder[] = [];
  let deliver: (result: SynthResult) => void = () => undefined;
  const dispose = vi.fn();
  const engine = new OfficeSoundEngine((onResult) => {
    deliver = onResult;
    return { order: (order) => orders.push(order), dispose };
  });
  engine.setLayout(HALL_ONLY);
  engine.listenFrom({ x: 5, z: 5, yaw: 0 });
  const deliverSounds = () => {
    deliver({ kind: "echo", channels: [new Float32Array(100), new Float32Array(100)] });
    for (const name of SOUND_NAMES) {
      deliver({ kind: "sound", name, takes: Array.from({ length: SOUNDS[name].variants }, () => new Float32Array(3200)) });
    }
  };
  if (isUnlocked) {
    engine.unlock();
    deliverSounds();
  }
  return { engine, orders, dispose, deliverSounds, deliver: (result: SynthResult) => deliver(result), ctx: () => FakeAudioContext.latest };
}

let isHidden = false;
let visibilityListener: () => void = () => undefined;

beforeEach(() => {
  isHidden = false;
  const saved = new Map<string, string>();
  vi.stubGlobal("window", { AudioContext: FakeAudioContext });
  vi.stubGlobal("AudioBuffer", FakeBuffer);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
  vi.stubGlobal("document", {
    get hidden() {
      return isHidden;
    },
    addEventListener: (_type: string, listener: () => void) => {
      visibilityListener = listener;
    },
    removeEventListener: () => {
      visibilityListener = () => undefined;
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("OfficeSoundEngine", () => {
  it("touches no audio before the first gesture and stays quiet until the sounds are synthesized", () => {
    const { engine, orders, deliverSounds, ctx } = start({ isUnlocked: false });
    engine.cue("key");
    expect(orders).toEqual([]);
    engine.unlock();
    engine.cue("key");
    expect(orders).toEqual([{ kind: "sounds" }]);
    expect(ctx().sources).toHaveLength(0);
    deliverSounds();
    engine.cue("key");
    expect(ctx().sources).toHaveLength(1);
  });

  it("builds nothing for sounds that are out of earshot", () => {
    const { engine, ctx } = start();
    const before = ctx().nodeCount;
    engine.cue("key", { at: { x: 5 + SOUNDS.key.reach + 1, z: 5 } });
    expect(ctx().nodeCount).toBe(before);
  });

  it("reuses its voices instead of building a chain for every click", () => {
    const { engine, ctx } = start();
    engine.cue("key");
    ctx().sources[0]!.onended!();
    const before = ctx().nodeCount;
    for (let i = 0; i < 200; i += 1) {
      ctx().currentTime += 0.2;
      engine.cue("key");
      ctx().sources.at(-1)!.onended!();
    }
    expect(ctx().nodeCount - before).toBe(200);
  });

  it("gives a crowded moment to the loudest sounds", () => {
    const { engine, ctx } = start();
    for (let i = 0; i < 60; i += 1) engine.cue("chess", { at: { x: 9, z: 5 } });
    const crowded = ctx().sources.length;
    expect(crowded).toBeLessThanOrEqual(24);
    engine.cue("slotJackpot");
    expect(ctx().sources).toHaveLength(crowded + 1);
    expect(ctx().playing).toHaveLength(crowded);
  });

  it("keeps a crowd as loud as one person and drops the steps nobody could tell apart", () => {
    const measureCrowd = (walkers: readonly number[]) => {
      const { engine, ctx } = start();
      const levels: number[] = [];
      for (let step = 0; step < 100; step += 1) {
        ctx().currentTime += 0.2;
        for (const distance of walkers) {
          const before = ctx().sources.length;
          engine.playStep({ x: 5 + distance, z: 5 }, "stone");
          if (ctx().sources.length > before) levels.push(ctx().levelOf(ctx().sources.at(-1)!));
          ctx().sources.at(-1)!.onended!();
        }
      }
      return { count: levels.length, power: levels.reduce((sum, level) => sum + level ** 2, 0) };
    };
    const alone = measureCrowd([0]);
    const crowd = measureCrowd([0, 0, 0, 0, 0, 0]);
    const withDistant = measureCrowd([0, 8, 8, 8]);
    expect(alone.count).toBe(100);
    expect(crowd.power).toBeLessThan(alone.power * 3);
    expect(withDistant.count).toBeLessThan(110);
    expect(measureCrowd([8]).count).toBe(100);
  });

  it("never plays the same take twice in a row", () => {
    const { engine, ctx } = start();
    for (let i = 0; i < 100; i += 1) {
      ctx().currentTime += 0.2;
      engine.cue("key");
      ctx().sources.at(-1)!.onended!();
    }
    const takes = ctx().sources.map((source) => source.buffer);
    expect(takes.some((take, index) => index > 0 && take === takes[index - 1])).toBe(false);
    expect(new Set(takes).size).toBe(SOUNDS.key.variants);
  });

  it("keeps a dragged mop from stuttering", () => {
    const { engine, ctx } = start();
    engine.cue("mop");
    ctx().currentTime = 0.06;
    engine.cue("mop");
    expect(ctx().sources).toHaveLength(1);
    ctx().currentTime = 0.4;
    engine.cue("mop");
    expect(ctx().sources).toHaveLength(2);
  });

  it("plays music in tune and lets ordinary sounds vary", () => {
    const { engine, ctx } = start();
    engine.cue("hit", { semitones: 12 });
    expect(ctx().sources[0]!.playbackRate.value).toBe(2);
    for (let i = 0; i < 5; i += 1) engine.cue("chess");
    expect(new Set(ctx().sources.slice(1).map((source) => source.playbackRate.value)).size).toBe(5);
  });

  it("sleeps while muted or hidden and does not pile up sounds for later", () => {
    const { engine, ctx } = start();
    engine.setMuted(true);
    expect(ctx().state).toBe("suspended");
    engine.cue("key");
    engine.setMuted(false);
    expect(ctx().state).toBe("running");
    isHidden = true;
    visibilityListener();
    engine.cue("key");
    expect(ctx().state).toBe("suspended");
    isHidden = false;
    visibilityListener();
    expect(ctx().state).toBe("running");
    expect(ctx().sources).toHaveLength(0);
  });

  it("orders each ambience once, starts it when it arrives and stops it when it is over", () => {
    const { engine, orders, deliver, ctx } = start();
    const byTheFire = { ...QUIET_DAY, rain: 0.2, day: 0.3, fire: { x: 6, z: 5 } };
    engine.updateSurroundings(byTheFire);
    engine.updateSurroundings(byTheFire);
    expect(orders.filter((order) => order.kind === "ambience" && order.name === "hearth")).toHaveLength(1);
    deliver({ kind: "ambience", name: "hearth", channels: [new Float32Array(3200)] });
    engine.updateSurroundings(byTheFire);
    engine.updateSurroundings(byTheFire);
    const loops = ctx().sources.filter((source) => source.loop);
    expect(loops).toHaveLength(1);
    engine.updateSurroundings({ ...byTheFire, fire: null });
    expect(loops[0]!.isStopped).toBe(true);
  });

  it("follows the listener past a crackling fire and costs nothing while they stand still", () => {
    const { engine, deliver } = start();
    const byTheFire = { ...QUIET_DAY, rain: 0.7, fire: { x: 6, z: 5 } };
    engine.updateSurroundings(byTheFire);
    deliver({ kind: "ambience", name: "hearth", channels: [new Float32Array(3200)] });
    engine.updateSurroundings(byTheFire);
    const settled = FakeParam.glides;
    engine.updateSurroundings(byTheFire);
    expect(FakeParam.glides).toBe(settled);
    engine.listenFrom({ x: 9, z: 5, yaw: 0 });
    engine.updateSurroundings(byTheFire);
    expect(FakeParam.glides).toBeGreaterThan(settled);
  });

  it("plays the record chosen last, even if an earlier one arrives after it", () => {
    const { engine, orders, deliver, ctx } = start();
    const at = { x: 5, z: 5 };
    const record = (length: number) => [new Float32Array(length), new Float32Array(length)];
    engine.setJukebox({ track: "funk_jam", at });
    engine.setJukebox({ track: "bossa_cafe", at });
    expect(orders.slice(1)).toEqual([
      { kind: "track", name: "funk_jam", layer: "record" },
      { kind: "track", name: "bossa_cafe", layer: "record" },
    ]);
    deliver({ kind: "track", name: "bossa_cafe", layer: "record", channels: record(6400) });
    deliver({ kind: "track", name: "funk_jam", layer: "record", channels: record(3200) });
    const loops = ctx().playing.filter((source) => source.loop);
    expect(loops).toHaveLength(1);
    expect(loops[0]!.buffer!.data).toHaveLength(6400);
    engine.setJukebox(null);
    expect(ctx().playing).toHaveLength(0);
  });

  it("hardens the record as rooms open and lets go when they close, without lifting the needle", () => {
    const { engine, orders, deliver, ctx } = start();
    const layersOf = () => orders.flatMap((order) => (order.kind === "track" ? [order.layer] : []));
    const openRooms = (count: number) => {
      engine.setLayout({ ...HALL_ONLY, rooms: Array.from({ length: count }, () => FAR_ROOM) });
      engine.updateSurroundings(QUIET_DAY);
    };
    engine.setJukebox({ track: "jazz_blues", at: { x: 5, z: 5 } });
    openRooms(4);
    deliver({ kind: "track", name: "jazz_blues", layer: "record", channels: [new Float32Array(64000), new Float32Array(64000)] });
    expect(layersOf()).toEqual(["record"]);
    openRooms(30);
    openRooms(30);
    expect(layersOf()).toEqual(["record", ...TENSION_LAYER_NAMES]);
    ctx().currentTime = 7.3;
    for (const layer of TENSION_LAYER_NAMES) {
      deliver({ kind: "track", name: "jazz_blues", layer, channels: [new Float32Array(16000)] });
    }
    const [record, ...layers] = ctx().playing.filter((source) => source.loop);
    expect(layers).toHaveLength(TENSION_LAYER_NAMES.length);
    for (const layer of layers) {
      expect((record!.offset + layer.startedAt - record!.startedAt - layer.offset) % 0.5).toBeCloseTo(0, 6);
    }
    openRooms(2);
    expect(ctx().playing.filter((source) => source.loop)).toEqual([record]);
  });

  it("starts a record that was already spinning before the first gesture", () => {
    const { engine, orders } = start({ isUnlocked: false });
    engine.setJukebox({ track: "jazz_blues", at: { x: 5, z: 5 } });
    engine.unlock();
    expect(orders).toEqual([{ kind: "sounds" }, { kind: "track", name: "jazz_blues", layer: "record" }]);
  });

  it("keeps everybody at the same place of the record", () => {
    vi.useFakeTimers({ now: 1_000_000_500 });
    const { engine, deliver, ctx } = start();
    engine.setJukebox({ track: "lofi_chill", at: { x: 5, z: 5 } });
    deliver({ kind: "track", name: "lofi_chill", layer: "record", channels: [new Float32Array(32000 * 40), new Float32Array(32000 * 40)] });
    const [record] = ctx().sources;
    expect(record!.offset - record!.startedAt).toBeCloseTo(0.5, 5);
    vi.useRealTimers();
  });

  it("has the sounds and the record on their way before the first click", () => {
    const { engine, orders, ctx } = start({ isUnlocked: false });
    engine.warmUp();
    engine.setJukebox({ track: "jazz_blues", at: { x: 5, z: 5 } });
    const early = [{ kind: "sounds" }, { kind: "track", name: "jazz_blues", layer: "record" }];
    expect(orders).toEqual(early);
    engine.unlock();
    expect(orders).toEqual(early);
    expect(ctx().sources).toHaveLength(0);
  });

  it("synthesizes nothing while muted and catches up when the sound comes back", () => {
    const { engine, orders } = start({ isUnlocked: false });
    engine.setMuted(true);
    engine.unlock();
    engine.updateSurroundings({ ...QUIET_DAY, rain: 0.7 });
    expect(orders).toEqual([]);
    engine.setMuted(false);
    expect(orders).toEqual([{ kind: "sounds" }]);
  });

  it("changes the rain in the open for the rain on the roof at the door", () => {
    const { engine, deliver, ctx } = start();
    const rainy = { ...QUIET_DAY, rain: 0.7 };
    const listenAt = (x: number, isSheltered: boolean) => {
      engine.listenFrom({ x, z: 5, yaw: 0 });
      engine.updateSurroundings({ ...rainy, isSheltered });
      return ctx().playing.filter((source) => source.loop).map((source) => source.buffer!.data.length);
    };
    listenAt(5, false);
    listenAt(90, false);
    deliver({ kind: "ambience", name: "rain", channels: [new Float32Array(100)] });
    deliver({ kind: "ambience", name: "rainInside", channels: [new Float32Array(200)] });
    expect(listenAt(90, false)).toEqual([100]);
    expect(listenAt(5, false)).toEqual([200]);
    expect(listenAt(90, false)).toEqual([100]);
    expect(listenAt(90, true)).toEqual([200]);
  });

  it("plays every live sound with sane values and only while it can be heard", () => {
    const rings = [things, town, eggs].flatMap((sounds) => Object.values(sounds)).filter((sound) => typeof sound === "function" && sound.length === 2) as Ring[];
    const { engine, ctx } = start();
    for (const ring of [...rings, things.touch("glass"), things.catchIn(3), things.DRINKS.soda, things.DRINKS.coffee]) {
      const before = ctx().sources.length;
      engine.at({ x: 6, z: 5 }).play(ring);
      expect(ctx().sources.length).toBeGreaterThan(before);
    }
    const before = ctx().nodeCount;
    engine.at({ x: 60, z: 5 }).play(things.POP);
    engine.setMuted(true);
    engine.play(things.POP);
    expect(ctx().nodeCount).toBe(before);
  });

  it("muffles whatever still rings when the listener walks out, and clears it up when they come back", () => {
    const { engine, ctx } = start();
    const hearAt = (x: number) => {
      engine.listenFrom({ x, z: 5, yaw: 0 });
      engine.updateSurroundings(QUIET_DAY);
      return { cutoff: source.target!.frequency.value, gain: ctx().levelOf(source) };
    };
    const source = new FakeNode();
    const channel = engine.open({ at: { x: 38, z: 5 }, reach: 60 })!;
    source.connect(channel.input as unknown as FakeNode);
    const inside = hearAt(38);
    const outside = hearAt(42);
    expect(outside.gain).toBeLessThan(inside.gain / 2);
    expect(outside.cutoff).toBeLessThan(inside.cutoff / 5);
    expect(hearAt(38)).toEqual(inside);
    channel.close();
    hearAt(42);
    expect(ctx().levelOf(source)).toBe(inside.gain);
  });

  it("lets the town fall silent under a full hush", () => {
    const listenThrough = (hush: number) => {
      const { engine, deliver, ctx } = start();
      const outside = { ...QUIET_DAY, hush, car: { x: 95, z: 5 } };
      engine.listenFrom({ x: 90, z: 5, yaw: 0 });
      engine.updateSurroundings(outside);
      for (const name of ["breeze", "car"] as const) deliver({ kind: "ambience", name, channels: [new Float32Array(100)] });
      for (let i = 0; i < 100; i += 1) {
        ctx().currentTime += 1;
        engine.updateSurroundings(outside);
      }
      return ctx().sources.length;
    };
    expect(listenThrough(0)).toBeGreaterThan(5);
    expect(listenThrough(1)).toBe(0);
  });

  it("rolls thunder only in a real storm", () => {
    const { engine, ctx } = start();
    const listenFor = (rain: number) => {
      const before = ctx().sources.length;
      for (let second = 0; second < 60; second += 1) {
        ctx().currentTime += 1;
        engine.updateSurroundings({ ...QUIET_DAY, rain });
        for (const source of ctx().sources) source.onended?.();
      }
      return ctx().sources.length - before;
    };
    expect(listenFor(0.32)).toBe(0);
    expect(listenFor(0.9)).toBeGreaterThan(0);
  });

  it("remembers the mixer, tells its followers and releases everything on dispose", () => {
    const { engine, dispose, ctx } = start();
    const heard: number[] = [];
    engine.followMasterVolume((volume) => heard.push(volume));
    engine.setMixerVolumes({ master: 0.4, sfx: 7 });
    engine.setMuted(true);
    expect(heard).toEqual([1, 0.4, 0]);
    expect(engine.getMixerVolumes()).toEqual({ master: 0.4, weather: 0.37, music: 0.85, sfx: 1 });
    expect(new OfficeSoundEngine().getMixerVolumes().master).toBe(0.4);
    engine.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(ctx().state).toBe("closed");
  });
});
