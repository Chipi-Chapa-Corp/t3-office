import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OfficeSoundEngine } from "./soundEngine.ts";
import { type DeliverNoise, makeNoise } from "./soundNoise.ts";

type AudioParamEvent =
  | { kind: "setValueAtTime"; value: number; time: number }
  | { kind: "linearRampToValueAtTime"; value: number; time: number }
  | { kind: "exponentialRampToValueAtTime"; value: number; time: number }
  | { kind: "setTargetAtTime"; target: number; startTime: number; timeConstant: number }
  | { kind: "cancelScheduledValues"; startTime: number };

class FakeAudioParam {
  value: number;
  readonly events: AudioParamEvent[] = [];

  constructor(initialValue: number) {
    this.value = initialValue;
  }

  setValueAtTime(value: number, time: number): this {
    this.events.push({ kind: "setValueAtTime", value, time });
    this.value = value;
    return this;
  }

  linearRampToValueAtTime(value: number, time: number): this {
    this.events.push({ kind: "linearRampToValueAtTime", value, time });
    this.value = value;
    return this;
  }

  exponentialRampToValueAtTime(value: number, time: number): this {
    this.events.push({ kind: "exponentialRampToValueAtTime", value, time });
    this.value = value;
    return this;
  }

  setTargetAtTime(target: number, startTime: number, timeConstant: number): this {
    this.events.push({ kind: "setTargetAtTime", target, startTime, timeConstant });
    this.value = target;
    return this;
  }

  cancelScheduledValues(startTime: number): this {
    this.events.push({ kind: "cancelScheduledValues", startTime });
    return this;
  }
}

class FakeAudioNode {
  readonly connections: FakeAudioNode[] = [];
  disconnectCount = 0;

  connect<T extends FakeAudioNode>(destination: T): T {
    this.connections.push(destination);
    return destination;
  }

  disconnect(): void {
    this.disconnectCount += 1;
    this.connections.length = 0;
  }
}

class FakeAudioBuffer {
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  readonly duration: number;
  readonly #channels: Float32Array[];

  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.duration = length / sampleRate;
    this.#channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }

  getChannelData(channel: number): Float32Array {
    const data = this.#channels[channel];
    if (!data) {
      throw new RangeError(`Invalid channel index: ${String(channel)}`);
    }
    return data;
  }
}

interface BufferStartCall {
  when: number;
  offset: number;
  duration: number | undefined;
}

class FakeBufferSourceNode extends FakeAudioNode {
  buffer: FakeAudioBuffer | null = null;
  loop = false;
  onended: (() => void) | null = null;
  readonly playbackRate = new FakeAudioParam(1);
  readonly detune = new FakeAudioParam(0);
  readonly startCalls: BufferStartCall[] = [];
  readonly stopCalls: Array<number | undefined> = [];

  start(when = 0, offset = 0, duration?: number): void {
    this.startCalls.push({ when, offset, duration });
  }

  stop(when?: number): void {
    this.stopCalls.push(when);
  }
}

class FakeStereoPannerNode extends FakeAudioNode {
  readonly pan = new FakeAudioParam(0);
}

class FakeGainNode extends FakeAudioNode {
  readonly gain = new FakeAudioParam(1);
}

class FakeBiquadFilterNode extends FakeAudioNode {
  type: BiquadFilterType = "lowpass";
  readonly frequency = new FakeAudioParam(350);
  readonly Q = new FakeAudioParam(1);
  readonly gain = new FakeAudioParam(0);
  readonly detune = new FakeAudioParam(0);
}

class FakeOscillatorNode extends FakeAudioNode {
  type: OscillatorType = "sine";
  readonly frequency = new FakeAudioParam(440);
  readonly detune = new FakeAudioParam(0);
  readonly startCalls: number[] = [];
  readonly stopCalls: number[] = [];

  start(when = 0): void {
    this.startCalls.push(when);
  }

  stop(when = 0): void {
    this.stopCalls.push(when);
  }
}

class FakeDynamicsCompressorNode extends FakeAudioNode {
  readonly threshold = new FakeAudioParam(-24);
  readonly knee = new FakeAudioParam(30);
  readonly ratio = new FakeAudioParam(12);
  readonly attack = new FakeAudioParam(0.003);
  readonly release = new FakeAudioParam(0.25);
  readonly reduction = 0;
}

