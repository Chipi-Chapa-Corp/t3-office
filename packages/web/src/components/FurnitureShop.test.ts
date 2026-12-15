import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { SPRAY_PAINT_COLORS, VINYL_TRACKS } from "@t3-office/protocol";
import { RideShop, SprayShop, VinylPlayer } from "./FurnitureShop.tsx";

const controls = { onClose: vi.fn(), onEquip: vi.fn() };

it("offers every paint color and only shows available cleanup actions", () => {
  const props = { ...controls, onClear: vi.fn(), color: null, graffitiCount: 0 };
  const empty = renderToStaticMarkup(createElement(SprayShop, props));
  for (const { name } of SPRAY_PAINT_COLORS) expect(empty).toContain(name);
  expect(empty).not.toContain("Put away");
  expect(empty).not.toContain("Wipe office graffiti");
  const equipped = renderToStaticMarkup(createElement(SprayShop, {
    ...props, color: SPRAY_PAINT_COLORS[1].hex.toUpperCase(), graffitiCount: 3,
  }));
  expect(equipped.match(/aria-pressed="true"/g)).toHaveLength(1);
  expect(equipped).toContain("Put away");
  expect(equipped).toContain("Wipe office graffiti (3)");
});

it("marks the current ride and provides a way to get off", () => {
  const rides = renderToStaticMarkup(createElement(RideShop, { ...controls, vehicle: "scooter" }));
  expect(rides.match(/aria-pressed="true"/g)).toHaveLength(1);
  expect(rides).toContain("Get off");
});

it.each([true, false])("shows the playlist and the matching playback control when playing is %s", (playing) => {
  const player = renderToStaticMarkup(createElement(VinylPlayer, {
    track: VINYL_TRACKS[0].id, playing, onClose: vi.fn(), onPlay: vi.fn(),
  }));
  for (const { title } of VINYL_TRACKS) expect(player).toContain(title);
  expect(player).toContain(playing ? "Pause" : "Play");
  expect(player.includes('aria-pressed="true"')).toBe(playing);
});
