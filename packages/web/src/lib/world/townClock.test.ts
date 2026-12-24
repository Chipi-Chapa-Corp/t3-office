import { expect, it } from "vitest";
import { kitUniforms } from "./kitBatch.ts";
import { hourAt, TownClock } from "./townClock.ts";

const HALF_MINUTE = 30_000;

it.each([["2026-12-24T09:05:00Z", 11 * 60 + 5], ["2027-07-01T09:05:00Z", 12 * 60 + 5], ["2026-12-24T22:00:00Z", 0]])("shows Kyiv time at %s", (at, minutes) => {
  new TownClock().tick(Date.parse(at));
  expect(kitUniforms.uClock.value).toBe(minutes);
});

it("strikes once at every full hour and never when someone just arrives", () => {
  const clock = new TownClock();
  const start = Date.parse("2026-12-24T10:00:10Z");
  const strikes = Array.from({ length: 2 * 3 * 60 }, (_, i) => start + i * HALF_MINUTE).filter((now) => clock.tick(now));
  expect(strikes.map((now) => new Date(now).toISOString().slice(11, 16))).toEqual(["11:00", "12:00"]);
});

it("calls the brightest sky noon and the darkest midnight", () => {
  expect([0, 0.25, 0.5, 0.75].map(hourAt)).toEqual([12, 18, 0, 6]);
});
