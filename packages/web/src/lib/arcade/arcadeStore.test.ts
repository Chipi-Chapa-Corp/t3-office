import { type ArcadeRequest, Claw, CLAW_EVENTS, isMachine, JUMP, MoonCat, PRIZE_SPOTS } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TownSeats } from "../world/seats.ts";
import { ArcadeStore } from "./arcadeStore.ts";
import { Controls } from "./controls.ts";
import { SCREENS } from "./machines.ts";

const CABINET = "seat:moon_cat_cabinet-1-1";
const CLAW = "seat:claw_machine-1-1";
const FRAME = 1 / 60;

function link(prizes = 0) {
  const posts: ArcadeRequest[] = [];
  const watcher = new ArcadeStore(() => undefined);
  const player = new ArcadeStore((request) => {
    posts.push(request);
    if (request.type === "start_run") watcher.hear({ type: "run_started", run: { by: "ann", machine: request.machine, seed: request.seed, tick: 0, presses: [] } });
    else watcher.hear({ ...request, type: "run_played", by: "ann" });
  });
  return { player, watcher, posts, controls: new Controls(player, () => prizes) };
}

describe("a game on a cabinet", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["performance"] }));
  afterEach(() => void vi.useRealTimers());

  const pass = (seconds: number, frame: (at: number) => void) => {
    for (let at = 0; at < seconds; at += FRAME) {
      vi.advanceTimersByTime(FRAME * 1000);
      frame(at);
    }
  };
  const key = (code: string, repeat = false) => ({ code, repeat });

  it("is seen by a bystander a moment later exactly as the player plays it, for little traffic", () => {
    const { player, watcher, posts, controls } = link();
    const seen = new Map<number, number>();
    const shown: number[] = [];
    controls.press(key("Space"), CABINET, "ann");
    controls.release("Space");
    pass(4, (at) => {
      const beat = Math.round(at / FRAME) % 40;
      if (beat === 0) controls.press(key("Space"), CABINET, "ann");
      if (beat === 14) controls.release("Space");
      player.advance(FRAME);
      const [own, live] = [player.runAt(CABINET, "ann")!, watcher.runAt(CABINET, "ann")!];
      own.live(FRAME);
      live.live(FRAME);
      const [mine, theirs] = [own.run.game as MoonCat, live.run.game as MoonCat];
      seen.set(mine.tick, mine.height);
      shown.push(mine.tick - theirs.tick);
      expect(theirs.height).toBe(seen.get(theirs.tick) ?? theirs.height);
    });
    expect(Math.max(...shown)).toBeLessThan(45);
    expect(posts.length).toBeLessThan(45);
  });

  it("starts on a press, keeps the keys to itself and starts again only after a rest", () => {
    const { player, posts, controls } = link();
    expect(controls.press(key("KeyS"), CABINET, "ann")).toBe(false);
    expect(controls.press(key("Space"), "seat:bench-1-1", "ann")).toBe(false);
    expect(controls.press(key("Space"), CABINET, "ann")).toBe(true);
    expect(controls.press(key("Space", true), CABINET, "ann")).toBe(true);
    controls.release("Space");
    const game = () => player.runAt(CABINET, "ann")!.run.game;
    const starts = () => posts.filter(({ type }) => type === "start_run").length;
    pass(12, () => {
      player.advance(FRAME);
      player.runAt(CABINET, "ann")!.live(FRAME);
    });
    expect(game().isOver).toBe(true);
    controls.press(key("Space"), CABINET, "ann");
    expect(starts()).toBe(2);
    player.leave();
    expect(player.runAt(CABINET, "ann")).toBeNull();
  });

  it("goes back to its title when nothing is heard of the player any more", () => {
    const { player, watcher, controls } = link();
    controls.press(key("Space"), CABINET, "ann");
    player.advance(FRAME);
    expect(watcher.runAt(CABINET, "ann")).not.toBeNull();
    expect(watcher.runAt(CABINET, "bob")).toBeNull();
    vi.advanceTimersByTime(3000);
    expect(watcher.runAt(CABINET, "ann")).toBeNull();
  });

  it("lets the player and a bystander see the same toy won, and does not start with nothing to win", () => {
    const [left, bottom] = PRIZE_SPOTS[4]!;
    const { player, watcher, controls } = link(1 << 4);
    const down = new Set<string>();
    const hold = (code: string, isHeld: boolean) => {
      if (isHeld && !down.has(code)) controls.press(key(code), CLAW, "ann");
      if (!isHeld && down.has(code)) controls.release(code);
      if (isHeld) down.add(code);
      else down.delete(code);
    };
    const events = [0, 0];
    pass(22, (at) => {
      const run = player.runAt(CLAW, "ann")?.run;
      const claw = run?.game as Claw | undefined;
      hold("ArrowRight", at < 0.1 || (claw !== undefined && left - claw.carriage.x > 1.5));
      hold("ArrowUp", claw !== undefined && claw.carriage.z - bottom > 1.5);
      hold("Space", at > 8 && at < 8.1);
      player.advance(FRAME);
      for (const [i, store] of [player, watcher].entries()) events[i]! |= store.runAt(CLAW, "ann")?.live(FRAME) ?? 0;
    });
    expect(events[0]! & CLAW_EVENTS.won).toBeTruthy();
    expect(events[1]).toBe(events[0]);
    const empty = link(0);
    expect(empty.controls.press(key("Space"), CLAW, "ann")).toBe(true);
    expect(empty.posts).toEqual([]);
  });

  it("holds a leap that began before the news of it", () => {
    const { player, controls } = link();
    controls.press(key("Space"), CABINET, "ann");
    expect(player.runAt(CABINET, "ann")!.run.record.presses).toEqual([[0, JUMP]]);
  });
});

it("has a screen for every place to play", () => {
  const machines = [...Object.keys(SCREENS), "claw_machine"];
  const seats = new TownSeats(machines.map((asset) => ({ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 })));
  expect(seats.all.map(({ id }) => id).filter(isMachine)).toHaveLength(machines.length);
});
