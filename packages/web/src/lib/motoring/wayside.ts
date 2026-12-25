import type { Spot } from "../world/townPlan.ts";
import type { MovingBlock } from "./bump.ts";

const CRAWLS = 0.8;
const ELBOW_ROOM = 0.55;
const SEES_COMING = 0.8;
const MAKES_UP_MIND = 0.3;
const CLEARS_BEHIND = 0.6;

const share = (value: number) => Math.max(0, Math.min(1, value));

export function stepAside(x: number, z: number, cars: readonly MovingBlock[]): Spot {
  let [asideX, asideZ] = [0, 0];
  for (const { x: carX, z: carZ, vx, vz, halfW, halfL, round } of cars) {
    const speed = Math.hypot(vx, vz);
    if (speed < CRAWLS) continue;
    const [aheadX, aheadZ] = [vx / speed, vz / speed];
    const [dx, dz] = [x - carX, z - carZ];
    const [ahead, side] = [dx * aheadX + dz * aheadZ, dx * aheadZ - dz * aheadX];
    const missing = halfW + round + ELBOW_ROOM - Math.abs(side);
    if (missing <= 0) continue;
    const nose = halfL + round + ELBOW_ROOM;
    const urgency = share((nose + speed * SEES_COMING - ahead) / (nose + speed * MAKES_UP_MIND)) * share((ahead + nose + CLEARS_BEHIND) / CLEARS_BEHIND);
    const step = missing * urgency * (side < 0 ? -1 : 1);
    asideX += aheadZ * step;
    asideZ -= aheadX * step;
  }
  return [asideX, asideZ];
}
