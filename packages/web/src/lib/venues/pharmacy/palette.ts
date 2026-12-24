import type { Finish } from "../../world/carver.ts";
import { CHROME_CODE, LACQUER_CODE } from "../../world/sculptor.ts";

export const MARBLE = 0xefe9dc;
export const VEIN = 0xb9b7b0;
export const GLASS = 0xb4dcd4;
export const THICK_GLASS = 0x74aca2;
export const LABEL = 0xf7efd9;
export const INK = 0x3b3430;
export const COPPER = 0xc9744a;
export const PINE = 0x2f5a50;
export const CORK = 0xb98a5a;
export const PORCELAIN = 0xf6f0e2;
export const GILT = 0xd9ab4e;

export const POLISHED = { code: CHROME_CODE } as const satisfies Finish;
export const GLAZED = { code: LACQUER_CODE } as const satisfies Finish;