class FakeConvolverNode extends FakeAudioNode {
  buffer: FakeAudioBuffer | null = null;
  normalize = true;
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];

  readonly sampleRate = 2000;
  readonly options: AudioContextOptions | undefined;
  currentTime = 0;
  state: AudioContextState = "running";
  readonly destination = new FakeAudioNode();

  readonly buffers: FakeAudioBuffer[] = [];
  readonly bufferSources: FakeBufferSourceNode[] = [];
  readonly gains: FakeGainNode[] = [];
  readonly biquadFilters: FakeBiquadFilterNode[] = [];
  readonly oscillators: FakeOscillatorNode[] = [];
  readonly compressors: FakeDynamicsCompressorNode[] = [];
  readonly convolvers: FakeConvolverNode[] = [];
  readonly panners: FakeStereoPannerNode[] = [];

  suspendCalls = 0;
  resumeCalls = 0;
  closeCalls = 0;
  decodeCalls = 0;
  decodeHandler: ((data: ArrayBuffer) => Promise<FakeAudioBuffer>) | null = null;

  constructor(options?: AudioContextOptions) {
    this.options = options;
    FakeAudioContext.instances.push(this);
  }

  createBuffer(numberOfChannels: number, length: number, sampleRate: number): FakeAudioBuffer {
    const buffer = new FakeAudioBuffer(numberOfChannels, length, sampleRate);
    this.buffers.push(buffer);
    return buffer;
  }

  createBufferSource(): FakeBufferSourceNode {
    const node = new FakeBufferSourceNode();
    this.bufferSources.push(node);
    return node;
  }

  createGain(): FakeGainNode {
    const node = new FakeGainNode();
    this.gains.push(node);
    return node;
  }

  createBiquadFilter(): FakeBiquadFilterNode {
    const node = new FakeBiquadFilterNode();
    this.biquadFilters.push(node);
    return node;
  }

  createOscillator(): FakeOscillatorNode {
    const node = new FakeOscillatorNode();
    this.oscillators.push(node);
    return node;
  }

  createDynamicsCompressor(): FakeDynamicsCompressorNode {
    const node = new FakeDynamicsCompressorNode();
    this.compressors.push(node);
    return node;
  }

  createConvolver(): FakeConvolverNode {
    const node = new FakeConvolverNode();
    this.convolvers.push(node);
    return node;
  }

  createStereoPanner(): FakeStereoPannerNode {
    const node = new FakeStereoPannerNode();
    this.panners.push(node);
    return node;
  }

  decodeAudioData(data: ArrayBuffer): Promise<FakeAudioBuffer> {
    this.decodeCalls += 1;
    if (this.decodeHandler) {
      return this.decodeHandler(data);
    }
    return Promise.reject(new Error("decodeAudioData disabled in default test stub"));
  }

  suspend(): Promise<void> {
    this.suspendCalls += 1;
    if (this.state !== "closed") {
      this.state = "suspended";
    }
    return Promise.resolve();
  }

  resume(): Promise<void> {
    this.resumeCalls += 1;
    if (this.state !== "closed") {
      this.state = "running";
    }
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.closeCalls += 1;
    this.state = "closed";
    return Promise.resolve();
  }

  totalCreatedNodes(): number {
    return (
      this.bufferSources.length +
      this.gains.length +
      this.biquadFilters.length +
      this.oscillators.length +
      this.compressors.length +
      this.convolvers.length +
      this.panners.length
    );
  }
}

type VisibilityListener = () => void;

class FakeDocument {
  hidden = false;
  readonly #listeners = new Map<string, Set<VisibilityListener>>();

  addEventListener(type: string, listener: VisibilityListener): void {
    let group = this.#listeners.get(type);
    if (!group) {
      group = new Set();
      this.#listeners.set(type, group);
    }
    group.add(listener);
  }

  removeEventListener(type: string, listener: VisibilityListener): void {
    const group = this.#listeners.get(type);
    if (group) {
      group.delete(listener);
    }
  }

  listenerCount(type: string): number {
    const group = this.#listeners.get(type);
    if (!group) {
      return 0;
    }
    return group.size;
  }

  setVisibility(hidden: boolean): void {
    this.hidden = hidden;
    const group = this.#listeners.get("visibilitychange");
    if (!group) {
      return;
    }
    for (const listener of [...group]) {
      listener();
    }
  }
}

class FakeWindow {
  AudioContext: typeof FakeAudioContext = FakeAudioContext;
  location = {
    hostname: "localhost",
    protocol: "http:",
    host: "localhost:5173",
    search: "",
  };

  setTimeout(handler: () => void, timeout?: number): ReturnType<typeof globalThis.setTimeout> {
    return globalThis.setTimeout(handler, timeout);
  }

  clearTimeout(id: ReturnType<typeof globalThis.setTimeout>): void {
    globalThis.clearTimeout(id);
  }
}

function assertAllParamsValid(param: FakeAudioParam): void {
  expect(Number.isFinite(param.value)).toBe(true);
  let lastTime = -Infinity;
  let lastPositiveReady = param.value > 0;
  for (const event of param.events) {
    if (event.kind === "setTargetAtTime") {
      expect(Number.isFinite(event.target)).toBe(true);
      expect(Number.isFinite(event.startTime)).toBe(true);
      expect(Number.isFinite(event.timeConstant)).toBe(true);
      expect(event.startTime).toBeGreaterThanOrEqual(0);
      expect(event.timeConstant).toBeGreaterThan(0);
      expect(event.startTime).toBeGreaterThanOrEqual(lastTime);
      lastTime = event.startTime;
      lastPositiveReady = event.target > 0;
    } else if (event.kind === "cancelScheduledValues") {
      expect(Number.isFinite(event.startTime)).toBe(true);
      expect(event.startTime).toBeGreaterThanOrEqual(0);
      lastTime = event.startTime;
    } else {
      expect(Number.isFinite(event.value)).toBe(true);
      expect(Number.isFinite(event.time)).toBe(true);
      expect(event.time).toBeGreaterThanOrEqual(0);
      expect(event.time).toBeGreaterThanOrEqual(lastTime);
      if (event.kind === "exponentialRampToValueAtTime") {
        expect(event.value).toBeGreaterThan(0);
        expect(lastPositiveReady).toBe(true);
      }
      lastTime = event.time;
      lastPositiveReady = event.value > 0;
    }
  }
}

