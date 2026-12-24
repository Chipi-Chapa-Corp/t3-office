import { describe, expect, it } from "vitest";
import { type Canopy, Rainfall } from "./rainfall.ts";

const PARASOL: Canopy = { x: 2, z: 1, radius: 1.5, rim: 2.1, floor: 0 };
const ROOM = { from: -6, to: -2 } as const;
const isCovered = (x: number, y: number, z: number) => y < 3 && x > ROOM.from && x < ROOM.to && z > ROOM.from && z < ROOM.to;

function dropsOver(seconds: number, rain: number, plenty = 1) {
  const rainfall = new Rainfall();
  const drops: { x: number; y: number; z: number }[] = [];
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    rainfall.fall({ rain, plenty, seconds: frame / 60, dt: 1 / 60, center: { x: 0, z: 0 }, eyeDistance: 6, canopies: [PARASOL], isCovered });
    if (!rainfall.root.visible) continue;
    const ends = rainfall.root.geometry.getAttribute("position");
    for (let i = 0; i < rainfall.root.geometry.drawRange.count; i += 2) drops.push({ x: ends.getX(i), y: ends.getY(i), z: ends.getZ(i) });
  }
  rainfall.dispose();
  return drops;
}

describe("the rain", () => {
  it("falls all around but never on people under a parasol or in a room", () => {
    const drops = dropsOver(3, 1);
    const near = (drop: (typeof drops)[number], radius: number) => drop.y < PARASOL.rim && Math.hypot(drop.x - PARASOL.x, drop.z - PARASOL.z) < radius;
    expect(drops.filter((drop) => near(drop, PARASOL.radius * 0.98))).toEqual([]);
    expect(drops.filter(({ x, y, z }) => isCovered(x, y, z))).toEqual([]);
    expect(drops.filter((drop) => near(drop, PARASOL.radius * 1.3)).length).toBeGreaterThan(50);
  });

  it("thins out on a struggling machine but never stops", () => {
    const [full, thin] = [1, 0].map((plenty) => dropsOver(0.5, 1, plenty).length);
    expect(thin).toBeGreaterThan(0);
    expect(thin).toBeLessThan(full! / 2);
  });

  it("draws nothing under a dry sky", () => {
    expect(dropsOver(1, 0)).toEqual([]);
  });
});
