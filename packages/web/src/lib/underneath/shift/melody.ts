import { QUESTION } from "../motif.ts";
import type { Tube } from "./post.ts";

const [D, F, E, A] = QUESTION.map(({ midi }) => midi) as [number, number, number, number];
export const TONES: Readonly<Record<Tube, number>> = [A, D, E, F];