function settledValue(param: FakeAudioParam): number {
  let timeline: Array<{ time: number; value: number }> = [];
  for (const event of param.events) {
    if (event.kind === "cancelScheduledValues") {
      timeline = timeline.filter((scheduled) => scheduled.time < event.startTime);
    } else if (event.kind === "setTargetAtTime") {
      timeline.push({ time: event.startTime, value: event.target });
    } else {
      timeline.push({ time: event.time, value: event.value });
    }
  }
  return timeline.reduce((last, next) => (next.time >= last.time ? next : last)).value;
}

function reachesTarget(
  start: FakeAudioNode,
  target: FakeAudioNode,
  visited = new Set<FakeAudioNode>(),
): boolean {
  if (start === target) return true;
  if (visited.has(start)) return false;
  visited.add(start);
  for (const next of start.connections) {
    if (reachesTarget(next, target, visited)) {
      return true;
    }
  }
  return false;
}

function getUnlockedContext(): FakeAudioContext {
  const ctx = FakeAudioContext.instances[0];
  if (!ctx) {
    throw new Error("Expected FakeAudioContext instance to be created");
  }
  return ctx;
}

function getMasterGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[0];
  if (!gain) {
    throw new Error("Expected master GainNode");
  }
  return gain;
}

function getVinylGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[6];
  if (!gain) {
    throw new Error("Expected vinyl GainNode");
  }
  return gain;
}

function getRainGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[9];
  if (!gain) {
    throw new Error("Expected rain GainNode");
  }
  return gain;
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

class FakePressedRecord extends FakeAudioBuffer {
  constructor({ length, numberOfChannels, sampleRate }: Required<AudioBufferOptions>) {
    super(numberOfChannels, length, sampleRate);
  }

  copyToChannel(samples: Float32Array, channel: number): void {
    this.getChannelData(channel).set(samples);
  }
}

class FakeRecordWorker {
  static instances: FakeRecordWorker[] = [];

