import type { SolidShape } from "@t3-office/protocol";
import type { Walls } from "../venues/venue.ts";
import type { Bay, Flat } from "../world/houses/housePlan.ts";
import { type Doorway, openingsIn, PARTITION, SIDES, wallOf, type Window } from "./flat.ts";
import { type Alcove, openAlcove, raiseAlcove, raiseRoom, type Shell } from "./rooms.ts";

const OUTER = 0.05;

function alcoveIn({ x0, x1, z1, sill, hole }: Bay): Alcove {
  return { x: (x0 + x1) / 2, half: (x1 - x0) / 2, out: z1, sill, hole };
}

function solidPartitions({ rooms, doors, height }: Shell): SolidShape[] {
  const [left, right] = [Math.min(...rooms.map(({ x0 }) => x0)), Math.max(...rooms.map(({ x1 }) => x1))];
  const [back, front] = [Math.min(...rooms.map(({ z0 }) => z0)), Math.max(...rooms.map(({ z1 }) => z1))];
  return rooms.flatMap((room) =>
    SIDES.flatMap((side) => {
      const edge = { left: room.x0 - left, right: right - room.x1, back: room.z0 - back, street: front - room.z1 }[side];
      if (edge < OUTER) return [];
      const wall = wallOf(room, side);
      const [cos, sin] = [Math.cos(wall.rotY), Math.sin(wall.rotY)];
      const slab = (from: number, to: number, bottom: number): SolidShape => {
        const [along, half] = [(from + to) / 2, (to - from) / 2];
        const isAcross = Math.abs(cos) > 0.5;
        return { x: wall.x + along * cos - (PARTITION / 2) * sin, z: wall.z - along * sin - (PARTITION / 2) * cos, halfW: isAcross ? half : PARTITION / 2, halfD: isAcross ? PARTITION / 2 : half, round: 0, bottom, top: height };
      };
      const gaps = openingsIn<Doorway>(wall, doors).map(({ along, of }) => ({ from: along - of.w / 2, to: along + of.w / 2, h: of.h }));
      const starts = [0, ...gaps.map(({ to }) => to)];
      const ends = [...gaps.map(({ from }) => from), wall.length];
      return [...starts.flatMap((from, i) => (ends[i]! > from ? [slab(from, ends[i]!, 0)] : [])), ...gaps.map(({ from, to, h }) => slab(from, to, h))];
    }),
  );
}

export function wallsOf({ windows, bays }: Flat, shape: (windows: readonly Window[]) => Shell): Walls {
  const drawn = shape(windows);
  const alcoves = bays.map(alcoveIn);
  const shell: Shell = { ...drawn, doors: [...drawn.doors, ...alcoves.map(openAlcove)] };
  return {
    solids: solidPartitions(drawn),
    raise(site) {
      for (const room of shell.rooms) raiseRoom(site, shell, room);
      for (const alcove of alcoves) raiseAlcove(site, alcove, shell.rooms[0]!.decor);
    },
  };
}
