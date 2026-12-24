import { type Placement, toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";
import type { Cellar } from "./cellarPlan.ts";
import { CEILING, equipCellar } from "./leverPlan.ts";

const QUARTER = Math.PI / 2;
const JOISTS = 4;
const PIPE_REACH = 3.35;

export function furnishCellar(cellar: Cellar): Placement[] {
  const { halfWidth: w, back, y, rotY } = cellar;
  const { front } = SHOP;
  const stand = (asset: string, across: number, out: number, turn = 0, up = 0): Placement => ({ asset, ...toWorldSpot(cellar, across, out), y: y + up, rotY: rotY + turn, scale: 1, isShadowless: true });
  const atBack = (asset: string, across: number, deep: number) => stand(asset, across, back + deep);
  const atFront = (asset: string, across: number, deep: number) => stand(asset, across, front - deep, Math.PI);
  const atLeft = (asset: string, out: number, deep: number) => stand(asset, -w + deep, out, QUARTER);
  const atRight = (asset: string, out: number, deep: number) => stand(asset, w - deep, out, -QUARTER);
  const lamps = [-w / 2, w / 2].flatMap((across) => [0.24, 0.72].map((share) => stand("neon_tube", across, front + (back - front) * share, QUARTER, CEILING)));
  const across = [w / PIPE_REACH, 1, 1] as const;
  const joists = Array.from({ length: JOISTS }, (_, i) => ({ ...stand("cellar_joist", 0, front + ((back - front) * (i + 1)) / (JOISTS + 1), 0, CEILING), scale: across }));
  return [
    atBack("lever_board", 0, 0.01),
    atLeft("shelf_office", back + 1.3, 0.24),
    atLeft("shelf_paint", back + 2.95, 0.24),
    atLeft("washing_machines", back + 4.75, 0.36),
    atLeft("workbench", front - 1.35, 0.36),
    atFront("boiler", -w + 1.75, 0.5),
    atFront("water_tank", -w + 3.05, 0.42),
    atFront("chair_stack", w - 2.1, 0.45),
    atRight("cellar_sofa", front - 1.95, 0.5),
    atRight("crate_stack", back + 1, 0.4),
    { ...stand("ceiling_pipes", 0, front - 0.14, 0, CEILING), scale: across },
    ...joists,
    ...lamps,
    ...equipCellar(cellar),
  ];
}
