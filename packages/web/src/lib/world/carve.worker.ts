import { raiseBuildings } from "./architecture.ts";
import type { TownOrder } from "./kit.ts";
import { type Workshop, WORKSHOPS } from "./workshop.ts";

const kit = new Map(WORKSHOPS[self.name as Workshop]());
postMessage(kit, { transfer: [...kit.values()].flatMap(({ position, normal, tone, index }) => [position.buffer, normal.buffer, tone.buffer, index.buffer]) });

self.addEventListener("message", ({ data: { buildings, groundY } }: MessageEvent<TownOrder>) => {
  const blocks = raiseBuildings(buildings, groundY);
  const transfer = blocks.flatMap(({ stone, glass, shade }) => [
    ...[stone, glass, shade].flatMap(({ position, normal, index }) => [position.buffer, normal.buffer, index.buffer]),
    ...[stone.wall.buffer, stone.style.buffer, stone.plan.buffer],
  ]);
  postMessage(blocks, { transfer });
});
