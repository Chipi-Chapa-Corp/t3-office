import { z } from "zod";

export const LEVERS = ["light", "music", "ball", "fog", "laundry"] as const;
export type Lever = (typeof LEVERS)[number];

export const HANDLES = [...LEVERS, "wash", "steam"] as const;
const HandleSchema = z.enum(HANDLES);
export type Handle = (typeof HANDLES)[number];

const LeverStateSchema = z.object({ isOn: z.boolean(), at: z.number(), pulls: z.number().int().nonnegative(), by: z.string().nullable() });
export type LeverState = z.infer<typeof LeverStateSchema>;

export const CellarStateSchema = z.object({ light: LeverStateSchema, music: LeverStateSchema, ball: LeverStateSchema, fog: LeverStateSchema, laundry: LeverStateSchema, wash: LeverStateSchema, steam: LeverStateSchema });
export type CellarState = z.infer<typeof CellarStateSchema>;

const UNTOUCHED: LeverState = { isOn: false, at: 0, pulls: 0, by: null };
export const PLAIN_CELLAR: CellarState = { light: UNTOUCHED, music: UNTOUCHED, ball: UNTOUCHED, fog: UNTOUCHED, laundry: UNTOUCHED, wash: UNTOUCHED, steam: UNTOUCHED };

export const LEVER_SETTLES_MS = 350;
export const STAY_EVERY_MS = 30_000;
export const PARTY_OUTLASTS_GUESTS_MS = 4 * 60_000;

export function pullLever(state: CellarState, lever: Handle, by: string, now: number): CellarState {
  const { isOn, at, pulls } = state[lever];
  return now - at < LEVER_SETTLES_MS ? state : { ...state, [lever]: { isOn: !isOn, at: now, pulls: pulls + 1, by } };
}

export const isPlain = (state: CellarState): boolean => HANDLES.every((lever) => !state[lever].isOn);

export const PullLeverSchema = z.object({ type: z.literal("pull_lever"), lever: HandleSchema });
export const StayInCellarSchema = z.object({ type: z.literal("stay_in_cellar") });
export type CellarRequest = z.infer<typeof PullLeverSchema> | z.infer<typeof StayInCellarSchema>;

export const CellarChangedSchema = z.object({ type: z.literal("cellar_changed"), cellar: CellarStateSchema });
