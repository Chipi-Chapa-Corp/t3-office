import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_RATE, type Signal } from "../guitar/phrase.ts";
import type { OfficeSoundEngine, Whence } from "../soundEngine.ts";
import { type Broadcast, Loudspeakers } from "./loudspeakers.ts";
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
    const started: { offset: number; places: Whence[]; isStopped: boolean }[] = [];
    const ctx = {
      currentTime: 5,
      createBuffer: (_: number, length: number, rate: number) => ({ duration: length / rate, copyToChannel: () => undefined }),
      createGain: () => ({ context: ctx, gain: { value: 0, setTargetAtTime: () => undefined }, connect: () => undefined }),
    };
    const sounds = {
      isHeard: ({ at }: Whence) => at!.x < 16,
      open: (whence: Whence) => {
        const speaker = { offset: 0, places: [whence], isStopped: false };
        const createBufferSource = () => ({ connect: (node: unknown) => node, start: (_: number, offset: number) => ((speaker.offset = offset), started.push(speaker)), stop: () => (speaker.isStopped = true) });
        return { ctx: { ...ctx, createBufferSource }, input: null, place: (next: Whence) => speaker.places.push(next), close: () => undefined };
      },
    } as unknown as Pick<OfficeSoundEngine, "isHeard" | "open">;
    const speakers = new Loudspeakers(() => Promise.resolve(new Float32Array(SAMPLE_RATE * 8)));
    const play = async (broadcasts: readonly Broadcast[], clock: number) => {
      speakers.play(sounds, broadcasts, clock);
      await Promise.resolve();
      speakers.play(sounds, broadcasts, clock);
    };
    return { started, play };
  }
  const box: Broadcast = { id: "boombox:a", tune: "Sunny funk", at: { x: 1, z: 0 }, reach: 16, gain: 1 };

  it("join a tune where the shared clock says it is, whoever comes and whenever", async () => {
    const { started, play } = listen();
    await play([box], 8 * 1000 + 3);
    expect(started).toHaveLength(1);
    expect(started[0]!.offset).toBeCloseTo(3, 1);
  });

  it("go along with whoever carries them without starting over, and stop out of earshot or at another tune", async () => {
    const { started, play } = listen();
    await play([box], 0);
    const further = { ...box, at: { x: 9, z: 0 } };
    await play([further], 1);
    expect(started).toHaveLength(1);
    expect(started[0]!.places.at(-1)).toMatchObject(further);
    await play([{ ...box, tune: "Island time" }], 2);
    expect(started.map(({ isStopped }) => isStopped)).toEqual([true, false]);
    await play([{ ...box, tune: "Island time", at: { x: 60, z: 0 } }], 3);
    expect(started[1]!.isStopped).toBe(true);
  });
});
