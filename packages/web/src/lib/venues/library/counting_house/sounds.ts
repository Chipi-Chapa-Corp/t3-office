import type { Ring } from "../../venue.ts";
import { type Mode, toll } from "../wing/sounds.ts";

const KNOCK: readonly Mode[] = [[118, 0.9, 0.16], [236, 0.4, 0.08], [540, 0.12, 0.03]];
const IRON: readonly Mode[] = [[410, 0.22, 0.32], [1130, 0.14, 0.2], [1870, 0.08, 0.12], [96, 0.4, 0.1]];
const COIN: readonly Mode[] = [[3140, 0.14, 0.4], [4870, 0.1, 0.26], [6900, 0.05, 0.14]];
const HOUR: readonly Mode[] = [[392, 0.34, 2.4], [784, 0.2, 1.6], [1180, 0.1, 0.9], [2090, 0.04, 0.4]];
const COALS: readonly Mode[] = [[210, 0.3, 0.05], [330, 0.2, 0.04], [760, 0.1, 0.03]];

export const knocks: Ring = toll(KNOCK, [0, 0.26]);
export const linkFalls: Ring = toll(IRON, [0, 0.07]);
export const coinsFall: Ring = toll(COIN, [0, 0.09, 0.15, 0.27, 0.34]);
export const hourStrikes: Ring = toll(HOUR, [0, 1.1, 2.2]);
export const coalFalls: Ring = toll(COALS, [0, 0.05, 0.12, 0.15]);
