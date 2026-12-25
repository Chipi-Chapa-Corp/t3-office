import { z } from "zod";

export const THING_REACH = 2.6;
export const FLIGHT_STEP_MS = 50;
export const LAST_STEP = 999;
const LONGEST_FLIGHT = 160;
const LONGEST_FLIGHT_STEP = 3;
const FURTHEST = 400;
const MOST_WATERED = 40;
export const LONGEST_NOTE = 60;
export const MOST_MADE = 32;
const LARGEST_PICTURE = 80_000;

const coordinate = z.number().min(-FURTHEST).max(FURTHEST);
const share = z.number().min(-1.001).max(1.001);

const MOTOR = "motor:";

export function isMotor(id: string): boolean {
  return id.startsWith(MOTOR);
}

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

const FlightSchema = z
  .array(ThingSpotSchema)
  .min(2)
  .max(LONGEST_FLIGHT)
  .refine(
    (spots) => spots.every(({ at }, i) => i === 0 || Math.hypot(...at.map((value, axis) => value - spots[i - 1]!.at[axis]!)) < LONGEST_FLIGHT_STEP),
    "nothing flies that fast",
  );

const stepSchema = z.number().int().min(0).max(LAST_STEP);
const landing = { frame: ThingFrameSchema, spot: ThingSpotSchema, flight: FlightSchema.nullable() };
const departure = z.object({ frame: ThingFrameSchema, flight: FlightSchema }).nullable().default(null);

const noteSchema = z.string().trim().min(1).max(LONGEST_NOTE);
const makingSchema = z.string().regex(/^[0-9a-z]{1,48}$/);

export const ThingStateSchema = z.object({
  id: ThingIdSchema,
  step: stepSchema,
  note: noteSchema.optional(),
  made: z.array(z.object({ what: makingSchema, at: z.number() })).max(MOST_MADE).optional(),
  isKept: z.boolean().optional(),
  picture: z.string().regex(/^[a-f0-9]{24}$/).optional(),
  place: z.discriminatedUnion("type", [
    z.object({ type: z.literal("held"), by: z.string(), isUsed: z.boolean() }),
    z.object({ type: z.literal("worn"), by: z.string() }),
    z.object({ type: z.literal("left"), since: z.number(), ...landing }),
    z.object({ type: z.literal("gone"), since: z.number(), departure }),
    z.object({ type: z.literal("home") }),
  ]),
});
export type ThingState = z.infer<typeof ThingStateSchema>;
export type ThingPlace = ThingState["place"];
export type LeftPlace = Extract<ThingPlace, { type: "left" }>;
export type Departure = z.infer<typeof departure>;

const near = { x: z.number(), y: z.number() };
export const TakeThingSchema = z.object({ type: z.literal("take_thing"), id: ThingIdSchema, ...near, isUsed: z.boolean() });
export const UseThingSchema = z.object({ type: z.literal("use_thing"), id: ThingIdSchema, isUsed: z.boolean(), step: stepSchema });
export const WearThingSchema = z.object({ type: z.literal("wear_thing"), id: ThingIdSchema, isWorn: z.boolean() });
export const WriteThingSchema = z.object({ type: z.literal("write_thing"), id: ThingIdSchema, note: noteSchema });
export const SnapThingSchema = z.object({
  type: z.literal("snap_thing"),
  id: ThingIdSchema,
  photo: z.string().regex(/^photo:[a-f0-9]{8}$/),
  jpeg: z.string().max(LARGEST_PICTURE).regex(/^\/9j\/[A-Za-z0-9+/]+=*$/),
  ...landing,
});
export const FinishThingSchema = z.object({ type: z.literal("finish_thing"), id: ThingIdSchema, departure });
export const WaterThingsSchema = z.object({ type: z.literal("water_things"), id: ThingIdSchema, ids: z.array(ThingIdSchema).min(1).max(MOST_WATERED) });
export const ReturnThingSchema = z.object({ type: z.literal("return_thing"), id: ThingIdSchema });
export const PutThingSchema = z.object({ type: z.literal("put_thing"), id: ThingIdSchema, ...landing });
export const KickThingSchema = z.object({ type: z.literal("kick_thing"), id: ThingIdSchema, ...near, ...landing });
export const CountThingSchema = z.object({ type: z.literal("count_thing"), id: ThingIdSchema, ...near, ...landing });
export const MakeThingSchema = z.object({ type: z.literal("make_thing"), id: ThingIdSchema, what: makingSchema, isKept: z.boolean(), ...near, ...landing });
export const ShareThingSchema = z.object({
  type: z.literal("share_thing"),
  id: z.string().regex(/^[a-z_]+:[a-z0-9_-]{1,62}$/),
  kind: z.string().regex(/^[a-z_]{1,48}$/),
  part: z.number().int().min(0).max(9),
  ...near,
  ...landing,
});
export const GiveThingSchema = z.object({ type: z.literal("give_thing"), id: ThingIdSchema, to: z.string() });
export const SignalThingSchema = z.object({ type: z.literal("signal_thing"), id: ThingIdSchema, signal: z.number().int().min(0).max(127) });

