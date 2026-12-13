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
      this.oscillators.length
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
  readonly AudioContext = FakeAudioContext;

  setTimeout(handler: () => void, timeout?: number): ReturnType<typeof globalThis.setTimeout> {
    return globalThis.setTimeout(handler, timeout);
  }

  clearTimeout(id: ReturnType<typeof globalThis.setTimeout>): void {
    globalThis.clearTimeout(id);
  }
}

function assertAllParamsFinite(param: FakeAudioParam): void {
  expect(Number.isFinite(param.value)).toBe(true);
  for (const event of param.events) {
    if (event.kind === "setTargetAtTime") {
      expect(Number.isFinite(event.target)).toBe(true);
      expect(Number.isFinite(event.startTime)).toBe(true);
      expect(Number.isFinite(event.timeConstant)).toBe(true);
    } else if (event.kind === "cancelScheduledValues") {
      expect(Number.isFinite(event.startTime)).toBe(true);
    } else {
      expect(Number.isFinite(event.value)).toBe(true);
      expect(Number.isFinite(event.time)).toBe(true);
    }
  }
}

function getUnlockedContext(): FakeAudioContext {
  const ctx = FakeAudioContext.instances[0];
  if (!ctx) {
    throw new Error("Expected FakeAudioContext instance to be created");
  }
  return ctx;
}

function getTrafficGain(ctx: FakeAudioContext): FakeGainNode {
  const gain = ctx.gains[0];
  if (!gain) {
    throw new Error("Expected traffic GainNode to be created during unlock");
  }
  return gain;
}

function getTrafficFilter(ctx: FakeAudioContext): FakeBiquadFilterNode {
  const filter = ctx.biquadFilters[0];
  if (!filter) {
    throw new Error("Expected traffic BiquadFilterNode to be created during unlock");
  }
  return filter;
}

