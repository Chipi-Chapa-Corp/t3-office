import { type Posture, UPRIGHT } from "../seatPoses.ts";
import type { TRAM_CREWS } from "./catalog.ts";
import type { TOWNSPEOPLE } from "./people.ts";

type Crew = (typeof TRAM_CREWS)[number];

export interface TramPlace {
  readonly ahead: number;
  readonly side: number;
  readonly yaw: number;
  readonly height: number | null;
  readonly posture: Posture;
}

interface Passenger {
  readonly bench: number;
  readonly side: 1 | -1;
  readonly who: keyof typeof TOWNSPEOPLE;
}

export const TRAM_FLOOR = 0.62;
export const BENCH_HEIGHT = 0.44;
export const BENCH_SIDE = 0.74;
export const BENCHES = [
  { ahead: 0.44, faces: -1 },
  { ahead: -0.74, faces: 1 },
  { ahead: -2.45, faces: 1 },
] as const;
export const POLES = { side: 0.44, ahead: [0.74, -1.08, -2] } as const;
const HOLDS_FROM = 0.42;
const CUSHION = 0.03;
const VERB = "Get on";
const HOLDING_ON: Posture = { verb: VERB, feet: "free", back: 0, thigh: 0, shin: 0, toes: 0, arm: -0.75, elbow: -0.95 };

export const PASSENGERS: Readonly<Record<Crew, readonly Passenger[]>> = {
  "tram#front": [
    { bench: 0, side: 1, who: "nurse" },
    { bench: 1, side: -1, who: "professor" },
    { bench: 2, side: 1, who: "student" },
  ],
  "tram#rear": [
    { bench: 1, side: 1, who: "teacher" },
    { bench: 0, side: -1, who: "farmer" },
    { bench: 2, side: -1, who: "diva" },
  ],
};

const STANDING = POLES.ahead.map((ahead, i): TramPlace => {
  const window = i % 2 === 0 ? 1 : -1;
  return { ahead, side: window * (POLES.side - HOLDS_FROM), yaw: (window * Math.PI) / 2, height: null, posture: HOLDING_ON };
});

const placesOf = (crew: Crew): readonly TramPlace[] => [
  ...BENCHES.flatMap(({ ahead, faces }, bench) =>
    ([1, -1] as const)
      .filter((side) => !PASSENGERS[crew].some((other) => other.bench === bench && other.side === side))
      .map((side): TramPlace => ({ ahead, side: side * BENCH_SIDE, yaw: faces > 0 ? 0 : Math.PI, height: BENCH_HEIGHT + CUSHION, posture: { ...UPRIGHT, verb: VERB } })),
  ),
  ...STANDING,
];

export const TRAM_PLACES: Readonly<Record<Crew, readonly TramPlace[]>> = { "tram#front": placesOf("tram#front"), "tram#rear": placesOf("tram#rear") };