export const spareOf = (kind: string, avatarId: string): string => `${kind}:${avatarId.toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(-64)}`;
export const RIDES = ["rollerblades", "skateboard", "scooter"] as const;

const spin = z.number().min(-12).max(12);
const pace = z.number().min(-40).max(40);
export const CourseSchema = z.object({
  clock: z.number(),
  at: z.tuple([coordinate, z.number().min(-4).max(60), coordinate]),
  turn: z.tuple([spin, spin, spin]),
  heading: spin,
  speed: pace,
  gain: pace,
  bend: spin,
  spin,
  steer: spin,
  lights: z.number().int().min(0).max(31),
});
export type Course = z.infer<typeof CourseSchema>;
export const DriveThingSchema = z.object({ type: z.literal("drive_thing"), id: ThingIdSchema, isSouth: z.boolean(), course: CourseSchema });
export type DriveThing = z.infer<typeof DriveThingSchema>;

export function spotOf({ at, turn: [yaw, pitch, roll] }: Pick<Course, "at" | "turn">): ThingSpot {
  const [[sinX, cosX], [sinY, cosY], [sinZ, cosZ]] = [pitch, yaw, roll].map((angle) => [Math.sin(angle / 2), Math.cos(angle / 2)]) as [[number, number], [number, number], [number, number]];
  return {
    at,
    turn: [sinX * cosY * cosZ + cosX * sinY * sinZ, cosX * sinY * cosZ - sinX * cosY * sinZ, cosX * cosY * sinZ - sinX * sinY * cosZ, cosX * cosY * cosZ + sinX * sinY * sinZ],
  };
}

export type Landing = Pick<LeftPlace, "frame" | "spot" | "flight">;
export type ThingRequest =
  | z.infer<typeof TakeThingSchema>
  | z.infer<typeof UseThingSchema>
  | z.infer<typeof WearThingSchema>
  | z.infer<typeof WriteThingSchema>
  | z.infer<typeof SnapThingSchema>
  | z.infer<typeof FinishThingSchema>
  | z.infer<typeof WaterThingsSchema>
  | z.infer<typeof ReturnThingSchema>
  | z.infer<typeof PutThingSchema>
  | z.infer<typeof KickThingSchema>
  | z.infer<typeof CountThingSchema>
  | z.infer<typeof MakeThingSchema>
  | z.infer<typeof ShareThingSchema>
  | z.infer<typeof GiveThingSchema>;
export type ThingSignal = z.infer<typeof SignalThingSchema>;

export function shareOf({ id, kind, part }: Pick<z.infer<typeof ShareThingSchema>, "id" | "kind" | "part">): { readonly piece: string; readonly what: string } {
  return { piece: `${kind}:${id.slice(id.indexOf(":") + 1)}-${part}`, what: `shared${part}` };
}
