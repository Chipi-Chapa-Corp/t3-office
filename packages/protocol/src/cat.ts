import { z } from "zod";
import type { OfficeLayout } from "./office.ts";

export const CatDoingSchema = z.enum(["stand", "sit", "loaf", "curl", "sprawl", "held"]);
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

export const CatMoodSchema = z.enum(["content", "asleep", "restless"]);
export type CatMood = z.infer<typeof CatMoodSchema>;

export const CatNewsSchema = z.object({ plan: CatPlanSchema, petters: z.array(z.string()).readonly(), carrier: z.object({ id: z.string(), mood: CatMoodSchema }).nullable() });
export type CatNews = z.infer<typeof CatNewsSchema>;

const CAT_REACH = 26;
export const CAT_SPEED = { walk: 15.5, trot: 40 } as const satisfies Readonly<Record<CatPlan["pace"], number>>;

export function catHopMs({ height, doing }: CatSpot): number {
  if (height > 0) return 900;
  return doing === "stand" ? 0 : 380;
}

export type CatStage =
  | { readonly kind: "leaving"; readonly share: number }
  | { readonly kind: "walking"; readonly walked: number }
  | { readonly kind: "arriving"; readonly share: number }
  | { readonly kind: "resting"; readonly sinceMs: number };

export function catPathLength({ path }: CatPlan): number {
  return path.slice(1).reduce((sum, { x, y }, i) => sum + Math.hypot(x - path[i]!.x, y - path[i]!.y), 0);
}

export function isCatInReach({ spot }: CatPlan, person: { readonly x: number; readonly y: number }, { hallwayRect, rooms, janitorRoom }: OfficeLayout, slack = 0): boolean {
  if (Math.hypot(person.x - spot.x, person.y - spot.y) > CAT_REACH + slack) return false;
  return [hallwayRect, ...[...rooms, ...(janitorRoom ? [janitorRoom] : [])].map(({ rect }) => rect)].some((room) => [spot, person].every(({ x, y }) => x >= room.x && x <= room.x + room.w && y >= room.y && y <= room.y + room.h));
}

export function catArrivesAt(plan: CatPlan): number {
  return plan.startsAt + catHopMs(plan.from) + catHopMs(plan.spot) + (catPathLength(plan) / CAT_SPEED[plan.pace]) * 1000;
}

export function catStage(plan: CatPlan, now: number): CatStage {
  const sinceStart = Math.max(0, now - plan.startsAt);
  const leavesFor = catHopMs(plan.from);
  if (sinceStart < leavesFor) return { kind: "leaving", share: sinceStart / leavesFor };
  const arrivesAt = catArrivesAt(plan);
  if (now >= arrivesAt) return { kind: "resting", sinceMs: now - arrivesAt };
  const left = arrivesAt - now;
  const arrivesFor = catHopMs(plan.spot);
  if (left < arrivesFor) return { kind: "arriving", share: 1 - left / arrivesFor };
  return { kind: "walking", walked: ((sinceStart - leavesFor) / 1000) * CAT_SPEED[plan.pace] };
}

export function catGroundPoint(plan: CatPlan, now: number): { readonly x: number; readonly y: number } {
  const stage = catStage(plan, now);
  if (stage.kind !== "walking") return stage.kind === "leaving" ? plan.path[0]! : plan.path.at(-1)!;
  let left = stage.walked;
  for (const [i, to] of plan.path.slice(1).entries()) {
    const from = plan.path[i]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (left <= length) return { x: from.x + ((to.x - from.x) * left) / length, y: from.y + ((to.y - from.y) * left) / length };
    left -= length;
  }
  return plan.path.at(-1)!;
}
