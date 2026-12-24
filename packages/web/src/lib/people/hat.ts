import { type Vec, mix } from "../world/sculptor.ts";
import { type Body, NECK_BASE, STATURES } from "./anatomy.ts";
import { smooth } from "./form.ts";

export const HAT_HEIGHT = 0.235;
const [WIDE, LONG, TALL] = [0.112, 0.128, 0.085];
const TUCKED_BELOW = 0.05;
const MARGIN = 0.01;

export function tuckUnderHat({ look }: Body): (point: Vec) => Vec {
  const scale = STATURES[look.height];
  const [wide, long, tall] = [WIDE / scale, LONG / scale, TALL / scale];
  const brim = NECK_BASE + HAT_HEIGHT / scale - MARGIN;
  return (point) => {
    const [x, y, z] = point;
    const tucked = smooth(brim - TUCKED_BELOW, brim, y);
    const reach = Math.hypot(x / wide, z / long);
    if (tucked === 0 || reach === 0) return point;
    const rise = Math.max(0, y - brim);
    const height = Math.min(rise, tall + MARGIN);
    const share = mix(1, Math.min(1, (1 - 0.3 * (height / tall) ** 2) / reach), tucked);
    return [x * share, Math.min(y, brim + height), z * share];
  };
}
