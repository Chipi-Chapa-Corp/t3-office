import { z } from "zod";

export const THING_REACH = 2.6;
const FURTHEST = 400;

const coordinate = z.number().min(-FURTHEST).max(FURTHEST);
const share = z.number().min(-1.001).max(1.001);

export const ThingIdSchema = z.string().regex(/^[a-z_]+:[a-z0-9_-]{1,64}$/);

export const ThingSpotSchema = z.object({
  at: z.tuple([coordinate, z.number().min(-4).max(60), coordinate]),
  turn: z
    .tuple([share, share, share, share])
    .refine((turn) => Math.abs(Math.hypot(...turn) - 1) < 0.01, "a turn is a unit quaternion"),
});
export type ThingSpot = z.infer<typeof ThingSpotSchema>;

export const ThingFrameSchema = z.object({
  area: z.string().regex(/^(hall|patio|skatepark|street|room:.{1,240})$/),
  isEast: z.boolean(),
  isSouth: z.boolean(),
});
export type ThingFrame = z.infer<typeof ThingFrameSchema>;

export const ThingStateSchema = z.object({
  id: ThingIdSchema,
  place: z.discriminatedUnion("type", [
    z.object({ type: z.literal("held"), by: z.string(), isUsed: z.boolean() }),
    z.object({
      type: z.literal("left"),
      since: z.number(),
      frame: ThingFrameSchema,
      spot: ThingSpotSchema,
    }),
  ]),
});
export type ThingState = z.infer<typeof ThingStateSchema>;
export type ThingPlace = ThingState["place"];
export type LeftPlace = Extract<ThingPlace, { type: "left" }>;

export const TakeThingSchema = z.object({
  type: z.literal("take_thing"),
  id: ThingIdSchema,
  x: z.number(),
  y: z.number(),
  isUsed: z.boolean(),
});
export const UseThingSchema = z.object({ type: z.literal("use_thing"), id: ThingIdSchema, isUsed: z.boolean() });
export const PutThingSchema = z.object({
  type: z.literal("put_thing"),
  id: ThingIdSchema,
  frame: ThingFrameSchema,
  spot: ThingSpotSchema,
});
export type PutThing = z.infer<typeof PutThingSchema>;
export type ThingRequest = z.infer<typeof TakeThingSchema> | z.infer<typeof UseThingSchema> | PutThing;