describe("OfficeSoundEngine", () => {
  let fakeDocument: FakeDocument;
  let fakeWindow: FakeWindow;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.instances = [];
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

  describe("updateTraffic", () => {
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

    it("ramps gain above 0 and starts a looping traffic source near an outer edge with a passing car", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const trafficGain = getTrafficGain(ctx);
      const trafficFilter = getTrafficFilter(ctx);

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

    it("immediately silences traffic and suspends AudioContext when hidden, and resumes when visible again", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const trafficGain = getTrafficGain(ctx);

      engine.updateTraffic(8, 1.5);
      expect(trafficGain.gain.value).toBeGreaterThan(0);
      const trafficSource = ctx.bufferSources[0];
      if (!trafficSource) {
        throw new Error("Expected traffic BufferSourceNode");
      }

      fakeDocument.setVisibility(true);

      expect(trafficGain.gain.value).toBe(0);
      expect(trafficGain.gain.events).toContainEqual({
        kind: "cancelScheduledValues",
        startTime: 0,
      });
      expect(trafficGain.gain.events).toContainEqual({
        kind: "setValueAtTime",
        value: 0,
        time: 0,
      });
      expect(trafficSource.stopCalls).toHaveLength(1);
      expect(trafficSource.disconnectCount).toBe(1);
      expect(ctx.suspendCalls).toBe(1);
      expect(ctx.state).toBe("suspended");

      fakeDocument.setVisibility(false);

      expect(ctx.resumeCalls).toBe(1);
      expect(ctx.state).toBe("running");
    });

    it("silences traffic and suspends AudioContext when setMuted(true) is called", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();

      const ctx = getUnlockedContext();
      const trafficGain = getTrafficGain(ctx);

      engine.updateTraffic(8, 1.5);
      expect(trafficGain.gain.value).toBeGreaterThan(0);
      const trafficSource = ctx.bufferSources[0];
      if (!trafficSource) {
        throw new Error("Expected traffic BufferSourceNode");
      }

      engine.setMuted(true);

      expect(engine.isMuted()).toBe(true);
      expect(trafficGain.gain.value).toBe(0);
      expect(trafficSource.stopCalls).toHaveLength(1);
      expect(trafficSource.disconnectCount).toBe(1);
      expect(ctx.suspendCalls).toBe(1);
      expect(ctx.state).toBe("suspended");

      engine.updateTraffic(8, 1.5);
      expect(trafficGain.gain.value).toBe(0);
      expect(ctx.bufferSources).toHaveLength(1);

      engine.setMuted(false);
      expect(engine.isMuted()).toBe(false);
      expect(ctx.resumeCalls).toBe(1);
      expect(ctx.state).toBe("running");
    });
  });

  describe("sound triggers", () => {
    const triggers: ReadonlyArray<{
      name: string;
      invoke: (engine: OfficeSoundEngine) => void;
      expectedOscillators: number;
      expectedBufferSources: number;
      expectedFilters: number;
      expectedGains: number;
    }> = [
      {
        name: "playFootstep",
        invoke: (engine) => {
          engine.playFootstep("wood");
          engine.playFootstep("stone");
        },
        expectedOscillators: 0,
        expectedBufferSources: 2,
        expectedFilters: 2,
        expectedGains: 2,
      },
      {
        name: "playSitSound",
        invoke: (engine) => engine.playSitSound(),
        expectedOscillators: 1,
        expectedBufferSources: 1,
        expectedFilters: 1,
        expectedGains: 2,
      },
      {
        name: "playStandSound",
        invoke: (engine) => engine.playStandSound(),
        expectedOscillators: 0,
        expectedBufferSources: 1,
        expectedFilters: 1,
        expectedGains: 1,
      },
      {
        name: "playKeyClick",
        invoke: (engine) => engine.playKeyClick(0.85, "key"),
        expectedOscillators: 0,
        expectedBufferSources: 3,
        expectedFilters: 3,
        expectedGains: 3,
      },
      {
        name: "playShoutPop",
        invoke: (engine) => engine.playShoutPop(),
        expectedOscillators: 1,
        expectedBufferSources: 0,
        expectedFilters: 0,
        expectedGains: 1,
      },
      {
        name: "playTeleportSound",
        invoke: (engine) => engine.playTeleportSound(),
        expectedOscillators: 2,
        expectedBufferSources: 1,
        expectedFilters: 1,
        expectedGains: 2,
      },
      {
        name: "playErrorSparkSound",
        invoke: (engine) => engine.playErrorSparkSound(0.75),
        expectedOscillators: 1,
        expectedBufferSources: 3,
        expectedFilters: 4,
        expectedGains: 4,
      },
    ];

    for (const trigger of triggers) {
      it(`creates clean Web Audio nodes for ${trigger.name} when unlocked and active`, () => {
        const engine = new OfficeSoundEngine();
        engine.unlock();
        const ctx = getUnlockedContext();

        const baseOscillators = ctx.oscillators.length;
        const baseBufferSources = ctx.bufferSources.length;
        const baseFilters = ctx.biquadFilters.length;
        const baseGains = ctx.gains.length;

        trigger.invoke(engine);

        const newOscillators = ctx.oscillators.slice(baseOscillators);
        const newBufferSources = ctx.bufferSources.slice(baseBufferSources);
        const newFilters = ctx.biquadFilters.slice(baseFilters);
        const newGains = ctx.gains.slice(baseGains);

        expect(newOscillators).toHaveLength(trigger.expectedOscillators);
        expect(newBufferSources).toHaveLength(trigger.expectedBufferSources);
        expect(newFilters).toHaveLength(trigger.expectedFilters);
        expect(newGains).toHaveLength(trigger.expectedGains);

        for (const osc of newOscillators) {
          expect(osc.startCalls).toHaveLength(1);
          expect(osc.stopCalls).toHaveLength(1);
          expect(osc.connections.length).toBeGreaterThan(0);
          assertAllParamsFinite(osc.frequency);
        }

        for (const src of newBufferSources) {
          expect(ctx.buffers).toContain(src.buffer);
          expect(src.startCalls).toHaveLength(1);
          expect(src.connections.length).toBeGreaterThan(0);
        }

        for (const filter of newFilters) {
          expect(filter.connections.length).toBeGreaterThan(0);
          assertAllParamsFinite(filter.frequency);
          assertAllParamsFinite(filter.Q);
        }

        for (const gain of newGains) {
          expect(gain.connections).toContain(ctx.destination);
          assertAllParamsFinite(gain.gain);
        }
      });
    }

    it("emits zero Web Audio nodes across all sound triggers when muted", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      engine.setMuted(true);
      const baselineNodes = ctx.totalCreatedNodes();

      for (const trigger of triggers) {
        trigger.invoke(engine);
      }

      expect(ctx.totalCreatedNodes()).toBe(baselineNodes);
    });
  });

  describe("dispose", () => {
    it("removes the visibilitychange listener, stops traffic, and closes AudioContext", () => {
      const engine = new OfficeSoundEngine();
      engine.unlock();
      const ctx = getUnlockedContext();

      expect(fakeDocument.listenerCount("visibilitychange")).toBe(1);

      engine.updateTraffic(8, 1.5);
      const trafficSource = ctx.bufferSources[0];
      if (!trafficSource) {
        throw new Error("Expected traffic BufferSourceNode");
      }

      engine.dispose();

      expect(fakeDocument.listenerCount("visibilitychange")).toBe(0);
      expect(trafficSource.stopCalls).toHaveLength(1);
      expect(trafficSource.disconnectCount).toBe(1);
      expect(ctx.closeCalls).toBe(1);
      expect(ctx.state).toBe("closed");

      fakeDocument.setVisibility(true);
      fakeDocument.setVisibility(false);
      expect(ctx.suspendCalls).toBe(0);
      expect(ctx.resumeCalls).toBe(0);
    });
  });
});
