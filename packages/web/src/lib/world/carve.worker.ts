import { carveKit } from "./workshop.ts";

const kit = carveKit();
postMessage(kit, { transfer: [...kit.values()].flatMap(({ position, normal, tone, index }) => [position.buffer, normal.buffer, tone.buffer, index.buffer]) });
