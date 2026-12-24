import { z } from "zod";
import { WORLD_SCALE } from "./office.ts";

export const CatDoingSchema = z.enum(["stand", "sit", "loaf", "curl"]);
export type CatDoing = z.infer<typeof CatDoingSchema>;

export const CatSpotSchema = z.object({ x: z.number(), y: z.number(), height: z.number(), angle: z.number(), doing: CatDoingSchema });
export type CatSpot = z.infer<typeof CatSpotSchema>;

export const CatPlanSchema = z.object({
  startsAt: z.number(),
  from: CatSpotSchema,
  path: z.array(z.object({ x: z.number(), y: z.number() })).min(1),
  pace: z.enum(["walk", "trot"]),
  spot: CatSpotSchema,
});
export type CatPlan = z.infer<typeof CatPlanSchema>;

export const CAT_METERS_PER_SECOND = { walk: 0.62, trot: 1.6 } as const satisfies Readonly<Record<CatPlan["pace"], number>>;
export const CAT_HOP_MS = 900;

export type CatStage =
  | { readonly kind: "leaving"; readonly share: number }
  | { readonly kind: "walking"; readonly meters: number }
  | { readonly kind: "arriving"; readonly share: number }
  | { readonly kind: "resting"; readonly sinceMs: number };

export function catPathMeters({ path }: CatPlan): number {
  return path.slice(1).reduce((sum, { x, y }, i) => sum + Math.hypot(x - path[i]!.x, y - path[i]!.y), 0) * WORLD_SCALE;
}

export function catArrivesAt(plan: CatPlan): number {
  return plan.startsAt + CAT_HOP_MS * 2 + (catPathMeters(plan) / CAT_METERS_PER_SECOND[plan.pace]) * 1000;
}

export function catStage(plan: CatPlan, now: number): CatStage {
  const sinceStart = Math.max(0, now - plan.startsAt);
  if (sinceStart < CAT_HOP_MS) return { kind: "leaving", share: sinceStart / CAT_HOP_MS };
  const arrivesAt = catArrivesAt(plan);
  if (now >= arrivesAt) return { kind: "resting", sinceMs: now - arrivesAt };
  const left = arrivesAt - now;
  if (left < CAT_HOP_MS) return { kind: "arriving", share: 1 - left / CAT_HOP_MS };
  return { kind: "walking", meters: ((sinceStart - CAT_HOP_MS) / 1000) * CAT_METERS_PER_SECOND[plan.pace] };
}

export function catGroundPoint(plan: CatPlan, now: number): { readonly x: number; readonly y: number } {
  const stage = catStage(plan, now);
  if (stage.kind !== "walking") return stage.kind === "leaving" ? plan.path[0]! : plan.path.at(-1)!;
  let left = stage.meters / WORLD_SCALE;
  for (const [i, to] of plan.path.slice(1).entries()) {
    const from = plan.path[i]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (left <= length) return { x: from.x + ((to.x - from.x) * left) / length, y: from.y + ((to.y - from.y) * left) / length };
    left -= length;
  }
  return plan.path.at(-1)!;
}
