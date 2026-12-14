import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OfficeSoundEngine } from "./soundEngine.ts";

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

  suspendCalls = 0;
  resumeCalls = 0;
  closeCalls = 0;

  constructor() {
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
      this.convolvers.length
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

class FakeWindow {
  AudioContext: typeof FakeAudioContext | typeof LegacyFakeAudioContext = FakeAudioContext;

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

function getTrafficGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[2];
  if (!gain) {
    throw new Error("Expected traffic GainNode");
  }
  return gain;
}

function getMurmurGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[3];
  if (!gain) {
    throw new Error("Expected murmur GainNode");
  }
  return gain;
}

function getVinylGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[4];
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

function getTrafficFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[1];
  if (!filter) {
    throw new Error("Expected traffic BiquadFilterNode");
  }
  return filter;
}

function getMurmurFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[2];
  if (!filter) {
    throw new Error("Expected murmur BiquadFilterNode");
  }
  return filter;
}

describe("OfficeSoundEngine", () => {
  let fakeDocument: FakeDocument;
  let fakeWindow: FakeWindow;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.instances = [];
    LegacyFakeAudioContext.instances = [];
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

  describe("master mixing bus and room reverb", () => {
    it("wires masterGain -> DynamicsCompressorNode -> destination and stereo 0.38s 2600Hz ConvolverNode wet bus at 0.13", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      engine.unlock();
      expect(FakeAudioContext.instances).toHaveLength(1);

      const ctx = getUnlockedContext();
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
      expect(convolver.buffer.numberOfChannels).toBe(2);
      expect(convolver.buffer.duration).toBeCloseTo(0.38, 3);
      expect(reverbFilter.type).toBe("lowpass");
      expect(reverbFilter.frequency.value).toBe(2600);
      expect(reverbWetGain.gain.value).toBeCloseTo(0.13, 6);
      expect(reverbFilter.connections).toContain(convolver);
      expect(convolver.connections).toContain(reverbWetGain);
      expect(reverbWetGain.connections).toContain(masterGain);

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
      engine.playVinylToggle(false);

      expect(ctx.oscillators.length).toBeGreaterThan(0);
      expect(ctx.bufferSources.length).toBeGreaterThan(0);
      for (const osc of ctx.oscillators) {
        expect(reachesTarget(osc, ctx.destination)).toBe(true);
      }
    });
  });

  describe("updateTraffic and updateOfficeMurmur", () => {
    it("keeps traffic gain at 0 and starts no source when deep inside the office or cars are far", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const trafficGain = getTrafficGain(ctx);

      expect(trafficGain.gain.value).toBe(0);

      engine.updateTraffic(8, 10);
      expect(trafficGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateTraffic(8, 5.5);
      expect(trafficGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateTraffic(18, 1.5);
      expect(trafficGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);
    });

    it("ramps gain above 0 and starts a looping traffic source routed through masterGain near an outer edge", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const trafficGain = getTrafficGain(ctx);
      const trafficFilter = getTrafficFilter(ctx);

      expect(trafficGain.connections).toContain(masterGain);

      engine.updateTraffic(8, 1.5);

      const expectedEdgeFactor = 1 - 1.5 / 5.5;
      const expectedCarFactor = 1 - (8 - 4) / 14;
      const expectedGain =
        expectedEdgeFactor * (0.18 + 0.82 * expectedCarFactor * expectedCarFactor) * 0.036;
      const expectedFreq = 180 + expectedCarFactor * 340;

      expect(trafficGain.gain.value).toBeGreaterThan(0);
      expect(trafficGain.gain.value).toBeCloseTo(expectedGain, 6);
      expect(trafficFilter.frequency.value).toBeCloseTo(expectedFreq, 5);
      expect(ctx.bufferSources).toHaveLength(1);

      const trafficSource = ctx.bufferSources[0];
      if (!trafficSource) {
        throw new Error("Expected traffic BufferSourceNode");
      }
      expect(trafficSource.loop).toBe(true);
      expect(trafficSource.buffer).toBe(ctx.buffers[0]);
      expect(trafficSource.connections).toContain(trafficFilter);
      expect(trafficSource.startCalls).toHaveLength(1);

      engine.updateTraffic(8, 10);
      expect(trafficGain.gain.value).toBe(0);
      expect(trafficSource.stopCalls).toHaveLength(0);

      vi.advanceTimersByTime(450);
      expect(trafficSource.stopCalls).toHaveLength(1);
      expect(trafficSource.disconnectCount).toBe(1);
    });

    it("lazily starts and stops office murmur based on nearby working agents and proximity", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const masterGain = getMasterGain(ctx);
      const murmurGain = getMurmurGain(ctx);
      const murmurFilter = getMurmurFilter(ctx);

      expect(murmurGain.connections).toContain(masterGain);

      engine.updateOfficeMurmur(1, 3);
      expect(murmurGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateOfficeMurmur(4, 16);
      expect(murmurGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(0);

      engine.updateOfficeMurmur(4, 4);
      expect(murmurGain.gain.value).toBeGreaterThan(0);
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
      const trafficGain = getTrafficGain(ctx);
      const murmurGain = getMurmurGain(ctx);
      const vinylGain = getVinylGain(ctx);

      engine.updateTraffic(8, 1.5);
      engine.updateOfficeMurmur(3, 4);
      engine.playVinylToggle(true);

      const loopingBeforeHide = ctx.bufferSources.filter((src) => src.loop);
      expect(loopingBeforeHide).toHaveLength(3);
      expect(trafficGain.gain.value).toBeGreaterThan(0);
      expect(murmurGain.gain.value).toBeGreaterThan(0);
      expect(vinylGain.gain.value).toBeGreaterThan(0);

      fakeDocument.setVisibility(true);

      expect(trafficGain.gain.value).toBe(0);
      expect(murmurGain.gain.value).toBe(0);
      expect(vinylGain.gain.value).toBe(0);
      for (const src of loopingBeforeHide) {
        expect(src.stopCalls).toHaveLength(1);
        expect(src.disconnectCount).toBe(1);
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
      const trafficGain = getTrafficGain(ctx);
      const vinylGain = getVinylGain(ctx);

      engine.updateTraffic(8, 1.5);
      engine.playVinylToggle(true);

      const loopingSources = ctx.bufferSources.filter((src) => src.loop);
      expect(loopingSources).toHaveLength(2);

      engine.setMuted(true);

      expect(engine.isMuted()).toBe(true);
      expect(trafficGain.gain.value).toBe(0);
      expect(vinylGain.gain.value).toBe(0);
      for (const src of loopingSources) {
        expect(src.stopCalls).toHaveLength(1);
        expect(src.disconnectCount).toBe(1);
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

      const loopingSources = ctx.bufferSources.filter((src) => src.loop);
      expect(loopingSources).toHaveLength(3);

      engine.dispose();

      expect(fakeDocument.listenerCount("visibilitychange")).toBe(0);
      for (const src of loopingSources) {
        expect(src.stopCalls).toHaveLength(1);
        expect(src.disconnectCount).toBe(1);
      }
      expect(ctx.closeCalls).toBe(1);
      expect(ctx.state).toBe("closed");

      fakeDocument.setVisibility(true);
      fakeDocument.setVisibility(false);
      expect(ctx.suspendCalls).toBe(0);
      expect(ctx.resumeCalls).toBe(0);
    });
  });
});
