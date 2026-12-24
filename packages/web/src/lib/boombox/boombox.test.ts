import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_RATE, type Signal } from "../guitar/phrase.ts";
import { Loudspeakers, OPEN_AIR } from "./loudspeakers.ts";
import { renderLoop } from "./synth.ts";
import { beatOf, BEATS_PER_BAR, secondsOf, TUNE_NAMES, TUNES } from "./tunes.ts";

afterEach(() => vi.restoreAllMocks());

describe.each(TUNE_NAMES)("%s", (name) => {
  const loop = renderLoop(name);
  const powerOf = (part: Signal) => Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length);

  it("is as loud as the others, never clips, and has no step where it starts over", () => {
    expect(powerOf(loop)).toBeGreaterThan(0.13);
    expect(powerOf(loop)).toBeLessThan(0.18);
    expect(loop.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0)).toBeLessThan(0.98);
    const steepest = Math.max(...Array.from(loop.subarray(1, SAMPLE_RATE), (value, i) => Math.abs(value - loop[i]!)));
    expect(Math.abs(loop[0]! - loop.at(-1)!)).toBeLessThan(steepest);
  });

  it("lasts whole bars, so everybody nods to the same beat", () => {
    const tune = TUNES[name];
    expect(loop.length / SAMPLE_RATE).toBeCloseTo(secondsOf(tune), 3);
    expect(beatOf(tune, secondsOf(tune))).toBeCloseTo(tune.bars * BEATS_PER_BAR, 6);
  });
});

describe("the loudspeakers", () => {
  function listen() {
    const started: { offset: number; gain: { target: number }; wall: { target: number }; isStopped: boolean }[] = [];
    const dial = () => ({ value: 0, target: 0, setTargetAtTime(value: number) { this.target = value; } });
    const ctx = {
      currentTime: 5,
      createBuffer: (_: number, length: number, rate: number) => ({ duration: length / rate, copyToChannel: () => undefined }),
      createGain: () => ({ context: ctx, gain: dial() }),
      createBiquadFilter: () => ({ frequency: dial() }),
      createBufferSource: () => {
        const source = { offset: 0, isStopped: false, gain: { target: 0 }, wall: { target: 0 }, connect: (filter: { frequency: { target: number } }) => ((source.wall = filter.frequency), { connect: (node: { gain: { target: number } }) => ((source.gain = node.gain), node) }), start: (_: number, offset: number) => ((source.offset = offset), started.push(source)), stop: () => (source.isStopped = true) };
        return source;
      },
    } as unknown as BaseAudioContext & { currentTime: number };
    const speakers = new Loudspeakers(() => Promise.resolve(new Float32Array(SAMPLE_RATE * 8)));
    const play = async (broadcasts: Parameters<Loudspeakers["play"]>[1], clock: number) => {
      speakers.play(ctx, broadcasts, clock, () => undefined);
      await Promise.resolve();
      speakers.play(ctx, broadcasts, clock, () => undefined);
    };
    return { started, play };
  }
  const box = { id: "boombox:a", tune: "Sunny funk", loudness: 1, cutoff: OPEN_AIR } as const;

  it("join a tune where the shared clock says it is, whoever comes and whenever", async () => {
    const { started, play } = listen();
    await play([box], 8 * 1000 + 3);
    expect(started).toHaveLength(1);
    expect(started[0]!.offset).toBeCloseTo(3, 1);
  });

  it("sound dull through a wall and clear again behind the door, without starting over", async () => {
    const { started, play } = listen();
    await play([{ ...box, cutoff: 130 }], 0);
    expect(started[0]!.wall.target).toBe(130);
    await play([box], 1);
    expect(started.map(({ wall }) => wall.target)).toEqual([OPEN_AIR]);
  });

  it("get quieter with distance without starting over, and stop out of earshot or at another tune", async () => {
    const { started, play } = listen();
    await play([box], 0);
    const near = started[0]!.gain.target;
    await play([{ ...box, loudness: 0.2 }], 1);
    expect(started).toHaveLength(1);
    expect(started[0]!.gain.target).toBeLessThan(near / 2);
    await play([{ ...box, tune: "Island time" }], 2);
    expect(started.map(({ isStopped }) => isStopped)).toEqual([true, false]);
    await play([{ ...box, tune: "Island time", loudness: 0 }], 3);
    expect(started[1]!.isStopped).toBe(true);
  });
});
