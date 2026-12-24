import { type Workshop, WORKSHOPS } from "./workshop.ts";

const kit = new Map(WORKSHOPS[self.name as Workshop]());
postMessage(kit, { transfer: [...kit.values()].flatMap(({ position, normal, tone, index }) => [position.buffer, normal.buffer, tone.buffer, index.buffer]) });
