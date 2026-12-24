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

class LegacyFakeAudioContext {
  static instances: LegacyFakeAudioContext[] = [];

  readonly sampleRate = 2000;
  currentTime = 0;
  state: AudioContextState = "running";
  readonly destination = new FakeAudioNode();

  readonly buffers: FakeAudioBuffer[] = [];
  readonly bufferSources: FakeBufferSourceNode[] = [];
  readonly gains: FakeGainNode[] = [];
  readonly biquadFilters: FakeBiquadFilterNode[] = [];
  readonly oscillators: FakeOscillatorNode[] = [];

  constructor() {
    LegacyFakeAudioContext.instances.push(this);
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

  suspend(): Promise<void> {
    this.state = "suspended";
    return Promise.resolve();
  }

  resume(): Promise<void> {
    this.state = "running";
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.state = "closed";
    return Promise.resolve();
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

class NoOptionsFakeAudioContext extends LegacyFakeAudioContext {
  constructor(options?: AudioContextOptions) {
    if (options !== undefined) {
      throw new TypeError("AudioContext options unsupported");
    }
    super();
  }
}

class FakeWindow {
  AudioContext:
    | typeof FakeAudioContext
    | typeof LegacyFakeAudioContext
    | typeof NoOptionsFakeAudioContext = FakeAudioContext;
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

function getReverbWetGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[1];
  if (!gain) {
    throw new Error("Expected reverb wet GainNode");
  }
  return gain;
}

function getTrafficEngineOscBGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[2];
  if (!gain) {
    throw new Error("Expected traffic engine oscB GainNode");
  }
  return gain;
}

function getTrafficEngineGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[3];
  if (!gain) {
    throw new Error("Expected traffic engine GainNode");
  }
  return gain;
}

function getTrafficTireGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[4];
  if (!gain) {
    throw new Error("Expected traffic tire GainNode");
  }
  return gain;
}

function getMurmurGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[5];
  if (!gain) {
    throw new Error("Expected murmur GainNode");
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

function getReverbSendFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[0];
  if (!filter) {
    throw new Error("Expected reverb send BiquadFilterNode");
  }
  return filter;
}

function getTrafficEngineFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[1];
  if (!filter) {
    throw new Error("Expected traffic engine BiquadFilterNode");
  }
  return filter;
}

function getTrafficTireFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[2];
  if (!filter) {
    throw new Error("Expected traffic tire BiquadFilterNode");
  }
  return filter;
}

function getMurmurFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[3];
  if (!filter) {
    throw new Error("Expected murmur BiquadFilterNode");
  }
  return filter;
}

function getRainWarmFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[5];
  if (!filter) {
    throw new Error("Expected rain warm BiquadFilterNode");
  }
  return filter;
}

function getRainDrizzleFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[6];
  if (!filter) {
    throw new Error("Expected rain drizzle BiquadFilterNode");
  }
  return filter;
}

function getRainWarmGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[7];
  if (!gain) {
    throw new Error("Expected rain warm GainNode");
  }
  return gain;
}

function getRainDrizzleGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[8];
  if (!gain) {
    throw new Error("Expected rain drizzle GainNode");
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

function getFireplaceRumbleFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[7];
  if (!filter) {
    throw new Error("Expected fireplace rumble BiquadFilterNode");
  }
  return filter;
}

function getFireplaceFlameFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[8];
  if (!filter) {
    throw new Error("Expected fireplace flame BiquadFilterNode");
  }
  return filter;
}

function getFireplaceGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[12];
  if (!gain) {
    throw new Error("Expected fireplace GainNode");
  }
  return gain;
}

function getRainSampleFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[9];
  if (!filter) {
    throw new Error("Expected rain sample lowpass BiquadFilterNode");
  }
  return filter;
}

function getParkFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[10];
  if (!filter) {
    throw new Error("Expected park bandpass BiquadFilterNode");
  }
  return filter;
}

function getParkGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[13];
  if (!gain) {
    throw new Error("Expected park GainNode");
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
    LegacyFakeAudioContext.instances = [];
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

  it("keeps mop strokes short and unpitched even during a burst of scrub events", () => {
    const engine = new OfficeSoundEngine();
    engine.unlock();
    const ctx = getUnlockedContext();
    for (let i = 0; i < 20; i++) {
      ctx.currentTime = i * 0.06;
      engine.playMopStroke();
    }
    expect(ctx.oscillators).toHaveLength(0);
    const strokes = ctx.bufferSources.flatMap((source) => source.startCalls);
    const times = new Set(strokes.map((stroke) => stroke.when));
    expect(times.size).toBeGreaterThan(1);
    expect(times.size).toBeLessThanOrEqual(8);
    for (const stroke of strokes) {
      expect(stroke.duration).toBeLessThanOrEqual(0.25);
    }
    engine.setMuted(true);
    ctx.currentTime = 2;
    engine.playMopStroke();
    expect(ctx.bufferSources).toHaveLength(strokes.length);
    engine.dispose();
  });

  describe("master mixing bus and room reverb", () => {
    it("wires masterGain -> DynamicsCompressorNode -> destination and stereo 0.38s 2600Hz ConvolverNode wet bus at 0.13", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      engine.unlock();
      expect(FakeAudioContext.instances).toHaveLength(1);

      const ctx = getUnlockedContext();
      expect(ctx.options).toEqual({ latencyHint: "playback" });
      const masterGain = getMasterGain(ctx);
      const reverbWetGain = getReverbWetGain(ctx);
      const reverbFilter = getReverbSendFilter(ctx);

      expect(ctx.compressors).toHaveLength(1);
      const compressor = ctx.compressors[0];
      if (!compressor) {
        throw new Error("Expected DynamicsCompressorNode");
      }
      expect(compressor.threshold.value).toBe(-14);
      expect(compressor.knee.value).toBe(18);
      expect(compressor.ratio.value).toBe(3);
      expect(compressor.attack.value).toBeCloseTo(0.004, 6);
      expect(compressor.release.value).toBeCloseTo(0.14, 6);
      expect(masterGain.connections).toContain(compressor);
      expect(compressor.connections).toContain(ctx.destination);

      expect(ctx.convolvers).toHaveLength(1);
      const convolver = ctx.convolvers[0];
      if (!convolver || !convolver.buffer) {
        throw new Error("Expected ConvolverNode with stereo IR buffer");
      }
      expect(convolver.normalize).toBe(true);
      expect(convolver.buffer.numberOfChannels).toBe(2);
      expect(convolver.buffer.duration).toBeCloseTo(0.38, 3);
      expect(reverbFilter.type).toBe("lowpass");
      expect(reverbFilter.frequency.value).toBe(2600);
      expect(reverbWetGain.gain.value).toBeCloseTo(0.13, 6);
      expect(reverbFilter.connections).toContain(convolver);
      expect(convolver.connections).toContain(reverbWetGain);
      expect(reverbWetGain.connections).toContain(masterGain);

      expect(masterGain.gain.events).toEqual([
        { kind: "cancelScheduledValues", startTime: 0 },
        { kind: "setValueAtTime", value: 0.0001, time: 0 },
        { kind: "linearRampToValueAtTime", value: 0.85, time: 0.65 },
      ]);
      assertAllParamsValid(masterGain.gain);

      const left = convolver.buffer.getChannelData(0);
      const right = convolver.buffer.getChannelData(1);
      let leftEnergy = 0;
      let rightEnergy = 0;
      let diffEnergy = 0;
      for (let i = 0; i < left.length; i += 1) {
        const l = left[i] ?? 0;
        const r = right[i] ?? 0;
        expect(Number.isFinite(l)).toBe(true);
        expect(Number.isFinite(r)).toBe(true);
        leftEnergy += l * l;
        rightEnergy += r * r;
        diffEnergy += (l - r) * (l - r);
      }
      expect(leftEnergy).toBeGreaterThan(0);
      expect(rightEnergy).toBeGreaterThan(0);
      expect(diffEnergy).toBeGreaterThan(0);
    });

    it("falls back gracefully to masterGain -> destination when createDynamicsCompressor and createConvolver are absent", () => {
      fakeWindow.AudioContext = LegacyFakeAudioContext;
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = LegacyFakeAudioContext.instances[0];
      if (!ctx) {
        throw new Error("Expected LegacyFakeAudioContext instance");
      }
      const masterGain = ctx.gains[0];
      if (!masterGain) {
        throw new Error("Expected masterGain");
      }
      expect(masterGain.connections).toContain(ctx.destination);

      engine.playSlotJackpot();
      engine.playVinylToggle(true);
      engine.playFootstep("stone");
      engine.playSynthChord(2);
      engine.updateRain(0.6);
      engine.updateFireplace(0.5);
      engine.playVinylToggle(false);
      engine.updateRain(0);
      engine.updateFireplace(0);

      expect(ctx.oscillators.length).toBeGreaterThan(0);
      expect(ctx.bufferSources.length).toBeGreaterThan(0);
      for (const osc of ctx.oscillators) {
        expect(reachesTarget(osc, ctx.destination)).toBe(true);
      }
    });

    it("falls back to zero-arg AudioContext construction when latencyHint options throw", () => {
      fakeWindow.AudioContext = NoOptionsFakeAudioContext;
      const engine = new OfficeSoundEngine();
      engine.unlock();

      expect(LegacyFakeAudioContext.instances).toHaveLength(1);
      engine.dispose();
    });

    it("skips redundant AudioParam scheduling during continuous frame updates when targets barely change", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      const rainGain = getRainGain(ctx);
      const fireplaceGain = getFireplaceGain(ctx);
      const murmurGain = getMurmurGain(ctx);
      const engineGain = getTrafficEngineGain(ctx);
      const tireGain = getTrafficTireGain(ctx);

      engine.updateRain(0.6);
      engine.updateFireplace(0.5);
      engine.updateOfficeMurmur(4, 4);
      engine.updateTraffic(8, 1.5);

      const rainEvents = rainGain.gain.events.length;
      const fireplaceEvents = fireplaceGain.gain.events.length;
      const murmurEvents = murmurGain.gain.events.length;
      const engineEvents = engineGain.gain.events.length;
      const tireEvents = tireGain.gain.events.length;

      for (let i = 0; i < 60; i += 1) {
        ctx.currentTime += 1 / 60;
        engine.updateRain(0.6001);
        engine.updateFireplace(0.5001);
        engine.updateOfficeMurmur(4, 4.001);
        engine.updateTraffic(8.001, 1.5001);
        engine.updateNature(1, 0, 1.5);
      }

      expect(rainGain.gain.events).toHaveLength(rainEvents);
      expect(fireplaceGain.gain.events).toHaveLength(fireplaceEvents);
      expect(murmurGain.gain.events).toHaveLength(murmurEvents);
      expect(engineGain.gain.events).toHaveLength(engineEvents);
      expect(tireGain.gain.events).toHaveLength(tireEvents);

      engine.dispose();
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

    it("ramps masterGain smoothly on unmute, visibility resume, and suspended unlock without instant pops", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);

      ctx.currentTime = 1.0;
      engine.setMuted(true);
      expect(masterGain.gain.value).toBeCloseTo(0.0001, 6);

      ctx.currentTime = 2.0;
      const beforeUnmute = masterGain.gain.events.length;
      engine.setMuted(false);
      expect(masterGain.gain.events.slice(beforeUnmute)).toEqual([
        { kind: "cancelScheduledValues", startTime: 2.0 },
        { kind: "setValueAtTime", value: 0.0001, time: 2.0 },
        { kind: "linearRampToValueAtTime", value: 0.85, time: 2.25 },
      ]);

      ctx.currentTime = 3.0;
      fakeDocument.setVisibility(true);
      expect(masterGain.gain.value).toBeCloseTo(0.0001, 6);

      ctx.currentTime = 4.0;
      const beforeShow = masterGain.gain.events.length;
      fakeDocument.setVisibility(false);
      expect(masterGain.gain.events.slice(beforeShow)).toEqual([
        { kind: "cancelScheduledValues", startTime: 4.0 },
        { kind: "setValueAtTime", value: 0.0001, time: 4.0 },
        { kind: "linearRampToValueAtTime", value: 0.85, time: 4.25 },
      ]);

      ctx.state = "suspended";
      ctx.currentTime = 5.0;
      const beforeResumeUnlock = masterGain.gain.events.length;
      engine.unlock();
      expect(masterGain.gain.events.slice(beforeResumeUnlock)).toEqual([
        { kind: "cancelScheduledValues", startTime: 5.0 },
        { kind: "setValueAtTime", value: 0.0001, time: 5.0 },
        { kind: "linearRampToValueAtTime", value: 0.85, time: 5.25 },
      ]);
      assertAllParamsValid(masterGain.gain);
    });

    it("generates DC-free peak-normalized noiseBuffer and 10s equal-power crossfaded stereo rainNoiseBuffer", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      const noiseBuffer = ctx.buffers[2];
      const rainBuffer = ctx.buffers[3];
      if (!noiseBuffer || !rainBuffer) {
        throw new Error("Expected noiseBuffer and rainNoiseBuffer");
      }

      expect(noiseBuffer.numberOfChannels).toBe(1);
      expect(rainBuffer.numberOfChannels).toBe(2);
      expect(rainBuffer.duration).toBeCloseTo(10, 3);

      const verifyChannel = (data: Float32Array, fadeSamples: number): void => {
        let sum = 0;
        let maxAbs = 0;
        let stepSumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const sample = data[i] ?? 0;
          expect(Number.isFinite(sample)).toBe(true);
          sum += sample;
          const abs = Math.abs(sample);
          if (abs > maxAbs) {
            maxAbs = abs;
          }
          if (i > 0) {
            const diff = sample - (data[i - 1] ?? 0);
            stepSumSq += diff * diff;
          }
        }
        const mean = sum / data.length;
        const stepRms = Math.sqrt(stepSumSq / Math.max(1, data.length - 1));
        const wrapJump = Math.abs((data[data.length - 1] ?? 0) - (data[0] ?? 0));

        expect(Math.abs(mean)).toBeLessThan(0.01);
        expect(maxAbs).toBeGreaterThan(0);
        expect(maxAbs).toBeLessThanOrEqual(0.85);
        expect(wrapJump).toBeLessThan(stepRms * 6);

        const bodyLen = data.length - fadeSamples;
        let bodySumSq = 0;
        for (let i = 0; i < bodyLen; i += 1) {
          const sample = data[i] ?? 0;
          bodySumSq += sample * sample;
        }
        let fadeSumSq = 0;
        for (let i = bodyLen; i < data.length; i += 1) {
          const sample = data[i] ?? 0;
          fadeSumSq += sample * sample;
        }
        const bodyRms = Math.sqrt(bodySumSq / bodyLen);
        const fadeRms = Math.sqrt(fadeSumSq / fadeSamples);
        expect(fadeRms / bodyRms).toBeGreaterThan(0.75);
        expect(fadeRms / bodyRms).toBeLessThan(1.35);
      };

      verifyChannel(noiseBuffer.getChannelData(0), Math.floor(ctx.sampleRate * 0.5));
      const rainLeft = rainBuffer.getChannelData(0);
      const rainRight = rainBuffer.getChannelData(1);
      verifyChannel(rainLeft, Math.floor(ctx.sampleRate * 1.5));
      verifyChannel(rainRight, Math.floor(ctx.sampleRate * 1.5));

      let stereoDiffEnergy = 0;
      for (let i = 0; i < rainLeft.length; i += 1) {
        const diff = (rainLeft[i] ?? 0) - (rainRight[i] ?? 0);
        stereoDiffEnergy += diff * diff;
      }
      expect(stereoDiffEnergy).toBeGreaterThan(0);
    });
  });

  describe("updateTraffic and updateOfficeMurmur", () => {
    it("keeps traffic engine and tire gains at 0 and starts no oscillators or sources indoors or when cars are far", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const engineGain = getTrafficEngineGain(ctx);
      const tireGain = getTrafficTireGain(ctx);

      expect(engineGain.gain.value).toBe(0);
      expect(tireGain.gain.value).toBe(0);

      engine.updateTraffic(8, 10);
      expect(engineGain.gain.value).toBe(0);
      expect(tireGain.gain.value).toBe(0);
      expect(ctx.oscillators).toHaveLength(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateTraffic(8, 5.5);
      expect(engineGain.gain.value).toBe(0);
      expect(tireGain.gain.value).toBe(0);
      expect(ctx.oscillators).toHaveLength(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateTraffic(15, 1.5);
      expect(engineGain.gain.value).toBe(0);
      expect(tireGain.gain.value).toBe(0);
      expect(ctx.oscillators).toHaveLength(0);
      expect(ctx.bufferSources).toHaveLength(0);
    });

    it("starts dual-layer car engine oscillators and bandpass tire whisper near outer edge, shifts engine pitch with proximity, and stops cleanly on retreat", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const oscBGain = getTrafficEngineOscBGain(ctx);
      const engineFilter = getTrafficEngineFilter(ctx);
      const engineGain = getTrafficEngineGain(ctx);
      const tireFilter = getTrafficTireFilter(ctx);
      const tireGain = getTrafficTireGain(ctx);

      expect(oscBGain.gain.value).toBeCloseTo(0.35, 6);
      expect(oscBGain.connections).toContain(engineFilter);
      expect(engineFilter.type).toBe("lowpass");
      expect(engineFilter.connections).toContain(engineGain);
      expect(reachesTarget(engineGain, masterGain)).toBe(true);

      expect(tireFilter.type).toBe("bandpass");
      expect(tireFilter.Q.value).toBeCloseTo(0.85, 6);
      expect(tireFilter.connections).toContain(tireGain);
      expect(reachesTarget(tireGain, masterGain)).toBe(true);

      engine.updateTraffic(10, 1.5);

      expect(ctx.oscillators).toHaveLength(2);
      expect(ctx.bufferSources).toHaveLength(1);

      const oscA = ctx.oscillators[0];
      const oscB = ctx.oscillators[1];
      const tireSource = ctx.bufferSources[0];
      if (!oscA || !oscB || !tireSource) {
        throw new Error("Expected traffic engine oscillators and tire BufferSourceNode");
      }

      expect(oscA.type).toBe("sine");
      expect(oscB.type).toBe("triangle");
      expect(oscA.connections).toContain(engineFilter);
      expect(oscB.connections).toContain(oscBGain);
      expect(reachesTarget(oscA, masterGain)).toBe(true);
      expect(reachesTarget(oscB, masterGain)).toBe(true);

      expect(tireSource.loop).toBe(true);
      expect(tireSource.buffer).toBe(ctx.buffers[2]);
      expect(tireSource.connections).toContain(tireFilter);
      expect(reachesTarget(tireSource, masterGain)).toBe(true);

      expect(engineGain.gain.value).toBeGreaterThan(0);
      expect(tireGain.gain.value).toBeGreaterThan(0);
      expect(tireGain.gain.value).toBeLessThanOrEqual(0.012);
      expect(engineFilter.frequency.value).toBeGreaterThanOrEqual(190);
      expect(engineFilter.frequency.value).toBeLessThanOrEqual(280);
      expect(tireFilter.frequency.value).toBeGreaterThanOrEqual(680);
      expect(tireFilter.frequency.value).toBeLessThanOrEqual(1050);

      const farOscAFreq = oscA.frequency.value;
      const farOscBFreq = oscB.frequency.value;
      expect(farOscAFreq).toBeGreaterThanOrEqual(56);
      expect(farOscAFreq).toBeLessThanOrEqual(84);
      expect(farOscBFreq).toBeCloseTo(farOscAFreq * 2, 5);

      ctx.currentTime = 0.5;
      engine.updateTraffic(3, 1.0);
      expect(ctx.oscillators).toHaveLength(2);
      expect(ctx.bufferSources).toHaveLength(1);
      expect(oscA.frequency.value).toBeGreaterThan(farOscAFreq);
      expect(oscA.frequency.value).toBeLessThanOrEqual(84);
      expect(oscB.frequency.value).toBeCloseTo(oscA.frequency.value * 2, 5);
      expect(tireGain.gain.value).toBeLessThanOrEqual(0.012);

      assertAllParamsValid(engineGain.gain);
      assertAllParamsValid(engineFilter.frequency);
      assertAllParamsValid(oscA.frequency);
      assertAllParamsValid(oscB.frequency);
      assertAllParamsValid(tireGain.gain);
      assertAllParamsValid(tireFilter.frequency);

      ctx.currentTime = 1.0;
      engine.updateTraffic(16, 1.0);
      expect(engineGain.gain.value).toBe(0);
      expect(tireGain.gain.value).toBe(0);
      expect(oscA.stopCalls).toHaveLength(0);
      expect(oscB.stopCalls).toHaveLength(0);
      expect(tireSource.stopCalls).toHaveLength(0);

      vi.advanceTimersByTime(450);
      expect(oscA.stopCalls).toHaveLength(1);
      expect(oscA.disconnectCount).toBe(1);
      expect(oscB.stopCalls).toHaveLength(1);
      expect(oscB.disconnectCount).toBe(1);
      expect(tireSource.stopCalls).toHaveLength(1);
      expect(tireSource.disconnectCount).toBe(1);
    });

    it("lazily starts and stops office murmur based on nearby working agents and proximity", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const murmurGain = getMurmurGain(ctx);
      const murmurFilter = getMurmurFilter(ctx);

      expect(reachesTarget(murmurGain, masterGain)).toBe(true);

      engine.updateOfficeMurmur(1, 3);
      expect(murmurGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateOfficeMurmur(4, 16);
      expect(murmurGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);

      const murmurEventsBeforeStart = murmurGain.gain.events.length;
      engine.updateOfficeMurmur(4, 4);
      expect(murmurGain.gain.value).toBeGreaterThan(0);
      expect(murmurGain.gain.events[murmurEventsBeforeStart]).toEqual({
        kind: "cancelScheduledValues",
        startTime: 0,
      });
      expect(murmurGain.gain.events[murmurEventsBeforeStart + 1]).toEqual({
        kind: "setValueAtTime",
        value: 0,
        time: 0,
      });
      expect(murmurGain.gain.events[murmurEventsBeforeStart + 2]?.kind).toBe("setTargetAtTime");
      expect(murmurFilter.frequency.value).toBeGreaterThan(260);
      expect(ctx.bufferSources).toHaveLength(1);

      const murmurSource = ctx.bufferSources[0];
      if (!murmurSource) {
        throw new Error("Expected murmur BufferSourceNode");
      }
      expect(murmurSource.loop).toBe(true);
      expect(murmurSource.connections).toContain(murmurFilter);

      engine.updateOfficeMurmur(0, 20);
      expect(murmurGain.gain.value).toBe(0);
      vi.advanceTimersByTime(450);
      expect(murmurSource.stopCalls).toHaveLength(1);
      expect(murmurSource.disconnectCount).toBe(1);
    });

    it("immediately silences traffic, murmur, and vinyl and suspends AudioContext when hidden, and resumes cleanly when visible again", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const engineGain = getTrafficEngineGain(ctx);
      const tireGain = getTrafficTireGain(ctx);
      const murmurGain = getMurmurGain(ctx);
      const vinylGain = getVinylGain(ctx);

      engine.updateTraffic(8, 1.5);
      engine.updateOfficeMurmur(3, 4);
      engine.playVinylToggle(true);

      const loopingBeforeHide = ctx.bufferSources.filter((src) => src.loop);
      const trafficOscsBeforeHide = ctx.oscillators.slice(0, 2);
      expect(loopingBeforeHide).toHaveLength(3);
      expect(trafficOscsBeforeHide).toHaveLength(2);
      expect(engineGain.gain.value).toBeGreaterThan(0);
      expect(tireGain.gain.value).toBeGreaterThan(0);
      expect(murmurGain.gain.value).toBeGreaterThan(0);
      expect(vinylGain.gain.value).toBeGreaterThan(0);

      fakeDocument.setVisibility(true);

      expect(engineGain.gain.value).toBe(0);
      expect(tireGain.gain.value).toBe(0);
      expect(murmurGain.gain.value).toBe(0);
      expect(vinylGain.gain.value).toBe(0);
      for (const src of loopingBeforeHide) {
        expect(src.stopCalls).toHaveLength(1);
        expect(src.disconnectCount).toBe(1);
      }
      for (const osc of trafficOscsBeforeHide) {
        expect(osc.stopCalls).toHaveLength(1);
        expect(osc.disconnectCount).toBe(1);
      }
      expect(ctx.suspendCalls).toBe(1);
      expect(ctx.state).toBe("suspended");

      fakeDocument.setVisibility(false);

      expect(ctx.resumeCalls).toBe(1);
      expect(ctx.state).toBe("running");
      const activeVinylAfterResume = ctx.bufferSources.filter(
        (src) => src.loop && src.stopCalls.length === 0,
      );
      expect(activeVinylAfterResume).toHaveLength(1);
      expect(vinylGain.gain.value).toBeGreaterThan(0);

      engine.playVinylToggle(false);
      expect(vinylGain.gain.value).toBe(0);
    });

    it("silences traffic, murmur, and vinyl and suspends AudioContext when setMuted(true) is called, resuming active vinyl on unmute", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const engineGain = getTrafficEngineGain(ctx);
      const tireGain = getTrafficTireGain(ctx);
      const vinylGain = getVinylGain(ctx);

      engine.updateTraffic(8, 1.5);
      engine.playVinylToggle(true);

      const loopingSources = ctx.bufferSources.filter((src) => src.loop);
      const trafficOscs = ctx.oscillators.slice(0, 2);
      expect(loopingSources).toHaveLength(2);
      expect(trafficOscs).toHaveLength(2);

      engine.setMuted(true);

      expect(engine.isMuted()).toBe(true);
      expect(engineGain.gain.value).toBe(0);
      expect(tireGain.gain.value).toBe(0);
      expect(vinylGain.gain.value).toBe(0);
      for (const src of loopingSources) {
        expect(src.stopCalls).toHaveLength(1);
        expect(src.disconnectCount).toBe(1);
      }
      for (const osc of trafficOscs) {
        expect(osc.stopCalls).toHaveLength(1);
        expect(osc.disconnectCount).toBe(1);
      }
      expect(ctx.suspendCalls).toBe(1);
      expect(ctx.state).toBe("suspended");

      engine.setMuted(false);
      expect(engine.isMuted()).toBe(false);
      expect(ctx.resumeCalls).toBe(1);
      expect(ctx.state).toBe("running");
      expect(vinylGain.gain.value).toBeGreaterThan(0);
    });
  });

  describe("updateRain and updateFireplace", () => {
    it("lazily starts silky 10s stereo rain only above 0.01, caps gain at 0.017, uses non-resonant filters, schedules muffled plinks only above 0.35, and stops/disconnects on fade-out", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);
      const rainGain = getRainGain(ctx);
      const warmFilter = getRainWarmFilter(ctx);
      const warmGain = getRainWarmGain(ctx);
      const drizzleFilter = getRainDrizzleFilter(ctx);
      const drizzleGain = getRainDrizzleGain(ctx);

      expect(rainGain.gain.value).toBe(0);
      expect(reachesTarget(rainGain, masterGain)).toBe(true);
      expect(reachesTarget(rainGain, reverbSend)).toBe(true);
      expect(warmFilter.type).toBe("lowpass");
      expect(warmFilter.frequency.value).toBe(280);
      expect(warmFilter.Q.value).toBeCloseTo(0.55, 6);
      expect(warmGain.gain.value).toBeCloseTo(0.52, 6);
      expect(drizzleFilter.type).toBe("bandpass");
      expect(drizzleFilter.frequency.value).toBe(1150);
      expect(drizzleFilter.Q.value).toBeCloseTo(0.42, 6);
      expect(drizzleGain.gain.value).toBeCloseTo(0.26, 6);

      engine.updateRain(0);
      engine.updateRain(0.01);
      engine.updateRain(-0.4);
      engine.updateRain(Number.NaN);
      expect(rainGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateRain(0.25);
      expect(rainGain.gain.value).toBeGreaterThan(0);
      expect(rainGain.gain.value).toBeLessThanOrEqual(0.017);
      const rainGainStartIdx = rainGain.gain.events.findIndex(
        (event) => event.kind === "cancelScheduledValues",
      );
      expect(rainGainStartIdx).toBeGreaterThanOrEqual(0);
      expect(rainGain.gain.events[rainGainStartIdx + 1]).toEqual({
        kind: "setValueAtTime",
        value: 0,
        time: 0,
      });
      const rainTargetEvent = rainGain.gain.events[rainGainStartIdx + 2];
      expect(rainTargetEvent?.kind).toBe("setTargetAtTime");
      if (rainTargetEvent && rainTargetEvent.kind === "setTargetAtTime") {
        expect(rainTargetEvent.timeConstant).toBeCloseTo(0.35, 6);
      }
      expect(ctx.bufferSources).toHaveLength(1);

      const rainSource = ctx.bufferSources[0];
      if (!rainSource || !rainSource.buffer) {
        throw new Error("Expected stereo rain BufferSourceNode");
      }
      expect(rainSource.loop).toBe(true);
      expect(rainSource.buffer.numberOfChannels).toBe(2);
      expect(rainSource.buffer.duration).toBeCloseTo(10, 3);
      expect(rainSource.connections).toContain(warmFilter);
      expect(rainSource.connections).toContain(drizzleFilter);
      expect(reachesTarget(rainSource, masterGain)).toBe(true);
      expect(reachesTarget(rainSource, reverbSend)).toBe(true);

      vi.advanceTimersByTime(8000);
      expect(ctx.oscillators).toHaveLength(0);

      engine.updateRain(2.5);
      expect(ctx.bufferSources).toHaveLength(1);
      expect(rainGain.gain.value).toBeCloseTo(0.017, 6);
      assertAllParamsValid(rainGain.gain);
      assertAllParamsValid(warmFilter.frequency);
      assertAllParamsValid(drizzleFilter.frequency);

      const gainsBeforePlink = ctx.gains.length;
      vi.advanceTimersByTime(6000);
      expect(ctx.oscillators.length).toBeGreaterThanOrEqual(1);
      for (const osc of ctx.oscillators) {
        expect(osc.type).toBe("sine");
        const startFreqEvent = osc.frequency.events[0];
        if (!startFreqEvent || startFreqEvent.kind !== "setValueAtTime") {
          throw new Error("Expected raindrop plink start frequency");
        }
        expect(startFreqEvent.value).toBeGreaterThanOrEqual(620);
        expect(startFreqEvent.value).toBeLessThanOrEqual(980);
        expect(reachesTarget(osc, masterGain)).toBe(true);
        expect(reachesTarget(osc, reverbSend)).toBe(true);
        assertAllParamsValid(osc.frequency);
      }
      for (const plinkGain of ctx.gains.slice(gainsBeforePlink)) {
        const peakEvent = plinkGain.gain.events.find(
          (event) => event.kind === "linearRampToValueAtTime",
        );
        if (peakEvent && peakEvent.kind === "linearRampToValueAtTime") {
          expect(peakEvent.value).toBeLessThanOrEqual(0.0022 + 1e-9);
        }
      }

      engine.updateRain(0.01);
      expect(rainGain.gain.value).toBe(0);
      expect(rainSource.stopCalls).toHaveLength(0);

      vi.advanceTimersByTime(200);
      engine.updateRain(0.6);
      vi.advanceTimersByTime(300);
      expect(rainSource.stopCalls).toHaveLength(0);
      expect(ctx.bufferSources).toHaveLength(1);

      engine.updateRain(0);
      expect(rainGain.gain.value).toBe(0);
      vi.advanceTimersByTime(450);
      expect(rainSource.stopCalls).toHaveLength(1);
      expect(rainSource.disconnectCount).toBe(1);

      const postStopOscs = ctx.oscillators.length;
      const postStopSources = ctx.bufferSources.length;
      vi.advanceTimersByTime(10000);
      expect(ctx.oscillators).toHaveLength(postStopOscs);
      expect(ctx.bufferSources).toHaveLength(postStopSources);
    });

    it("lazily starts fireplace hearth rumble and wood crackles only above 0.02, caps gain at 0.045, and stops/disconnects on fade-out", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);
      const fireplaceGain = getFireplaceGain(ctx);
      const rumbleFilter = getFireplaceRumbleFilter(ctx);
      const flameFilter = getFireplaceFlameFilter(ctx);

      expect(fireplaceGain.gain.value).toBe(0);
      expect(reachesTarget(fireplaceGain, masterGain)).toBe(true);
      expect(reachesTarget(fireplaceGain, reverbSend)).toBe(true);
      expect(rumbleFilter.type).toBe("lowpass");
      expect(flameFilter.type).toBe("bandpass");

      engine.updateFireplace(0);
      engine.updateFireplace(0.02);
      engine.updateFireplace(-1);
      engine.updateFireplace(Number.NaN);
      expect(fireplaceGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateFireplace(1.5);
      expect(fireplaceGain.gain.value).toBeCloseTo(0.045, 6);
      const fpStartIdx = fireplaceGain.gain.events.findIndex(
        (event) => event.kind === "cancelScheduledValues",
      );
      expect(fpStartIdx).toBeGreaterThanOrEqual(0);
      expect(fireplaceGain.gain.events[fpStartIdx + 1]).toEqual({
        kind: "setValueAtTime",
        value: 0,
        time: 0,
      });
      expect(fireplaceGain.gain.events[fpStartIdx + 2]?.kind).toBe("setTargetAtTime");
      expect(ctx.bufferSources).toHaveLength(1);

      const hearthSource = ctx.bufferSources[0];
      if (!hearthSource) {
        throw new Error("Expected fireplace BufferSourceNode");
      }
      expect(hearthSource.loop).toBe(true);
      expect(hearthSource.connections).toContain(rumbleFilter);
      expect(hearthSource.connections).toContain(flameFilter);
      expect(reachesTarget(hearthSource, masterGain)).toBe(true);
      expect(reachesTarget(hearthSource, reverbSend)).toBe(true);
      assertAllParamsValid(fireplaceGain.gain);
      assertAllParamsValid(rumbleFilter.frequency);
      assertAllParamsValid(flameFilter.frequency);

      vi.advanceTimersByTime(3500);
      const crackleSources = ctx.bufferSources.filter((src) => !src.loop);
      expect(crackleSources.length).toBeGreaterThanOrEqual(2);
      for (const crackle of crackleSources) {
        expect(reachesTarget(crackle, masterGain)).toBe(true);
        expect(reachesTarget(crackle, reverbSend)).toBe(true);
      }

      engine.updateFireplace(0.02);
      expect(fireplaceGain.gain.value).toBe(0);
      expect(hearthSource.stopCalls).toHaveLength(0);

      vi.advanceTimersByTime(450);
      expect(hearthSource.stopCalls).toHaveLength(1);
      expect(hearthSource.disconnectCount).toBe(1);

      const postStopSources = ctx.bufferSources.length;
      const postStopOscs = ctx.oscillators.length;
      vi.advanceTimersByTime(8000);
      expect(ctx.bufferSources).toHaveLength(postStopSources);
      expect(ctx.oscillators).toHaveLength(postStopOscs);
    });

    it("immediately silences rain and fireplace loops and cancels plink/crackle timers on document.hidden and setMuted(true), resuming cleanly when active again", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const rainGain = getRainGain(ctx);
      const fireplaceGain = getFireplaceGain(ctx);

      engine.updateRain(0.85);
      engine.updateFireplace(0.8);

      const activeBeforeHide = ctx.bufferSources.filter((src) => src.loop);
      expect(activeBeforeHide).toHaveLength(2);
      expect(rainGain.gain.value).toBeGreaterThan(0);
      expect(fireplaceGain.gain.value).toBeGreaterThan(0);

      fakeDocument.setVisibility(true);

      expect(rainGain.gain.value).toBe(0);
      expect(fireplaceGain.gain.value).toBe(0);
      for (const src of activeBeforeHide) {
        expect(src.stopCalls).toHaveLength(1);
        expect(src.disconnectCount).toBe(1);
      }
      expect(ctx.state).toBe("suspended");

      const hiddenNodeCount = ctx.totalCreatedNodes();
      engine.updateRain(0.95);
      engine.updateFireplace(0.9);
      vi.advanceTimersByTime(10000);
      expect(ctx.totalCreatedNodes()).toBe(hiddenNodeCount);

      fakeDocument.setVisibility(false);
      expect(ctx.state).toBe("running");
      expect(rainGain.gain.value).toBeGreaterThan(0);
      expect(fireplaceGain.gain.value).toBeGreaterThan(0);
      const activeAfterShow = ctx.bufferSources.filter(
        (src) => src.loop && src.stopCalls.length === 0,
      );
      expect(activeAfterShow).toHaveLength(2);

      engine.setMuted(true);
      expect(rainGain.gain.value).toBe(0);
      expect(fireplaceGain.gain.value).toBe(0);
      for (const src of activeAfterShow) {
        expect(src.stopCalls).toHaveLength(1);
        expect(src.disconnectCount).toBe(1);
      }
      expect(ctx.state).toBe("suspended");

      const mutedNodeCount = ctx.totalCreatedNodes();
      engine.updateRain(0.75);
      engine.updateFireplace(0.7);
      vi.advanceTimersByTime(10000);
      expect(ctx.totalCreatedNodes()).toBe(mutedNodeCount);

      engine.setMuted(false);
      expect(ctx.state).toBe("running");
      expect(rainGain.gain.value).toBeGreaterThan(0);
      expect(fireplaceGain.gain.value).toBeGreaterThan(0);
      const activeAfterUnmute = ctx.bufferSources.filter(
        (src) => src.loop && src.stopCalls.length === 0,
      );
      expect(activeAfterUnmute).toHaveLength(2);
    });
  });

  describe("sound triggers", () => {
    const triggers: ReadonlyArray<{
      readonly name: string;
      readonly invoke: (engine: OfficeSoundEngine) => void;
      readonly minOscillators: number;
      readonly minBufferSources: number;
      readonly expectsReverb: boolean;
    }> = [
      {
        name: "playFootstep(wood)",
        invoke: (engine) => engine.playFootstep("wood"),
        minOscillators: 1,
        minBufferSources: 2,
        expectsReverb: false,
      },
      {
        name: "playFootstep(stone)",
        invoke: (engine) => engine.playFootstep("stone"),
        minOscillators: 1,
        minBufferSources: 2,
        expectsReverb: true,
      },
      {
        name: "playSitSound",
        invoke: (engine) => engine.playSitSound(),
        minOscillators: 2,
        minBufferSources: 2,
        expectsReverb: true,
      },
      {
        name: "playStandSound",
        invoke: (engine) => engine.playStandSound(),
        minOscillators: 1,
        minBufferSources: 2,
        expectsReverb: true,
      },
      {
        name: "playKeyClick(key)",
        invoke: (engine) => engine.playKeyClick(0.85, "key"),
        minOscillators: 1,
        minBufferSources: 2,
        expectsReverb: false,
      },
      {
        name: "playKeyClick(space)",
        invoke: (engine) => engine.playKeyClick(0.9, "space"),
        minOscillators: 1,
        minBufferSources: 2,
        expectsReverb: false,
      },
      {
        name: "playKeyClick(enter)",
        invoke: (engine) => engine.playKeyClick(0.9, "enter"),
        minOscillators: 1,
        minBufferSources: 2,
        expectsReverb: false,
      },
      {
        name: "playKeyClick(mouse)",
        invoke: (engine) => engine.playKeyClick(0.9, "mouse"),
        minOscillators: 1,
        minBufferSources: 2,
        expectsReverb: false,
      },
      {
        name: "playUserTypeSound",
        invoke: (engine) => engine.playUserTypeSound(0.9),
        minOscillators: 2,
        minBufferSources: 1,
        expectsReverb: true,
      },
      {
        name: "playShoutPop",
        invoke: (engine) => engine.playShoutPop(),
        minOscillators: 2,
        minBufferSources: 1,
        expectsReverb: true,
      },
      {
        name: "playTeleportSound",
        invoke: (engine) => engine.playTeleportSound(),
        minOscillators: 5,
        minBufferSources: 1,
        expectsReverb: true,
      },
      {
        name: "playErrorSparkSound",
        invoke: (engine) => engine.playErrorSparkSound(0.75),
        minOscillators: 2,
        minBufferSources: 5,
        expectsReverb: true,
      },
      {
        name: "playSlotSpinStart",
        invoke: (engine) => engine.playSlotSpinStart(),
        minOscillators: 8,
        minBufferSources: 7,
        expectsReverb: true,
      },
      {
        name: "playSlotTick",
        invoke: (engine) => engine.playSlotTick(3),
        minOscillators: 2,
        minBufferSources: 1,
        expectsReverb: true,
      },
      {
        name: "playSlotJackpot",
        invoke: (engine) => engine.playSlotJackpot(),
        minOscillators: 20,
        minBufferSources: 8,
        expectsReverb: true,
      },
      {
        name: "playSlotWin",
        invoke: (engine) => engine.playSlotWin(),
        minOscillators: 6,
        minBufferSources: 3,
        expectsReverb: true,
      },
      {
        name: "playSlotLose",
        invoke: (engine) => engine.playSlotLose(),
        minOscillators: 4,
        minBufferSources: 2,
        expectsReverb: true,
      },
      {
        name: "playEspressoSteam",
        invoke: (engine) => engine.playEspressoSteam(),
        minOscillators: 6,
        minBufferSources: 1,
        expectsReverb: true,
      },
      {
        name: "playPaperRustle",
        invoke: (engine) => engine.playPaperRustle(),
        minOscillators: 2,
        minBufferSources: 4,
        expectsReverb: true,
      },
      {
        name: "playBookFlip",
        invoke: (engine) => engine.playBookFlip(),
        minOscillators: 0,
        minBufferSources: 8,
        expectsReverb: true,
      },
      {
        name: "playPlantRustle",
        invoke: (engine) => engine.playPlantRustle(),
        minOscillators: 0,
        minBufferSources: 4,
        expectsReverb: true,
      },
      {
        name: "playLampSwitch(on)",
        invoke: (engine) => engine.playLampSwitch(true),
        minOscillators: 3,
        minBufferSources: 2,
        expectsReverb: true,
      },
      {
        name: "playLampSwitch(off)",
        invoke: (engine) => engine.playLampSwitch(false),
        minOscillators: 2,
        minBufferSources: 2,
        expectsReverb: true,
      },
      {
        name: "playWhiteboardDraw",
        invoke: (engine) => engine.playWhiteboardDraw(),
        minOscillators: 1,
        minBufferSources: 3,
        expectsReverb: true,
      },
      {
        name: "playArcadeCoin",
        invoke: (engine) => engine.playArcadeCoin(),
        minOscillators: 7,
        minBufferSources: 1,
        expectsReverb: true,
      },
      {
        name: "playVinylToggle(true)",
        invoke: (engine) => engine.playVinylToggle(true),
        minOscillators: 10,
        minBufferSources: 6,
        expectsReverb: true,
      },
      {
        name: "playVinylToggle(false)",
        invoke: (engine) => engine.playVinylToggle(false),
        minOscillators: 2,
        minBufferSources: 1,
        expectsReverb: true,
      },
      {
        name: "playPingPongRally",
        invoke: (engine) => engine.playPingPongRally(),
        minOscillators: 10,
        minBufferSources: 5,
        expectsReverb: true,
      },
      {
        name: "playAquariumFeed",
        invoke: (engine) => engine.playAquariumFeed(),
        minOscillators: 5,
        minBufferSources: 4,
        expectsReverb: true,
      },
      {
        name: "playFireplaceToggle(true)",
        invoke: (engine) => engine.playFireplaceToggle(true),
        minOscillators: 3,
        minBufferSources: 5,
        expectsReverb: true,
      },
      {
        name: "playFireplaceToggle(false)",
        invoke: (engine) => engine.playFireplaceToggle(false),
        minOscillators: 1,
        minBufferSources: 4,
        expectsReverb: true,
      },
      {
        name: "playChessMove",
        invoke: (engine) => engine.playChessMove(),
        minOscillators: 4,
        minBufferSources: 3,
        expectsReverb: true,
      },
      {
        name: "playVendingDispense",
        invoke: (engine) => engine.playVendingDispense(),
        minOscillators: 7,
        minBufferSources: 3,
        expectsReverb: true,
      },
      {
        name: "playSynthChord(0)",
        invoke: (engine) => engine.playSynthChord(0),
        minOscillators: 10,
        minBufferSources: 0,
        expectsReverb: true,
      },
    ];

    for (const trigger of triggers) {
      it(`creates valid finite Web Audio graphs routed through master bus for ${trigger.name}`, () => {
        const engine = new OfficeSoundEngine();
        engine.unlock();
        const ctx = getUnlockedContext();
        const masterGain = getMasterGain(ctx);
        const reverbSend = getReverbSendFilter(ctx);

        const baseOscillators = ctx.oscillators.length;
        const baseBufferSources = ctx.bufferSources.length;
        const baseFilters = ctx.biquadFilters.length;
        const baseGains = ctx.gains.length;

        trigger.invoke(engine);

        const newOscillators = ctx.oscillators.slice(baseOscillators);
        const newBufferSources = ctx.bufferSources.slice(baseBufferSources);
        const newFilters = ctx.biquadFilters.slice(baseFilters);
        const newGains = ctx.gains.slice(baseGains);

        expect(newOscillators.length).toBeGreaterThanOrEqual(trigger.minOscillators);
        expect(newBufferSources.length).toBeGreaterThanOrEqual(trigger.minBufferSources);

        for (const osc of newOscillators) {
          expect(osc.startCalls).toHaveLength(1);
          expect(osc.stopCalls).toHaveLength(1);
          const startAt = osc.startCalls[0] ?? 0;
          const stopAt = osc.stopCalls[0] ?? 0;
          expect(stopAt).toBeGreaterThan(startAt);
          expect(reachesTarget(osc, masterGain)).toBe(true);
          expect(reachesTarget(osc, ctx.destination)).toBe(true);
          assertAllParamsValid(osc.frequency);
        }

        for (const src of newBufferSources) {
          expect(ctx.buffers).toContain(src.buffer);
          expect(src.startCalls).toHaveLength(1);
          const call = src.startCalls[0];
          if (!call || !src.buffer) {
            throw new Error("Expected started BufferSourceNode with buffer");
          }
          expect(call.when).toBeGreaterThanOrEqual(0);
          expect(call.offset).toBeGreaterThanOrEqual(0);
          if (!src.loop) {
            expect(call.duration).toBeDefined();
            expect(call.duration ?? 0).toBeGreaterThan(0);
            expect(call.offset + (call.duration ?? 0)).toBeLessThanOrEqual(
              src.buffer.duration + 1e-9,
            );
          }
          expect(reachesTarget(src, masterGain)).toBe(true);
          expect(reachesTarget(src, ctx.destination)).toBe(true);
        }

        for (const filter of newFilters) {
          expect(reachesTarget(filter, masterGain)).toBe(true);
          assertAllParamsValid(filter.frequency);
          assertAllParamsValid(filter.Q);
        }

        for (const gain of newGains) {
          expect(reachesTarget(gain, masterGain)).toBe(true);
          assertAllParamsValid(gain.gain);
        }

        const touchedReverb =
          newGains.some((g) => g.connections.includes(reverbSend)) ||
          newFilters.some((f) => f.connections.includes(reverbSend));
        expect(touchedReverb).toBe(trigger.expectsReverb);
      });
    }

    it("nudges playSlotTick pitch upward cleanly with step and clamps extreme or non-finite steps", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.playSlotTick(0);
      const firstOsc = ctx.oscillators[0];
      engine.playSlotTick(8);
      const secondOsc = ctx.oscillators[2];
      engine.playSlotTick(18);
      const thirdOsc = ctx.oscillators[4];

      if (!firstOsc || !secondOsc || !thirdOsc) {
        throw new Error("Expected slot tick oscillators");
      }
      const f0 = firstOsc.frequency.events[0];
      const f1 = secondOsc.frequency.events[0];
      const f2 = thirdOsc.frequency.events[0];
      if (
        !f0 ||
        f0.kind !== "setValueAtTime" ||
        !f1 ||
        f1.kind !== "setValueAtTime" ||
        !f2 ||
        f2.kind !== "setValueAtTime"
      ) {
        throw new Error("Expected setValueAtTime frequency events");
      }
      expect(f1.value).toBeGreaterThan(f0.value);
      expect(f2.value).toBeGreaterThan(f1.value);

      engine.playSlotTick(Number.NaN);
      engine.playSlotTick(999);
      for (const osc of ctx.oscillators) {
        assertAllParamsValid(osc.frequency);
      }
    });

    it("keeps playSlotLose warm and descending without harsh sawtooth or square oscillators", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.playSlotLose();

      expect(ctx.oscillators.length).toBeGreaterThanOrEqual(4);
      for (const osc of ctx.oscillators) {
        expect(osc.type).not.toBe("sawtooth");
        expect(osc.type).not.toBe("square");
      }
      const firstNote = ctx.oscillators[0]?.frequency.events[0];
      const secondNote = ctx.oscillators[2]?.frequency.events[0];
      if (
        !firstNote ||
        firstNote.kind !== "setValueAtTime" ||
        !secondNote ||
        secondNote.kind !== "setValueAtTime"
      ) {
        throw new Error("Expected marimba note events");
      }
      expect(secondNote.value).toBeLessThan(firstNote.value);
    });

    it("keeps playErrorSparkSound delicate with triangle hum and soft micro-crackles instead of sawtooth or square blasts", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const baseGains = ctx.gains.length;

      engine.playErrorSparkSound(1);

      expect(ctx.oscillators).toHaveLength(2);
      for (const osc of ctx.oscillators) {
        expect(osc.type).toBe("triangle");
      }
      for (const gain of ctx.gains.slice(baseGains)) {
        const peakEvent = gain.gain.events.find(
          (event) => event.kind === "linearRampToValueAtTime",
        );
        if (peakEvent && peakEvent.kind === "linearRampToValueAtTime") {
          expect(peakEvent.value).toBeLessThanOrEqual(0.025);
        }
      }
    });

    it("differentiates lamp ON brighter double-click from lamp OFF warmer lower click", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.playLampSwitch(true);
      const onOscCount = ctx.oscillators.length;
      const onMaxFreq = Math.max(...ctx.oscillators.map((o) => o.frequency.events[0]?.kind === "setValueAtTime" ? o.frequency.events[0].value : 0));

      engine.playLampSwitch(false);
      const offOscs = ctx.oscillators.slice(onOscCount);
      const offMaxFreq = Math.max(...offOscs.map((o) => o.frequency.events[0]?.kind === "setValueAtTime" ? o.frequency.events[0].value : 0));

      expect(onMaxFreq).toBeGreaterThan(offMaxFreq);
    });

    it("schedules 5 alternating high-Q paddle and tabletop ping-pong hits spaced near 190ms", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const baseFilters = ctx.biquadFilters.length;

      engine.playPingPongRally();

      const hitFilters = ctx.biquadFilters.slice(baseFilters);
      expect(hitFilters).toHaveLength(5);
      for (const filter of hitFilters) {
        expect(filter.type).toBe("bandpass");
        expect(filter.Q.value).toBeGreaterThanOrEqual(4.5);
      }

      const noiseStartTimes = ctx.bufferSources.map((src) => src.startCalls[0]?.when ?? 0);
      expect(noiseStartTimes).toHaveLength(5);
      for (let i = 1; i < noiseStartTimes.length; i += 1) {
        const delta = (noiseStartTimes[i] ?? 0) - (noiseStartTimes[i - 1] ?? 0);
        expect(delta).toBeGreaterThan(0.16);
        expect(delta).toBeLessThan(0.22);
      }
    });

    it("emits a surface splash followed by 5 ascending underwater bubble sine sweeps from 320Hz to 980Hz", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.playAquariumFeed();

      expect(ctx.oscillators).toHaveLength(5);
      let prevStartFreq = 0;
      let prevEndFreq = 0;
      for (const osc of ctx.oscillators) {
        expect(osc.type).toBe("sine");
        const startEvent = osc.frequency.events[0];
        const endEvent = osc.frequency.events[1];
        if (
          !startEvent ||
          startEvent.kind !== "setValueAtTime" ||
          !endEvent ||
          endEvent.kind !== "exponentialRampToValueAtTime"
        ) {
          throw new Error("Expected ascending sine bubble sweep events");
        }
        expect(endEvent.value).toBeGreaterThan(startEvent.value);
        expect(startEvent.value).toBeGreaterThan(prevStartFreq);
        expect(endEvent.value).toBeGreaterThan(prevEndFreq);
        prevStartFreq = startEvent.value;
        prevEndFreq = endEvent.value;
      }
      const firstStart = ctx.oscillators[0]?.frequency.events[0];
      const lastEnd = ctx.oscillators[4]?.frequency.events[1];
      if (
        !firstStart ||
        firstStart.kind !== "setValueAtTime" ||
        !lastEnd ||
        lastEnd.kind !== "exponentialRampToValueAtTime"
      ) {
        throw new Error("Expected bubble boundary frequencies");
      }
      expect(firstStart.value).toBe(320);
      expect(lastEnd.value).toBe(980);
    });

    it("differentiates playFireplaceToggle(true) ignition spark+whoosh+pop from playFireplaceToggle(false) dying ember sizzle", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.playFireplaceToggle(true);
      const litOscCount = ctx.oscillators.length;
      const litNoiseCount = ctx.bufferSources.length;

      engine.playFireplaceToggle(false);
      const offOscCount = ctx.oscillators.length - litOscCount;
      const offNoiseCount = ctx.bufferSources.length - litNoiseCount;

      expect(litOscCount).toBeGreaterThan(offOscCount);
      expect(litNoiseCount).toBeGreaterThan(offNoiseCount);
    });

    it("sequences playChessMove pickup lift before weighted double-body placement and settle tap", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.playChessMove();

      const startTimes = ctx.oscillators.map((osc) => osc.startCalls[0] ?? 0);
      expect(startTimes).toHaveLength(4);
      expect(startTimes[0]).toBe(0);
      expect(startTimes[1]).toBeCloseTo(0.068, 4);
      expect(startTimes[2]).toBeCloseTo(0.068, 4);
      expect(startTimes[3]).toBeCloseTo(0.094, 4);
    });

    it("stages playVendingDispense across servo hum, spiral release, and aluminum can drop-bounce", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.playVendingDispense();

      const oscStarts = ctx.oscillators.map((osc) => osc.startCalls[0] ?? 0);
      expect(oscStarts).toHaveLength(7);
      expect(Math.min(...oscStarts)).toBe(0);
      expect(oscStarts.some((t) => Math.abs(t - 0.21) < 0.01)).toBe(true);
      expect(oscStarts.some((t) => Math.abs(t - 0.34) < 0.01)).toBe(true);
      expect(oscStarts.some((t) => Math.abs(t - 0.455) < 0.01)).toBe(true);
    });

    it("rotates playSynthChord across 4 distinct dreamy jazz/lo-fi voicings with detuned warm oscillators and wraps cleanly", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const reverbSend = getReverbSendFilter(ctx);

      const rootFreqs: number[] = [];
      for (let step = 0; step < 5; step += 1) {
        const startIdx = ctx.oscillators.length;
        const baseFilters = ctx.biquadFilters.length;
        const baseGains = ctx.gains.length;
        engine.playSynthChord(step);
        const chordOscs = ctx.oscillators.slice(startIdx);
        const chordFilters = ctx.biquadFilters.slice(baseFilters);
        const chordGains = ctx.gains.slice(baseGains);

        expect(chordOscs).toHaveLength(10);
        for (const osc of chordOscs) {
          expect(osc.type === "triangle" || osc.type === "sine").toBe(true);
        }
        const synthBus = chordFilters[0];
        if (!synthBus) {
          throw new Error("Expected synth lowpass bus");
        }
        expect(synthBus.type).toBe("lowpass");
        expect(synthBus.connections).toContain(reverbSend);
        expect(chordGains.some((g) => g.connections.includes(reverbSend))).toBe(true);

        const firstEvent = chordOscs[0]?.frequency.events[0];
        if (!firstEvent || firstEvent.kind !== "setValueAtTime") {
          throw new Error("Expected synth root frequency event");
        }
        rootFreqs.push(firstEvent.value);
      }

      const uniqueFour = new Set(rootFreqs.slice(0, 4).map((f) => Math.round(f)));
      expect(uniqueFour.size).toBe(4);
      expect(rootFreqs[4]).toBeCloseTo(rootFreqs[0] ?? 0, 5);

      const beforeEdge = ctx.oscillators.length;
      engine.playSynthChord(-1);
      engine.playSynthChord(Number.NaN);
      expect(ctx.oscillators.length).toBe(beforeEdge + 20);
      for (const osc of ctx.oscillators.slice(beforeEdge)) {
        assertAllParamsValid(osc.frequency);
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

  describe("dispose", () => {
    it("removes the visibilitychange listener, stops traffic, murmur, and vinyl, and closes AudioContext", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      expect(fakeDocument.listenerCount("visibilitychange")).toBe(1);

      engine.updateTraffic(8, 1.5);
      engine.updateOfficeMurmur(4, 3);
      engine.playVinylToggle(true);
      engine.updateRain(0.75);
      engine.updateFireplace(0.7);

      const loopingSources = ctx.bufferSources.filter((src) => src.loop);
      const trafficOscs = ctx.oscillators.slice(0, 2);
      expect(loopingSources).toHaveLength(5);
      expect(trafficOscs).toHaveLength(2);

      engine.dispose();

      expect(fakeDocument.listenerCount("visibilitychange")).toBe(0);
      for (const src of loopingSources) {
        expect(src.stopCalls).toHaveLength(1);
        expect(src.disconnectCount).toBe(1);
      }
      for (const osc of trafficOscs) {
        expect(osc.stopCalls).toHaveLength(1);
        expect(osc.disconnectCount).toBe(1);
      }
      expect(ctx.closeCalls).toBe(1);
      expect(ctx.state).toBe("closed");

      const disposedNodeCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(10000);
      expect(ctx.totalCreatedNodes()).toBe(disposedNodeCount);

      fakeDocument.setVisibility(true);
      fakeDocument.setVisibility(false);
      expect(ctx.suspendCalls).toBe(0);
      expect(ctx.resumeCalls).toBe(0);
    });

    it("plays soft daytime park bed and warm lowpass-filtered songbirds, stops birds on rain/hide/mute, and keeps softly muted night crickets", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);
      const parkFilter = getParkFilter(ctx);
      const parkGain = getParkGain(ctx);

      const baseFilters = ctx.biquadFilters.length;
      const baseGains = ctx.gains.length;
      engine.updateNature(1, 0, 1.5);
      expect(ctx.bufferSources).toHaveLength(1);
      expect(parkFilter.type).toBe("bandpass");
      expect(parkFilter.frequency.value).toBeGreaterThanOrEqual(280);
      expect(parkFilter.frequency.value).toBeLessThanOrEqual(650);
      expect(parkGain.gain.value).toBeGreaterThan(0);
      expect(parkGain.gain.value).toBeLessThanOrEqual(0.018);

      vi.advanceTimersByTime(18000);
      expect(ctx.bufferSources).toHaveLength(1);
      expect(ctx.oscillators.length).toBeGreaterThanOrEqual(2);

      const birdFilters = ctx.biquadFilters.slice(baseFilters);
      expect(birdFilters.length).toBeGreaterThanOrEqual(1);
      for (const bus of birdFilters) {
        expect(bus.type).toBe("lowpass");
        expect(bus.frequency.value).toBe(2700);
        expect(bus.Q.value).toBeCloseTo(0.65, 6);
        expect(reachesTarget(bus, masterGain)).toBe(true);
        expect(reachesTarget(bus, reverbSend)).toBe(true);
      }

      for (const osc of ctx.oscillators) {
        expect(osc.type).toBe("sine");
        expect(reachesTarget(osc, masterGain)).toBe(true);
        expect(reachesTarget(osc, reverbSend)).toBe(true);
        assertAllParamsValid(osc.frequency);
        for (const ev of osc.frequency.events) {
          if (ev.kind === "setValueAtTime" || ev.kind === "exponentialRampToValueAtTime") {
            expect(ev.value).toBeGreaterThanOrEqual(1350);
            expect(ev.value).toBeLessThanOrEqual(2350);
          }
        }
      }

      for (const birdGain of ctx.gains.slice(baseGains)) {
        const peakEvent = birdGain.gain.events.find(
          (event) => event.kind === "linearRampToValueAtTime",
        );
        if (peakEvent && peakEvent.kind === "linearRampToValueAtTime") {
          expect(peakEvent.value).toBeLessThanOrEqual(0.0085 + 1e-9);
        }
        assertAllParamsValid(birdGain.gain);
      }

      engine.updateNature(1, 0.4, 1.0);
      const afterRainOscs = ctx.oscillators.length;
      vi.advanceTimersByTime(15000);
      expect(ctx.oscillators).toHaveLength(afterRainOscs);

      engine.updateNature(1, 0, 1.5);
      fakeDocument.setVisibility(true);
      const afterHideOscs = ctx.oscillators.length;
      vi.advanceTimersByTime(15000);
      expect(ctx.oscillators).toHaveLength(afterHideOscs);
      fakeDocument.setVisibility(false);

      engine.updateNature(0, 0, 6.0);
      vi.advanceTimersByTime(500);
      const activeParkLoopsAtNight = ctx.bufferSources.filter(
        (src) => src.loop && src.stopCalls.length === 0,
      );
      expect(activeParkLoopsAtNight).toHaveLength(0);
      const beforeFarNightOscs = ctx.oscillators.length;
      vi.advanceTimersByTime(15000);
      expect(ctx.oscillators).toHaveLength(beforeFarNightOscs);

      const gainsBeforeCrickets = ctx.gains.length;
      const oscsBeforeCrickets = ctx.oscillators.length;
      const buffersBeforeCrickets = ctx.bufferSources.length;
      engine.updateNature(0, 0, 1.5);
      expect(ctx.bufferSources).toHaveLength(buffersBeforeCrickets);
      vi.advanceTimersByTime(15000);
      expect(ctx.oscillators.length).toBeGreaterThan(oscsBeforeCrickets);
      for (const cricketGain of ctx.gains.slice(gainsBeforeCrickets)) {
        const peakEvent = cricketGain.gain.events.find(
          (event) => event.kind === "linearRampToValueAtTime",
        );
        if (peakEvent && peakEvent.kind === "linearRampToValueAtTime") {
          expect(peakEvent.value).toBeLessThanOrEqual(0.004 + 1e-9);
        }
      }

      const beforeSip = ctx.oscillators.length;
      engine.playDrinkSip("soda");
      engine.playDrinkSip("coffee");
      engine.playQteHit(3);
      engine.playQteMiss();
      expect(ctx.oscillators.length).toBeGreaterThan(beforeSip + 4);

      engine.setMuted(true);
      const afterMuteOscs = ctx.oscillators.length;
      vi.advanceTimersByTime(15000);
      expect(ctx.oscillators.length).toBe(afterMuteOscs);
      engine.dispose();
    });
  });

  describe("daytime park ambience and nighttime crickets", () => {
    it("plays gentle alternating stereo AM-paired nighttime crickets below dayFactor 0.35, scaling from outdoors to indoor windows and silencing deep indoors or in rain", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);

      engine.updateNature(0.35, 0, 0);
      vi.advanceTimersByTime(12000);
      expect(ctx.oscillators).toHaveLength(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateNature(0, 0, 0);
      const firstChirpTime = (() => {
        for (let elapsed = 0; elapsed < 6000; elapsed += 100) {
          vi.advanceTimersByTime(100);
          if (ctx.oscillators.length > 0) {
            return elapsed + 100;
          }
        }
        return -1;
      })();
      expect(firstChirpTime).toBeGreaterThanOrEqual(2200);
      expect(firstChirpTime).toBeLessThanOrEqual(4800);

      const firstChirpOscs = [...ctx.oscillators];
      expect(firstChirpOscs.length === 6 || firstChirpOscs.length === 8).toBe(true);
      expect(ctx.panners).toHaveLength(1);
      const firstPan = ctx.panners[0];
      if (!firstPan) {
        throw new Error("Expected StereoPannerNode for outdoor cricket");
      }
      expect(Math.abs(firstPan.pan.value)).toBeGreaterThanOrEqual(0.18);
      expect(Math.abs(firstPan.pan.value)).toBeLessThanOrEqual(0.6);

      for (const osc of firstChirpOscs) {
        expect(osc.type).toBe("sine");
        expect(reachesTarget(osc, masterGain)).toBe(true);
        expect(reachesTarget(osc, reverbSend)).toBe(true);
        assertAllParamsValid(osc.frequency);
        for (const ev of osc.frequency.events) {
          if (ev.kind === "setValueAtTime" || ev.kind === "exponentialRampToValueAtTime") {
            expect(ev.value).toBeGreaterThanOrEqual(3950);
            expect(ev.value).toBeLessThanOrEqual(4450);
          }
        }
        const startTime = osc.startCalls[0] ?? 0;
        const stopTime = osc.stopCalls[0] ?? 0;
        const duration = stopTime - startTime - 0.004;
        expect(duration).toBeGreaterThanOrEqual(0.0279);
        expect(duration).toBeLessThanOrEqual(0.0421);
      }

      const outdoorGains = ctx.gains.slice(14);
      const outdoorCombinedPeaks: number[] = [];
      for (let i = 0; i + 1 < outdoorGains.length; i += 2) {
        const gA = outdoorGains[i];
        const gB = outdoorGains[i + 1];
        if (!gA || !gB) continue;
        assertAllParamsValid(gA.gain);
        assertAllParamsValid(gB.gain);
        const peakA = gA.gain.events.find((e) => e.kind === "linearRampToValueAtTime");
        const peakB = gB.gain.events.find((e) => e.kind === "linearRampToValueAtTime");
        if (
          peakA &&
          peakB &&
          peakA.kind === "linearRampToValueAtTime" &&
          peakB.kind === "linearRampToValueAtTime"
        ) {
          outdoorCombinedPeaks.push(peakA.value + peakB.value);
        }
      }
      expect(outdoorCombinedPeaks.length).toBeGreaterThanOrEqual(3);
      const maxOutdoorPulse = Math.max(...outdoorCombinedPeaks);
      expect(maxOutdoorPulse).toBeGreaterThanOrEqual(0.008);
      expect(maxOutdoorPulse).toBeLessThanOrEqual(0.014);

      vi.advanceTimersByTime(5000);
      expect(ctx.panners.length).toBeGreaterThanOrEqual(2);
      const secondPan = ctx.panners[1];
      if (!secondPan) {
        throw new Error("Expected second alternating cricket StereoPannerNode");
      }
      expect(Math.sign(firstPan.pan.value)).toBe(-Math.sign(secondPan.pan.value));

      const gainsBeforeDusk = ctx.gains.length;
      engine.updateNature(0.25, 0, 0);
      vi.advanceTimersByTime(5200);
      const duskGains = ctx.gains.slice(gainsBeforeDusk);
      expect(duskGains.length).toBeGreaterThanOrEqual(6);
      const duskPeakA = duskGains[0]?.gain.events.find((e) => e.kind === "linearRampToValueAtTime");
      const duskPeakB = duskGains[1]?.gain.events.find((e) => e.kind === "linearRampToValueAtTime");
      expect(duskPeakA?.kind).toBe("linearRampToValueAtTime");
      expect(duskPeakB?.kind).toBe("linearRampToValueAtTime");
      if (
        duskPeakA &&
        duskPeakB &&
        duskPeakA.kind === "linearRampToValueAtTime" &&
        duskPeakB.kind === "linearRampToValueAtTime"
      ) {
        expect(duskPeakA.value + duskPeakB.value).toBeLessThan(maxOutdoorPulse * 0.5);
      }

      const gainsBeforeWindow = ctx.gains.length;
      engine.updateNature(0, 0, 1.5);
      vi.advanceTimersByTime(5200);
      const windowGains = ctx.gains.slice(gainsBeforeWindow);
      const windowCombinedPeaks: number[] = [];
      for (let i = 0; i + 1 < windowGains.length; i += 2) {
        const peakA = windowGains[i]?.gain.events.find((e) => e.kind === "linearRampToValueAtTime");
        const peakB = windowGains[i + 1]?.gain.events.find(
          (e) => e.kind === "linearRampToValueAtTime",
        );
        if (
          peakA &&
          peakB &&
          peakA.kind === "linearRampToValueAtTime" &&
          peakB.kind === "linearRampToValueAtTime"
        ) {
          windowCombinedPeaks.push(peakA.value + peakB.value);
        }
      }
      expect(windowCombinedPeaks.length).toBeGreaterThanOrEqual(3);
      const maxWindowPulse = Math.max(...windowCombinedPeaks);
      expect(maxWindowPulse).toBeGreaterThanOrEqual(0.0018);
      expect(maxWindowPulse).toBeLessThanOrEqual(0.0042);

      engine.updateNature(0, 0.35, 0);
      const oscsAfterHeavyRain = ctx.oscillators.length;
      vi.advanceTimersByTime(12000);
      expect(ctx.oscillators).toHaveLength(oscsAfterHeavyRain);

      engine.updateNature(0, 0, 5.5);
      const oscsDeepIndoors = ctx.oscillators.length;
      vi.advanceTimersByTime(12000);
      expect(ctx.oscillators).toHaveLength(oscsDeepIndoors);

      engine.dispose();
    });

    it("runs warm 280-650Hz bandpass daytime park life bed outdoors, attenuates smoothly indoors, skips redundant param updates, and cleans up on night/indoors/hide/mute/dispose", () => {
      const engine = new OfficeSoundEngine();
      engine.updateNature(1, 0, 0);
      engine.unlock();
      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);
      const parkFilter = getParkFilter(ctx);
      const parkGain = getParkGain(ctx);

      expect(parkFilter.type).toBe("bandpass");
      expect(parkFilter.Q.value).toBeCloseTo(0.72, 6);
      expect(reachesTarget(parkFilter, masterGain)).toBe(true);
      expect(reachesTarget(parkFilter, reverbSend)).toBe(true);
      expect(ctx.bufferSources).toHaveLength(1);
      const firstParkSource = ctx.bufferSources[0];
      if (!firstParkSource) {
        throw new Error("Expected looping daytime park buffer source");
      }
      expect(firstParkSource.loop).toBe(true);
      expect(firstParkSource.buffer?.numberOfChannels).toBe(2);

      const outdoorGain = parkGain.gain.value;
      const outdoorFreq = parkFilter.frequency.value;
      expect(outdoorGain).toBeGreaterThan(0.008);
      expect(outdoorGain).toBeLessThanOrEqual(0.018);
      expect(outdoorFreq).toBeGreaterThanOrEqual(280);
      expect(outdoorFreq).toBeLessThanOrEqual(650);

      const gainEventsBeforeSteady = parkGain.gain.events.length;
      const freqEventsBeforeSteady = parkFilter.frequency.events.length;
      for (let i = 0; i < 30; i += 1) {
        ctx.currentTime += 1 / 60;
        engine.updateNature(1, 0, 0);
      }
      expect(parkGain.gain.events).toHaveLength(gainEventsBeforeSteady);
      expect(parkFilter.frequency.events).toHaveLength(freqEventsBeforeSteady);

      ctx.currentTime += 0.2;
      engine.updateNature(1, 0, 1.5);
      const windowGain = parkGain.gain.value;
      expect(windowGain).toBeGreaterThan(0);
      expect(windowGain).toBeLessThan(outdoorGain);
      expect(parkFilter.frequency.value).toBeGreaterThanOrEqual(280);
      expect(parkFilter.frequency.value).toBeLessThan(outdoorFreq);

      ctx.currentTime += 0.2;
      engine.updateNature(1, 0, 5.5);
      expect(parkGain.gain.value).toBe(0);
      vi.advanceTimersByTime(500);
      expect(firstParkSource.stopCalls).toHaveLength(1);
      expect(firstParkSource.disconnectCount).toBe(1);

      ctx.currentTime += 0.2;
      engine.updateNature(1, 0, 0);
      expect(ctx.bufferSources).toHaveLength(2);
      const secondParkSource = ctx.bufferSources[1];
      if (!secondParkSource) {
        throw new Error("Expected restarted daytime park buffer source");
      }

      ctx.currentTime += 0.2;
      engine.updateNature(0.25, 0, 0);
      expect(parkGain.gain.value).toBe(0);
      vi.advanceTimersByTime(500);
      expect(secondParkSource.stopCalls).toHaveLength(1);
      expect(secondParkSource.disconnectCount).toBe(1);

      ctx.currentTime += 0.2;
      engine.updateNature(1, 0, 0);
      const thirdParkSource = ctx.bufferSources[2];
      if (!thirdParkSource) {
        throw new Error("Expected third park buffer source");
      }
      fakeDocument.setVisibility(true);
      expect(parkGain.gain.value).toBe(0);
      expect(thirdParkSource.stopCalls).toHaveLength(1);
      expect(thirdParkSource.disconnectCount).toBe(1);

      fakeDocument.setVisibility(false);
      expect(ctx.bufferSources).toHaveLength(4);
      const fourthParkSource = ctx.bufferSources[3];
      if (!fourthParkSource) {
        throw new Error("Expected resumed park source after visibility restore");
      }
      expect(parkGain.gain.value).toBeGreaterThan(0);

      engine.setMuted(true);
      expect(parkGain.gain.value).toBe(0);
      expect(fourthParkSource.stopCalls).toHaveLength(1);
      expect(fourthParkSource.disconnectCount).toBe(1);

      engine.setMuted(false);
      expect(ctx.bufferSources).toHaveLength(5);
      const fifthParkSource = ctx.bufferSources[4];
      if (!fifthParkSource) {
        throw new Error("Expected resumed park source after unmute");
      }

      engine.dispose();
      expect(fifthParkSource.stopCalls).toHaveLength(1);
      expect(fifthParkSource.disconnectCount).toBe(1);
      const disposedCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(30000);
      expect(ctx.totalCreatedNodes()).toBe(disposedCount);

      assertAllParamsValid(parkGain.gain);
      assertAllParamsValid(parkFilter.frequency);
    });

    it("handles nighttime crickets without createStereoPanner on legacy AudioContext", () => {
      fakeWindow.AudioContext = LegacyFakeAudioContext;
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = LegacyFakeAudioContext.instances[0];
      if (!ctx) {
        throw new Error("Expected LegacyFakeAudioContext instance");
      }
      engine.updateNature(0, 0, 0);
      vi.advanceTimersByTime(6000);
      expect(ctx.oscillators.length).toBeGreaterThanOrEqual(6);
      for (const osc of ctx.oscillators) {
        expect(reachesTarget(osc, ctx.destination)).toBe(true);
      }
      engine.dispose();
    });
  });

  describe("sample-backed ASMR rain, distant thunder, and creamy PBT key clicks", () => {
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

    it("loops rain_asmr.ogg through indoor lowpass cutoff (6200Hz outdoors -> 1750Hz indoors) with no LFO swoosh and hot-swaps from fallback", async () => {
      let resolveRainFetch: ((res: Response) => void) | null = null;
      const rainRaw = new ArrayBuffer(8);
      const mockFetch = vi.fn((input: string | URL | Request) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url.endsWith("/sounds/rain_asmr.ogg")) {
          return new Promise<Response>((resolve) => {
            resolveRainFetch = resolve;
          });
        }
        return Promise.resolve({
          ok: false,
          status: 404,
          arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
        } as Response);
      });
      vi.stubGlobal("fetch", mockFetch);

      let decodedRain: FakeAudioBuffer | null = null;
      vi.spyOn(FakeAudioContext.prototype, "decodeAudioData").mockImplementation(function (
        this: FakeAudioContext,
      ) {
        decodedRain = new FakeAudioBuffer(2, this.sampleRate * 10, this.sampleRate);
        return Promise.resolve(decodedRain);
      });

      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);
      const rainSampleFilter = getRainSampleFilter(ctx);
      const rainGain = getRainGain(ctx);

      engine.updateRain(0.8, 0);
      expect(ctx.bufferSources).toHaveLength(1);
      const fallbackRainSrc = ctx.bufferSources[0];
      if (!fallbackRainSrc) {
        throw new Error("Expected fallback rain source");
      }
      expect(fallbackRainSrc.buffer).toBe(ctx.buffers[3]);

      const triggerResolve = resolveRainFetch as ((res: Response) => void) | null;
      if (!triggerResolve) {
        throw new Error("Expected pending rain_asmr fetch");
      }
      triggerResolve({
        ok: true,
        status: 200,
        arrayBuffer: () => Promise.resolve(rainRaw),
      } as Response);
      await flushMicrotasks();

      expect(fallbackRainSrc.stopCalls).toHaveLength(1);
      expect(fallbackRainSrc.disconnectCount).toBe(1);
      expect(ctx.bufferSources).toHaveLength(2);
      const sampleRainSrc = ctx.bufferSources[1];
      if (!sampleRainSrc || !decodedRain) {
        throw new Error("Expected upgraded sample rain source");
      }
      expect(sampleRainSrc.buffer).toBe(decodedRain);
      expect(sampleRainSrc.loop).toBe(true);
      expect(sampleRainSrc.connections).toContain(rainSampleFilter);
      expect(reachesTarget(sampleRainSrc, masterGain)).toBe(true);
      expect(reachesTarget(sampleRainSrc, reverbSend)).toBe(true);
      expect(ctx.oscillators).toHaveLength(0);
      expect(rainSampleFilter.type).toBe("lowpass");
      expect(rainSampleFilter.frequency.value).toBeCloseTo(6200, 1);
      expect(rainGain.gain.value).toBeGreaterThan(0.045);
      expect(rainGain.gain.value).toBeLessThan(0.09);

      ctx.currentTime = 1.0;
      engine.updateRain(0.8, 1);
      expect(rainSampleFilter.frequency.value).toBeCloseTo(1750, 1);
      expect(ctx.oscillators).toHaveLength(0);
      assertAllParamsValid(rainSampleFilter.frequency);
      assertAllParamsValid(rainGain.gain);

      engine.dispose();
    });

    it("schedules distant rolling thunder above 0.35 (first in 7-14s, then 18-38s), muffles indoors, and stops immediately on mute/hidden/stop/dispose", async () => {
      const { decodedBuffers } = installSampleLoaderMock();
      const engine = new OfficeSoundEngine();
      engine.unlock();
      await flushMicrotasks();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);

      engine.updateRain(0.3, 0.5);
      const sourcesAtLightRain = ctx.bufferSources.length;
      vi.advanceTimersByTime(45000);
      expect(ctx.bufferSources).toHaveLength(sourcesAtLightRain);

      engine.updateRain(0.9, 1);
      const sourcesBeforeThunder = ctx.bufferSources.length;
      vi.advanceTimersByTime(6500);
      expect(ctx.bufferSources).toHaveLength(sourcesBeforeThunder);

      vi.advanceTimersByTime(8000);
      const firstThunder = ctx.bufferSources[sourcesBeforeThunder];
      if (!firstThunder) {
        throw new Error("Expected first distant thunder within 7-14s");
      }
      const thunderBufferSet = new Set([
        decodedBuffers.get("/sounds/thunder_1.ogg"),
        decodedBuffers.get("/sounds/thunder_2.ogg"),
        decodedBuffers.get("/sounds/thunder_3.ogg"),
      ]);
      expect(thunderBufferSet.has(firstThunder.buffer ?? undefined)).toBe(true);
      expect(firstThunder.loop).toBe(false);
      expect(reachesTarget(firstThunder, masterGain)).toBe(true);
      expect(reachesTarget(firstThunder, reverbSend)).toBe(true);

      const thunderFilter = firstThunder.connections[0];
      expect(thunderFilter).toBeInstanceOf(FakeBiquadFilterNode);
      if (thunderFilter instanceof FakeBiquadFilterNode) {
        expect(thunderFilter.type).toBe("lowpass");
        expect(thunderFilter.frequency.value).toBeCloseTo(260, 1);
        const thunderGain = thunderFilter.connections[0];
        expect(thunderGain).toBeInstanceOf(FakeGainNode);
        if (thunderGain instanceof FakeGainNode) {
          expect(thunderGain.gain.value).toBeGreaterThan(0);
          expect(thunderGain.gain.value).toBeLessThanOrEqual(0.16 * 0.9 + 1e-6);
        }
      }

      engine.setMuted(true);
      expect(firstThunder.stopCalls).toHaveLength(1);
      expect(firstThunder.disconnectCount).toBe(1);
      const mutedCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(60000);
      expect(ctx.totalCreatedNodes()).toBe(mutedCount);

      engine.setMuted(false);
      const countAfterUnmute = ctx.bufferSources.length;
      vi.advanceTimersByTime(39000);
      const secondThunder = ctx.bufferSources[countAfterUnmute];
      if (!secondThunder) {
        throw new Error("Expected subsequent distant thunder within 18-38s");
      }
      expect(thunderBufferSet.has(secondThunder.buffer ?? undefined)).toBe(true);
      expect(secondThunder.buffer).not.toBe(firstThunder.buffer);

      fakeDocument.setVisibility(true);
      expect(secondThunder.stopCalls).toHaveLength(1);
      expect(secondThunder.disconnectCount).toBe(1);
      const hiddenCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(60000);
      expect(ctx.totalCreatedNodes()).toBe(hiddenCount);

      fakeDocument.setVisibility(false);
      const countBeforeStop = ctx.bufferSources.length;
      vi.advanceTimersByTime(39000);
      const thirdThunder = ctx.bufferSources[countBeforeStop];
      if (!thirdThunder) {
        throw new Error("Expected thunder after visibility restore");
      }

      engine.updateRain(0);
      expect(thirdThunder.stopCalls).toHaveLength(1);
      expect(thirdThunder.disconnectCount).toBe(1);
      const stoppedCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(60000);
      expect(ctx.totalCreatedNodes()).toBe(stoppedCount);

      engine.updateRain(0.85, 0);
      vi.advanceTimersByTime(14500);
      const fourthThunder = ctx.bufferSources[ctx.bufferSources.length - 1];
      if (!fourthThunder || fourthThunder.loop) {
        throw new Error("Expected thunder before dispose");
      }
      engine.dispose();
      expect(fourthThunder.stopCalls).toHaveLength(1);
      expect(fourthThunder.disconnectCount).toBe(1);
      const disposedCount = ctx.totalCreatedNodes();
      vi.advanceTimersByTime(60000);
      expect(ctx.totalCreatedNodes()).toBe(disposedCount);
    });

    it("plays non-repeating creamy key_1..6.ogg samples with playbackRate and stereo pan jitter, reverb send, burst taming, and thocky fallback", async () => {
      const { decodedBuffers } = installSampleLoaderMock();
      const engine = new OfficeSoundEngine();
      engine.unlock();
      await flushMicrotasks();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);
      const keyBuffers = Array.from({ length: 6 }, (_, i) =>
        decodedBuffers.get(`/sounds/key_${String(i + 1)}.ogg`),
      );
      const keyBufferSet = new Set(keyBuffers);

      const usedBuffers: Array<FakeAudioBuffer | null> = [];
      const burstGains: number[] = [];
      for (let i = 0; i < 8; i += 1) {
        ctx.currentTime = i * 0.03;
        const srcIdx = ctx.bufferSources.length;
        const gainIdx = ctx.gains.length;
        const pannerIdx = ctx.panners.length;
        engine.playKeyClick(1, "key");
        const src = ctx.bufferSources[srcIdx];
        const gain = ctx.gains[gainIdx];
        const panner = ctx.panners[pannerIdx];
        if (!src || !gain || !panner) {
          throw new Error("Expected sample key source, gain, and stereo panner");
        }
        expect(keyBufferSet.has(src.buffer ?? undefined)).toBe(true);
        expect(src.playbackRate.value).toBeGreaterThanOrEqual(0.95);
        expect(src.playbackRate.value).toBeLessThanOrEqual(1.06);
        expect(Math.abs(panner.pan.value)).toBeLessThanOrEqual(0.28 + 1e-6);
        expect(reachesTarget(src, masterGain)).toBe(true);
        expect(reachesTarget(src, reverbSend)).toBe(true);
        expect(gain.gain.value).toBeLessThanOrEqual(0.22 + 1e-6);
        assertAllParamsValid(gain.gain);
        assertAllParamsValid(panner.pan);
        usedBuffers.push(src.buffer);
        burstGains.push(gain.gain.value);
      }

      for (let i = 1; i < usedBuffers.length; i += 1) {
        expect(usedBuffers[i]).not.toBe(usedBuffers[i - 1]);
      }
      expect(burstGains[0] ?? 0).toBeCloseTo(0.22, 4);
      expect(burstGains[burstGains.length - 1] ?? 1).toBeLessThan(burstGains[0] ?? 0);

      ctx.currentTime = 5.0;
      const spaceIdx = ctx.bufferSources.length;
      engine.playKeyClick(0.9, "space");
      const spaceSrc = ctx.bufferSources[spaceIdx];
      expect(spaceSrc?.buffer).toBe(decodedBuffers.get("/sounds/key_6.ogg"));

      engine.setMuted(true);
      const mutedNodes = ctx.totalCreatedNodes();
      engine.playKeyClick(1, "key");
      expect(ctx.totalCreatedNodes()).toBe(mutedNodes);

      engine.setMuted(false);
      fakeDocument.setVisibility(true);
      const hiddenNodes = ctx.totalCreatedNodes();
      engine.playKeyClick(1, "key");
      expect(ctx.totalCreatedNodes()).toBe(hiddenNodes);

      engine.dispose();
    });

    it("plays a soft pentatonic felt-marimba user typing pip distinct from key_*.ogg samples with 28ms burst rate-limiting", async () => {
      const { decodedBuffers } = installSampleLoaderMock();
      const engine = new OfficeSoundEngine();

      engine.playUserTypeSound(1);
      expect(FakeAudioContext.instances).toHaveLength(0);

      engine.unlock();
      await flushMicrotasks();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const reverbSend = getReverbSendFilter(ctx);
      const keyBuffers = new Set(
        Array.from({ length: 6 }, (_, i) =>
          decodedBuffers.get(`/sounds/key_${String(i + 1)}.ogg`),
        ),
      );

      const startOscCount = ctx.oscillators.length;
      const startBufCount = ctx.bufferSources.length;
      const startFilterCount = ctx.biquadFilters.length;
      const startGainCount = ctx.gains.length;

      ctx.currentTime = 0;
      engine.playUserTypeSound(1);

      const firstOscs = ctx.oscillators.slice(startOscCount);
      const firstBufs = ctx.bufferSources.slice(startBufCount);
      const firstFilters = ctx.biquadFilters.slice(startFilterCount);
      const firstGains = ctx.gains.slice(startGainCount);

      expect(firstOscs).toHaveLength(2);
      expect(firstOscs[0]?.type).toBe("sine");
      expect(firstOscs[1]?.type).toBe("triangle");
      expect(firstBufs).toHaveLength(1);
      expect(firstFilters).toHaveLength(1);
      expect(firstFilters[0]?.type).toBe("bandpass");
      expect(firstFilters[0]?.frequency.value).toBe(2800);
      expect(firstFilters[0]?.Q.value).toBeCloseTo(3.2, 6);

      for (const osc of firstOscs) {
        expect(reachesTarget(osc, masterGain)).toBe(true);
        expect(reachesTarget(osc, reverbSend)).toBe(true);
        assertAllParamsValid(osc.frequency);
      }
      const noiseSrc = firstBufs[0];
      if (!noiseSrc) {
        throw new Error("Expected air-felt noise BufferSourceNode");
      }
      expect(keyBuffers.has(noiseSrc.buffer ?? undefined)).toBe(false);
      expect(reachesTarget(noiseSrc, masterGain)).toBe(true);
      expect(reachesTarget(noiseSrc, reverbSend)).toBe(false);

      for (const gain of firstGains) {
        assertAllParamsValid(gain.gain);
      }

      const rateLimitedBaseline = ctx.totalCreatedNodes();
      ctx.currentTime = 0.01;
      engine.playUserTypeSound(1);
      ctx.currentTime = 0.025;
      engine.playUserTypeSound(1);
      expect(ctx.totalCreatedNodes()).toBe(rateLimitedBaseline);

      const sineStartFreqs: number[] = [];
      const firstFreqEvent = firstOscs[0]?.frequency.events[0];
      if (firstFreqEvent && firstFreqEvent.kind === "setValueAtTime") {
        sineStartFreqs.push(firstFreqEvent.value);
      }

      for (let i = 1; i <= 8; i += 1) {
        ctx.currentTime = i * 0.035;
        const oscBefore = ctx.oscillators.length;
        const bufBefore = ctx.bufferSources.length;
        engine.playUserTypeSound(0.8);
        expect(ctx.oscillators.length).toBe(oscBefore + 2);
        expect(ctx.bufferSources.length).toBe(bufBefore + 1);
        const src = ctx.bufferSources[bufBefore];
        expect(keyBuffers.has(src?.buffer ?? undefined)).toBe(false);
        const sineOsc = ctx.oscillators[oscBefore];
        const freqEvent = sineOsc?.frequency.events[0];
        if (!freqEvent || freqEvent.kind !== "setValueAtTime") {
          throw new Error("Expected sine start frequency event");
        }
        expect(freqEvent.value).toBeGreaterThanOrEqual(440 * 0.98 * 1.06 - 0.01);
        expect(freqEvent.value).toBeLessThanOrEqual(659 * 1.02 * 1.06 + 0.01);
        sineStartFreqs.push(freqEvent.value);
      }

      const distinctSteps = new Set(sineStartFreqs.map((f) => Math.round(f / 20)));
      expect(distinctSteps.size).toBeGreaterThanOrEqual(2);

      engine.setMuted(true);
      ctx.currentTime = 1.0;
      const mutedNodes = ctx.totalCreatedNodes();
      engine.playUserTypeSound(1);
      expect(ctx.totalCreatedNodes()).toBe(mutedNodes);

      engine.setMuted(false);
      fakeDocument.setVisibility(true);
      ctx.currentTime = 1.5;
      const hiddenNodes = ctx.totalCreatedNodes();
      engine.playUserTypeSound(1);
      expect(ctx.totalCreatedNodes()).toBe(hiddenNodes);

      fakeDocument.setVisibility(false);
      ctx.currentTime = 2.0;
      const invalidVolNodes = ctx.totalCreatedNodes();
      engine.playUserTypeSound(0);
      engine.playUserTypeSound(-1);
      engine.playUserTypeSound(Number.NaN);
      expect(ctx.totalCreatedNodes()).toBe(invalidVolNodes);

      engine.dispose();
    });
  });

  describe("lo-fi jazz vinyl music player", () => {
    it("falls back to warm 8-bar lo-fi jazz Rhodes chords, upright bass, melody, and subtle crackle when no record can be pressed", async () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const vinylGain = getVinylGain(ctx);

      engine.playVinylToggle(true);
      const oscillatorsBefore = ctx.oscillators.length;
      await FakeRecordWorker.instances[0]!.fail();

      const bar0Oscs = ctx.oscillators.slice(oscillatorsBefore);
      expect(bar0Oscs.length).toBeGreaterThanOrEqual(24);
      for (const osc of bar0Oscs) {
        expect(osc.type === "sine" || osc.type === "triangle").toBe(true);
        expect(reachesTarget(osc, masterGain)).toBe(true);
        assertAllParamsValid(osc.frequency);
      }

      const rhodesLowpass = ctx.biquadFilters.find(
        (f) => f.type === "lowpass" && f.frequency.events[0]?.kind === "setValueAtTime" && f.frequency.events[0].value === 1800,
      );
      const bassLowpass = ctx.biquadFilters.find(
        (f) => f.type === "lowpass" && f.frequency.events[0]?.kind === "setValueAtTime" && f.frequency.events[0].value === 320,
      );
      expect(rhodesLowpass).toBeDefined();
      expect(bassLowpass).toBeDefined();
      expect(vinylGain.gain.value).toBeGreaterThan(0.5);

      const crackleLoop = ctx.bufferSources.find((src) => src.loop);
      if (!crackleLoop) {
        throw new Error("Expected looping vinyl surface source");
      }
      const crackleGain = crackleLoop.connections[0];
      if (!(crackleGain instanceof FakeGainNode)) {
        throw new Error("Expected vinyl crackle attenuation GainNode");
      }
      expect(crackleGain.gain.value).toBeGreaterThan(0);
      expect(crackleGain.gain.value).toBeLessThanOrEqual(0.005);

      const barStartBassFreqs: number[] = [];
      const extractBarBassFreq = (oscs: readonly FakeOscillatorNode[]): number | undefined => {
        for (const osc of oscs) {
          const ev = osc.frequency.events[0];
          if (
            osc.type === "sine" &&
            ev &&
            ev.kind === "setValueAtTime" &&
            ev.value >= 70 &&
            ev.value <= 155 &&
            osc.frequency.events.length === 2
          ) {
            return ev.value;
          }
        }
        return undefined;
      };

      const bar0Bass = extractBarBassFreq(bar0Oscs);
      if (bar0Bass === undefined) {
        throw new Error("Expected bar 0 bass frequency");
      }
      barStartBassFreqs.push(bar0Bass);

      for (let bar = 1; bar <= 8; bar += 1) {
        const oscBefore = ctx.oscillators.length;
        ctx.currentTime += 3.16;
        vi.advanceTimersByTime(3200);
        const barOscs = ctx.oscillators.slice(oscBefore);
        expect(barOscs.length).toBeGreaterThanOrEqual(24);
        for (const osc of barOscs) {
          expect(osc.type === "sine" || osc.type === "triangle").toBe(true);
          expect(reachesTarget(osc, masterGain)).toBe(true);
          assertAllParamsValid(osc.frequency);
        }
        const bassFreq = extractBarBassFreq(barOscs);
        if (bassFreq === undefined) {
          throw new Error(`Expected bass frequency for bar ${String(bar)}`);
        }
        barStartBassFreqs.push(bassFreq);
      }

      const uniqueRoots = new Set(barStartBassFreqs.slice(0, 8).map((f) => Math.round(f)));
      expect(uniqueRoots.size).toBeGreaterThanOrEqual(6);
      expect(barStartBassFreqs[8]).toBeCloseTo(barStartBassFreqs[0] ?? 0, 2);

      for (const gain of ctx.gains) {
        assertAllParamsValid(gain.gain);
      }

      engine.dispose();
    });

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
