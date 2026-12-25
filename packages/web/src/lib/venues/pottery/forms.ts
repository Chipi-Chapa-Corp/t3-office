import { mix } from "../../world/sculptor.ts";
import { type Clay, RINGS } from "./clay.ts";

export type Form = readonly (readonly [level: number, radius: number])[];

export function clayOf(form: Form, wide = 1): Clay {
  const radii = Array.from({ length: RINGS }, (_, ring) => {
    const level = ring / (RINGS - 1);
    const next = Math.max(1, form.findIndex(([at]) => at >= level));
    const [[from, low], [to, high]] = [form[next - 1]!, form[next]!];
    const share = (level - from) / (to - from);
    return mix(low, high, share * share * (3 - 2 * share)) * wide;
  });
  return { radii, raised: 1 };
}