  trackId = "";
  isTerminated = false;
  onmessage: ((event: { readonly data: readonly Float32Array[] }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    FakeRecordWorker.instances.push(this);
  }

  postMessage(trackId: string): void {
    this.trackId = trackId;
  }

  terminate(): void {
    this.isTerminated = true;
  }

  async deliver(): Promise<void> {
    this.onmessage!({ data: [new Float32Array(3200), new Float32Array(3200)] });
    await flushMicrotasks();
  }

  async fail(): Promise<void> {
    this.onerror!();
    await flushMicrotasks();
  }
}

function getSpinningRecords(ctx: FakeAudioContext): FakeBufferSourceNode[] {
  return ctx.bufferSources.filter(({ buffer, stopCalls }) => buffer?.sampleRate === 32000 && stopCalls.length === 0);
}

function installSampleLoaderMock(): {
  readonly requestedUrls: string[];
  readonly decodedBuffers: Map<string, FakeAudioBuffer>;
} {
  const requestedUrls: string[] = [];
  const decodedBuffers = new Map<string, FakeAudioBuffer>();
  const urlByBuffer = new Map<ArrayBuffer, string>();

  const mockFetch = vi.fn((input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requestedUrls.push(url);
    const raw = new ArrayBuffer(16);
    urlByBuffer.set(raw, url);
    return Promise.resolve({
      ok: true,
      status: 200,
      arrayBuffer: () => Promise.resolve(raw),
    } as Response);
  });

  vi.stubGlobal("fetch", mockFetch);

  const attachDecode = (ctx: FakeAudioContext): void => {
    ctx.decodeHandler = (data: ArrayBuffer) => {
      const url = urlByBuffer.get(data) ?? "unknown";
      const durationSec = url.includes("rain_asmr")
        ? 10
        : url.includes("thunder_")
          ? 6
          : 0.095;
      const buf = new FakeAudioBuffer(2, Math.max(1, Math.round(ctx.sampleRate * durationSec)), ctx.sampleRate);
      decodedBuffers.set(url, buf);
      return Promise.resolve(buf);
    };
  };

  const origCreate = FakeAudioContext.prototype.decodeAudioData;
  vi.spyOn(FakeAudioContext.prototype, "decodeAudioData").mockImplementation(function (
    this: FakeAudioContext,
    data: ArrayBuffer,
  ) {
    if (!this.decodeHandler) {
      attachDecode(this);
    }
    return origCreate.call(this, data);
  });

  return { requestedUrls, decodedBuffers };
}

describe("OfficeSoundEngine", () => {
  let fakeDocument: FakeDocument;
  let fakeWindow: FakeWindow;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.instances = [];
    FakeRecordWorker.instances = [];
    vi.stubGlobal("Worker", FakeRecordWorker);
    vi.stubGlobal("AudioBuffer", FakePressedRecord);
    fakeDocument = new FakeDocument();
    fakeWindow = new FakeWindow();
    vi.stubGlobal("document", fakeDocument);
    vi.stubGlobal("window", fakeWindow);

    let seed = 0x12345678;
    vi.spyOn(Math, "random").mockImplementation(() => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("does no sound synthesis of its own at the first key press, and starts each sound once its noise arrives", () => {
    const orders: DeliverNoise[] = [];
    const engine = new OfficeSoundEngine((_sampleRate, deliver) => orders.push(deliver));
    engine.syncVinylState(true);
    engine.unlock();
    const ctx = getUnlockedContext();
    expect(ctx.buffers).toHaveLength(0);
    engine.playFootstep("stone");
    expect(ctx.bufferSources).toHaveLength(0);

    const [deliver] = orders as [DeliverNoise];
    const delivered: (() => void)[] = [];
    makeNoise(ctx.sampleRate, (name, channels) => delivered.push(() => deliver(name, channels)));
    delivered.shift()!();
    engine.playFootstep("stone");
    expect(ctx.bufferSources.length).toBeGreaterThan(0);
    expect(ctx.bufferSources.some(({ loop }) => loop)).toBe(false);
    for (const arrive of delivered) arrive();
    expect(ctx.bufferSources.some(({ loop }) => loop)).toBe(true);

    engine.dispose();
    const made = ctx.buffers.length;
    delivered.at(-1)!();
    expect(ctx.buffers).toHaveLength(made);
  });

  describe("saved master volume", () => {
    beforeEach(() => {
      const saved = new Map<string, string>();
      vi.stubGlobal("localStorage", {
        getItem: (key: string) => saved.get(key) ?? null,
        setItem: (key: string, value: string) => saved.set(key, value),
      });
    });

    const reopenOfficeWithMaster = (master: number): OfficeSoundEngine => {
      new OfficeSoundEngine().setMixerVolumes({ master });
      return new OfficeSoundEngine();
    };

    it("stays muted after reopening the office until unmuted, then plays at the saved volume", () => {
      reopenOfficeWithMaster(0.08).setMuted(true);
      const engine = new OfficeSoundEngine();
      expect(engine.isMuted()).toBe(true);
      engine.unlock();
      const ctx = getUnlockedContext();
      expect(ctx.state).toBe("suspended");
      expect(settledValue(getMasterGain(ctx).gain)).toBeCloseTo(0.0001, 6);

      engine.setMuted(false);
      expect(ctx.state).toBe("running");
      expect(settledValue(getMasterGain(ctx).gain)).toBeCloseTo(0.068, 6);
      expect(new OfficeSoundEngine().isMuted()).toBe(false);
    });

    it("keeps speech played outside the mixer at the master volume and silent while muted", () => {
      const engine = reopenOfficeWithMaster(0.08);
      const heard: number[] = [];
      const stopFollowing = engine.followMasterVolume((volume) => heard.push(volume));
      engine.setMixerVolumes({ master: 0.5 });
      engine.setMuted(true);
      engine.setMixerVolumes({ master: 0.3 });
      engine.setMuted(false);
      stopFollowing();
      engine.setMixerVolumes({ master: 1 });
      expect(heard).toEqual([0.08, 0.5, 0, 0, 0.3]);
    });

    it.each([
      { master: 0.08, gain: 0.068 },
      { master: 0, gain: 0.0001 },
      { master: 1, gain: 0.85 },
    ])("plays at saved master $master from the first sound after reopening the office", ({ master, gain }) => {
      const engine = reopenOfficeWithMaster(master);
      engine.unlock();
      expect(engine.getMixerVolumes().master).toBe(master);
      expect(settledValue(getMasterGain(getUnlockedContext()).gain)).toBeCloseTo(gain, 6);
    });

    it("keeps the saved volume when the office opens muted or in a background tab", () => {
      const engine = reopenOfficeWithMaster(0.08);
      engine.setMuted(true);
      fakeDocument.setVisibility(true);
      engine.unlock();
      const { gain } = getMasterGain(getUnlockedContext());
      expect(settledValue(gain)).toBeCloseTo(0.0001, 6);

      fakeDocument.setVisibility(false);
      expect(settledValue(gain)).toBeCloseTo(0.0001, 6);
      engine.setMuted(false);
      expect(settledValue(gain)).toBeCloseTo(0.068, 6);

      fakeDocument.setVisibility(true);
      expect(settledValue(gain)).toBeCloseTo(0.0001, 6);
      fakeDocument.setVisibility(false);
      expect(settledValue(gain)).toBeCloseTo(0.068, 6);
    });

    it("settles on the slider value when it moves during the fade-in", () => {
      const engine = reopenOfficeWithMaster(0.08);
      engine.unlock();
      const ctx = getUnlockedContext();
      ctx.currentTime = 0.2;
      engine.setMixerVolumes({ master: 0.5 });
      expect(settledValue(getMasterGain(ctx).gain)).toBeCloseTo(0.425, 6);
    });
  });

  it("comes back without a pop after the sound was off or the tab was hidden", () => {
    const engine = new OfficeSoundEngine();
    engine.unlock();
    const ctx = getUnlockedContext();
    const { gain } = getMasterGain(ctx);
    const expectFadeIn = () => {
      const [start, ramp] = gain.events.slice(-2);
      expect(start).toEqual({ kind: "setValueAtTime", value: 0.0001, time: ctx.currentTime });
      expect(ramp).toMatchObject({ kind: "linearRampToValueAtTime", value: 0.85 });
      expect((ramp as { time: number }).time).toBeGreaterThan(ctx.currentTime + 0.1);
    };
    ctx.currentTime = 1;
    engine.setMuted(true);
    engine.setMuted(false);
    expectFadeIn();
    ctx.currentTime = 2;
    fakeDocument.setVisibility(true);
    fakeDocument.setVisibility(false);
    expectFadeIn();
  });

  it("has no click where a looping noise starts over", () => {
    makeNoise(2000, (name, channels) => {
      if (name === "echo") return;
      for (const channel of channels) {
        const steps = channel.slice(1).map((sample, i) => sample - channel[i]!);
        const usualStep = Math.hypot(...steps) / Math.sqrt(steps.length);
        expect(Math.abs(channel.at(-1)! - channel[0]!)).toBeLessThan(usualStep * 6);
      }
    });
  });

  it.each<{ readonly name: string; readonly start: (engine: OfficeSoundEngine) => void; readonly end: (engine: OfficeSoundEngine) => void }>([
    { name: "traffic", start: (engine) => engine.updateTraffic(8, 1.5), end: (engine) => engine.updateTraffic(8, 10) },
    { name: "the murmur of agents", start: (engine) => engine.updateOfficeMurmur(4, 4), end: (engine) => engine.updateOfficeMurmur(0, 20) },
    { name: "rain with thunder", start: (engine) => engine.updateRain(0.9), end: (engine) => engine.updateRain(0) },
    { name: "a fireplace", start: (engine) => engine.updateFireplace(0.8), end: (engine) => engine.updateFireplace(0) },
    { name: "a record", start: (engine) => engine.playVinylToggle(true), end: (engine) => engine.playVinylToggle(false) },
    { name: "a park by day", start: (engine) => engine.updateNature(1, 0, 0), end: (engine) => engine.updateNature(1, 1, 99) },
  ])("$name is heard while it is there, and nothing of it runs on when it ends, is muted, hidden or closed", ({ start, end }) => {
    const engine = new OfficeSoundEngine();
    engine.unlock();
    const ctx = getUnlockedContext();
    const running = () => [...ctx.bufferSources.filter(({ loop }) => loop), ...ctx.oscillators].filter(({ stopCalls }) => stopCalls.length === 0);
    const expectSilence = () => {
      vi.advanceTimersByTime(1000);
      expect(running()).toEqual([]);
      const made = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(60_000);
      expect(ctx.totalCreatedNodes()).toBe(made);
    };
    const expectSound = () => {
      start(engine);
      expect(running().length).toBeGreaterThan(0);
      expect(running().every((source) => reachesTarget(source, ctx.destination))).toBe(true);
    };
    expectSound();
    end(engine);
    expectSilence();
    expectSound();
    fakeDocument.setVisibility(true);
    expectSilence();
    fakeDocument.setVisibility(false);
    expectSound();
    engine.setMuted(true);
    expectSilence();
    engine.setMuted(false);
    expectSound();
    engine.dispose();
    expectSilence();
    expect(ctx.state).toBe("closed");
    expect(fakeDocument.listenerCount("visibilitychange")).toBe(0);
  });

  describe("the sounds of things", () => {
    const triggers: ReadonlyArray<{
      readonly name: string;
      readonly invoke: (engine: OfficeSoundEngine) => void;
    }> = [
      {
        name: "playFootstep(wood)",
        invoke: (engine) => engine.playFootstep("wood"),
      },
      {
        name: "playFootstep(stone)",
        invoke: (engine) => engine.playFootstep("stone"),
      },
      {
        name: "playSitSound",
        invoke: (engine) => engine.playSitSound(),
      },
      {
        name: "playStandSound",
        invoke: (engine) => engine.playStandSound(),
      },
      {
        name: "playKeyClick(key)",
        invoke: (engine) => engine.playKeyClick(0.85, "key"),
      },
      {
        name: "playKeyClick(space)",
        invoke: (engine) => engine.playKeyClick(0.9, "space"),
      },
      {
        name: "playKeyClick(enter)",
        invoke: (engine) => engine.playKeyClick(0.9, "enter"),
      },
      {
        name: "playKeyClick(mouse)",
        invoke: (engine) => engine.playKeyClick(0.9, "mouse"),
      },
      {
        name: "playUserTypeSound",
        invoke: (engine) => engine.playUserTypeSound(0.9),
      },
      {
        name: "playShoutPop",
        invoke: (engine) => engine.playShoutPop(),
      },
      {
        name: "playTeleportSound",
        invoke: (engine) => engine.playTeleportSound(),
      },
      {
        name: "playErrorSparkSound",
        invoke: (engine) => engine.playErrorSparkSound(0.75),
      },
      {
        name: "playSlotSpinStart",
        invoke: (engine) => engine.playSlotSpinStart(),
      },
      {
        name: "playSlotTick",
        invoke: (engine) => engine.playSlotTick(3),
      },
      {
        name: "playSlotJackpot",
        invoke: (engine) => engine.playSlotJackpot(),
      },
      {
        name: "playSlotWin",
        invoke: (engine) => engine.playSlotWin(),
      },
      {
        name: "playSlotLose",
        invoke: (engine) => engine.playSlotLose(),
      },
      {
        name: "playEspressoSteam",
        invoke: (engine) => engine.playEspressoSteam(),
      },
      {
        name: "playPaperRustle",
        invoke: (engine) => engine.playPaperRustle(),
      },
      {
        name: "playBookFlip",
        invoke: (engine) => engine.playBookFlip(),
      },
      {
        name: "playPlantRustle",
        invoke: (engine) => engine.playPlantRustle(),
      },
      {
        name: "playLampSwitch(on)",
        invoke: (engine) => engine.playLampSwitch(true),
      },
      {
        name: "playLampSwitch(off)",
        invoke: (engine) => engine.playLampSwitch(false),
      },
      {
        name: "playWhiteboardDraw",
        invoke: (engine) => engine.playWhiteboardDraw(),
      },
      {
        name: "playArcadeCoin",
        invoke: (engine) => engine.playArcadeCoin(),
      },
      {
        name: "playVinylToggle(true)",
        invoke: (engine) => engine.playVinylToggle(true),
      },
      {
        name: "playVinylToggle(false)",
        invoke: (engine) => engine.playVinylToggle(false),
      },
      {
        name: "playPingPongRally",
        invoke: (engine) => engine.playPingPongRally(),
      },
      {
        name: "playAquariumFeed",
        invoke: (engine) => engine.playAquariumFeed(),
      },
      {
        name: "playFireplaceToggle(true)",
        invoke: (engine) => engine.playFireplaceToggle(true),
      },
      {
        name: "playFireplaceToggle(false)",
        invoke: (engine) => engine.playFireplaceToggle(false),
      },
      {
        name: "playChessMove",
        invoke: (engine) => engine.playChessMove(),
      },
      {
        name: "playVendingDispense",
        invoke: (engine) => engine.playVendingDispense(),
      },
      {
        name: "playSynthChord(0)",
        invoke: (engine) => engine.playSynthChord(0),
      },
    ];
    it("reach the speakers, end by themselves and never schedule a broken value", () => {
      for (const { name, invoke } of triggers.filter(({ name }) => name !== "playVinylToggle(true)")) {
        const engine = new OfficeSoundEngine();
        engine.unlock();
        const ctx = FakeAudioContext.instances.at(-1)!;
        const [oscillators, sources, filters, gains] = [ctx.oscillators.length, ctx.bufferSources.length, ctx.biquadFilters.length, ctx.gains.length];
        invoke(engine);
        const newOscillators = ctx.oscillators.slice(oscillators);
        const newSources = ctx.bufferSources.slice(sources);
        expect(newOscillators.length + newSources.length, name).toBeGreaterThan(0);
        for (const { startCalls, stopCalls } of newOscillators) expect(stopCalls[0], name).toBeGreaterThan(startCalls[0]!);
        for (const { startCalls, buffer } of newSources) expect(startCalls[0]!.offset + startCalls[0]!.duration!, name).toBeLessThanOrEqual(buffer!.duration + 1e-9);
        for (const node of [...newOscillators, ...newSources]) expect(reachesTarget(node, ctx.destination), name).toBe(true);
        for (const { frequency } of [...newOscillators, ...ctx.biquadFilters.slice(filters)]) assertAllParamsValid(frequency);
        for (const { gain } of ctx.gains.slice(gains)) assertAllParamsValid(gain);
        engine.dispose();
      }
    });

    it("emits zero Web Audio nodes across all sound triggers when muted or when document is hidden", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.setMuted(true);
      const mutedBaseline = ctx.totalCreatedNodes();
      for (const trigger of triggers) {
        trigger.invoke(engine);
      }
      expect(ctx.totalCreatedNodes()).toBe(mutedBaseline);

      engine.setMuted(false);
      fakeDocument.setVisibility(true);
      const hiddenBaseline = ctx.totalCreatedNodes();
      for (const trigger of triggers) {
        trigger.invoke(engine);
      }
      expect(ctx.totalCreatedNodes()).toBe(hiddenBaseline);

      fakeDocument.setVisibility(false);
      const zeroVolumeBaseline = ctx.totalCreatedNodes();
      engine.playKeyClick(0);
      engine.playKeyClick(-0.5);
      engine.playKeyClick(Number.NaN);
      engine.playUserTypeSound(0);
      engine.playUserTypeSound(-0.5);
      engine.playUserTypeSound(Number.NaN);
      engine.playErrorSparkSound(0);
      engine.playErrorSparkSound(Number.NaN);
      expect(ctx.totalCreatedNodes()).toBe(zeroVolumeBaseline);
    });
  });

  it("preloads all 10 OGG sample URLs with Discord proxy base path support and handles fetch failures gracefully", async () => {
    fakeWindow.location.hostname = "123456789.discordsays.com";
    const { requestedUrls, decodedBuffers } = installSampleLoaderMock();

    const engine = new OfficeSoundEngine();
    engine.unlock();
    await flushMicrotasks();

    expect(requestedUrls).toHaveLength(10);
    expect(requestedUrls).toContain("/.proxy/sounds/rain_asmr.ogg");
    expect(requestedUrls).toContain("/.proxy/sounds/thunder_1.ogg");
    expect(requestedUrls).toContain("/.proxy/sounds/thunder_2.ogg");
    expect(requestedUrls).toContain("/.proxy/sounds/thunder_3.ogg");
    for (let i = 1; i <= 6; i += 1) {
      expect(requestedUrls).toContain(`/.proxy/sounds/key_${String(i)}.ogg`);
    }
    expect(decodedBuffers.size).toBe(10);
    engine.dispose();

    fakeWindow.location.hostname = "localhost";
    const failingFetch = vi.fn(() => Promise.reject(new Error("offline")));
    vi.stubGlobal("fetch", failingFetch);
    const fallbackEngine = new OfficeSoundEngine();
    fallbackEngine.unlock();
    await flushMicrotasks();
    fallbackEngine.updateRain(0.7, 0.5);
    fallbackEngine.playKeyClick(0.9, "key");
    const fallbackCtx = FakeAudioContext.instances[1];
    if (!fallbackCtx) {
      throw new Error("Expected fallback FakeAudioContext");
    }
    expect(fallbackCtx.bufferSources.length).toBeGreaterThanOrEqual(3);
    fallbackEngine.dispose();
  });

  describe("the record player", () => {
    it("cleans up vinyl bar timers and silences music on stop, mute, hidden, and resumes cleanly", async () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const vinylGain = getVinylGain(ctx);

      engine.playVinylToggle(true);
      await FakeRecordWorker.instances[0]!.fail();
      expect(vinylGain.gain.value).toBeGreaterThan(0);

      engine.setMuted(true);
      expect(vinylGain.gain.value).toBe(0);
      const mutedNodeCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(10000);
      expect(ctx.totalCreatedNodes()).toBe(mutedNodeCount);

      engine.setMuted(false);
      await FakeRecordWorker.instances[1]!.fail();
      expect(vinylGain.gain.value).toBeGreaterThan(0);
      expect(ctx.oscillators.length).toBeGreaterThan(0);
      const oscsAfterUnmute = ctx.oscillators.length;
      ctx.currentTime += 3.16;
      vi.advanceTimersByTime(3200);
      expect(ctx.oscillators.length).toBeGreaterThan(oscsAfterUnmute);

      fakeDocument.setVisibility(true);
      expect(vinylGain.gain.value).toBe(0);
      const hiddenNodeCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(10000);
      expect(ctx.totalCreatedNodes()).toBe(hiddenNodeCount);

      fakeDocument.setVisibility(false);
      await FakeRecordWorker.instances[2]!.fail();
      expect(vinylGain.gain.value).toBeGreaterThan(0);
      const oscsAfterVisible = ctx.oscillators.length;
      ctx.currentTime += 3.16;
      vi.advanceTimersByTime(3200);
      expect(ctx.oscillators.length).toBeGreaterThan(oscsAfterVisible);

      engine.playVinylToggle(false);
      expect(vinylGain.gain.value).toBe(0);
      const stoppedNodeCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(10000);
      expect(ctx.totalCreatedNodes()).toBe(stoppedNodeCount);

      engine.dispose();
    });

    it("syncs server vinyl state before unlock and starts playing automatically once unlocked", () => {
      const engine = new OfficeSoundEngine();
      engine.syncVinylState(true);
      engine.unlock();
      const ctx = getUnlockedContext();
      const vinylGain = getVinylGain(ctx);

      expect(vinylGain.gain.value).toBeGreaterThan(0);
      expect(FakeRecordWorker.instances).toHaveLength(1);

      engine.syncVinylState(false);
      expect(vinylGain.gain.value).toBe(0);

      engine.dispose();
    });

    it("pre-renders the 8-bar vinyl loop only when the record cannot be pressed, then loops without main-thread timers", async () => {
      let offlineRenderCount = 0;
      class FakeOfflineAudioContext extends FakeAudioContext {
        readonly length: number;
        readonly channels: number;

        constructor(channels: number, length: number, _sampleRate: number) {
          super();
          this.channels = channels;
          this.length = length;
        }

        async startRendering(): Promise<AudioBuffer> {
          offlineRenderCount += 1;
          return this.createBuffer(
            this.channels,
            this.length,
            this.sampleRate,
          ) as unknown as AudioBuffer;
        }
      }

      const prevOffline = (window as unknown as { OfflineAudioContext?: unknown }).OfflineAudioContext;
      (window as unknown as { OfflineAudioContext?: unknown }).OfflineAudioContext =
        FakeOfflineAudioContext;
      try {
        const engine = new OfficeSoundEngine();
        engine.unlock();
        engine.syncVinylState(true);
        const liveCtx = getUnlockedContext();
        expect(offlineRenderCount).toBe(0);
        await FakeRecordWorker.instances[0]!.fail();
        expect(liveCtx.oscillators.length).toBeGreaterThan(0);

        expect(offlineRenderCount).toBe(1);
        const loopingMusicSrc = liveCtx.bufferSources[liveCtx.bufferSources.length - 1]!;
        expect(loopingMusicSrc.loop).toBe(true);
        expect(loopingMusicSrc.startCalls).toHaveLength(1);

        const oscBefore = liveCtx.oscillators.length;
        vi.advanceTimersByTime(30_000);
        expect(liveCtx.oscillators.length).toBe(oscBefore);

        engine.dispose();
      } finally {
        (window as unknown as { OfflineAudioContext?: unknown }).OfflineAudioContext = prevOffline;
      }
    });

    it("presses a record once, loops it and puts it straight back on after a pause", async () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      engine.playVinylToggle(true, "retro_arcade");
      engine.setMuted(true);
      engine.setMuted(false);

      expect(FakeRecordWorker.instances.map(({ trackId }) => trackId)).toEqual(["retro_arcade"]);
      expect(getSpinningRecords(ctx)).toHaveLength(0);
      await FakeRecordWorker.instances[0]!.deliver();
      expect(FakeRecordWorker.instances[0]!.isTerminated).toBe(true);
      expect(getSpinningRecords(ctx).map(({ loop }) => loop)).toEqual([true]);

      engine.playVinylToggle(false);
      expect(getSpinningRecords(ctx)).toHaveLength(0);
      const oscillators = ctx.oscillators.length;
      engine.syncVinylState(true, "retro_arcade");
      expect(getSpinningRecords(ctx)).toHaveLength(1);
      expect(ctx.oscillators).toHaveLength(oscillators);
      expect(FakeRecordWorker.instances).toHaveLength(1);
      engine.dispose();
    });

    it("has the record ready before the first click", async () => {
      const engine = new OfficeSoundEngine();
      engine.setMuted(true);
      engine.syncVinylState(true, "retro_arcade");
      engine.warmUp();
      expect(FakeRecordWorker.instances).toHaveLength(0);

      engine.setMuted(false);
      engine.warmUp();
      await FakeRecordWorker.instances[0]!.deliver();
      engine.unlock();
      expect(getSpinningRecords(getUnlockedContext())).toHaveLength(1);
      expect(FakeRecordWorker.instances).toHaveLength(1);
      engine.dispose();
    });

    it("does not play a record that is ready only after the track changed or the sound went off", async () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      engine.syncVinylState(true, "retro_arcade");
      engine.syncVinylState(true, "new_year");
      const [arcade, newYear] = FakeRecordWorker.instances as [FakeRecordWorker, FakeRecordWorker];

      await arcade.deliver();
      expect(getSpinningRecords(ctx)).toHaveLength(0);
      engine.setMuted(true);
      await newYear.deliver();
      expect(getSpinningRecords(ctx)).toHaveLength(0);
      engine.setMuted(false);
      expect(getSpinningRecords(ctx)).toHaveLength(1);
      expect(FakeRecordWorker.instances).toHaveLength(2);
      engine.dispose();
    });

    it("starts vinyl and ambient loops once a suspended AudioContext finishes resuming asynchronously", async () => {
      class AsyncSuspendedAudioContext extends FakeAudioContext {
        #listeners = new Map<string, Set<() => void>>();

        constructor() {
          super();
          this.state = "suspended";
        }

        addEventListener(type: string, cb: () => void): void {
          let set = this.#listeners.get(type);
          if (!set) {
            set = new Set();
            this.#listeners.set(type, set);
          }
          set.add(cb);
        }

        removeEventListener(type: string, cb: () => void): void {
          this.#listeners.get(type)?.delete(cb);
        }

        override async resume(): Promise<void> {
          this.resumeCalls += 1;
          await Promise.resolve();
          this.state = "running";
          for (const cb of this.#listeners.get("statechange") ?? []) {
            cb();
          }
        }
      }

      fakeWindow.AudioContext = AsyncSuspendedAudioContext;
      const engine = new OfficeSoundEngine();
      engine.syncVinylState(true);
      engine.updateRain(0.7, 0.3);
      engine.unlock();

      const ctx = FakeAudioContext.instances[0] as AsyncSuspendedAudioContext;
      expect(ctx.resumeCalls).toBeGreaterThanOrEqual(1);

      await Promise.resolve();
      await Promise.resolve();

      expect(ctx.state).toBe("running");
      expect(getVinylGain(ctx).gain.value).toBeGreaterThan(0);
      expect(getRainGain(ctx).gain.value).toBeGreaterThan(0);
      engine.dispose();
    });
  });
});
