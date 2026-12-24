import { expect, it } from "vitest";
import { Claw, CLAW_EVENTS, GRAB, PRIZE_SPOTS } from "./claw.ts";
import { TICKS_PER_SECOND } from "./game.ts";
import { LANES } from "./moonStep.ts";

const ALL = 2 ** PRIZE_SPOTS.length - 1;
const PATIENT_TICKS = 8 * TICKS_PER_SECOND;

function play(prizes: number, [x, z]: readonly [number, number]): { readonly claw: Claw; readonly events: number } {
  const claw = new Claw(prizes);
  let events = 0;
  while (!claw.isOver) {
    const [dx, dz] = [x - claw.carriage.x, z - claw.carriage.z];
    const steer = (dx > 1.5 ? LANES.right : dx < -1.5 ? LANES.left : 0) | (dz > 1.5 ? LANES.down : dz < -1.5 ? LANES.up : 0);
    claw.step(claw.tick > PATIENT_TICKS ? GRAB : steer);
    events |= claw.events;
  }
  return { claw, events };
}

it("lets a patient player win every toy in the machine", () => {
  for (const [i, spot] of PRIZE_SPOTS.entries()) expect(play(ALL, spot).claw.won, `toy ${i}`).toBe(i);
});

it("gives nothing where no toy lies, and never a toy that is gone", () => {
  expect(play(ALL, [-1, 10])).toMatchObject({ events: CLAW_EVENTS.dropped | CLAW_EVENTS.missed, claw: { won: null } });
  expect(play(ALL - 1, PRIZE_SPOTS[0]!).claw.won).not.toBe(0);
});

it("drops a toy that it caught by the edge", () => {
  const [x, z] = PRIZE_SPOTS[5]!;
  const { claw, events } = play(ALL, [x + 5, z]);
  expect(events & CLAW_EVENTS.gripped).toBeTruthy();
  expect(events & CLAW_EVENTS.slipped).toBeTruthy();
  expect(claw.won).toBeNull();
});

it("swings after a hard stop, and grabs by itself when nobody dares", () => {
  const claw = new Claw(ALL);
  for (let i = 0; i < 90; i += 1) claw.step(LANES.right);
  const stopped = claw.x;
  const reached = Array.from({ length: 90 }, () => (claw.step(0), claw.x));
  expect(Math.max(...reached) - stopped).toBeGreaterThan(2);
  while (!claw.isOver) claw.step(0);
  expect(claw.tick).toBeLessThan(25 * TICKS_PER_SECOND);
});
