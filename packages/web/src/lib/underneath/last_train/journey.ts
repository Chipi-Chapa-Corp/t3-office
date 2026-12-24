import type { Deed } from "@t3-office/protocol";
import { CARRIAGES, type Carriage, couple, type Train, weatherIn } from "./carriages.ts";

export const BELONGINGS = ["cap", "key", "coffee"] as const;
export type Belonging = (typeof BELONGINGS)[number];
export const PUT_BACK_AFTER = 20;

export const DEEDS = { show: "show", brake: "brake", liftEngine: "lift engine", fourth: "line 4", showFourth: "show line 4" } as const;
export const find = (thing: Belonging): string => `find ${thing}`;
export const lift = (carriage: Carriage): string => `lift ${carriage}`;
export const setDown = (place: number): string => `down ${place}`;

export interface Ride {
  readonly train: Train;
  readonly found: readonly Belonging[];
  readonly hasShown: boolean;
  readonly hasBraked: boolean;
}

export interface Journey extends Ride {
  readonly lifted: { readonly carriage: Carriage; readonly by: string; readonly since: number } | null;
  readonly wanted: Train | null;
  readonly shownSince: number | null;
  readonly fourthTaken: string | null;
  readonly fourthShownSince: number | null;
  readonly arrivedSince: number | null;
}

export const FIRST_RIDE: Ride = { train: CARRIAGES, found: [], hasShown: false, hasBraked: false };

export const writeRide = ({ train, found, hasShown, hasBraked }: Ride): string => [train.join(" "), found.join(" "), hasShown ? "shown" : "", hasBraked ? "braked" : ""].join("|");

export function readRide(brief: string): Ride {
  const [train, found, shown, braked] = brief.split("|") as [string, string, string, string];
  return { train: train.split(" ") as Carriage[], found: found.split(" ").filter(Boolean) as Belonging[], hasShown: shown !== "", hasBraked: braked !== "" };
}

export function isWithinReach(thing: Belonging, train: Train): boolean {
  if (thing === "cap") return weatherIn(train, "field").isWet;
  if (thing === "key") return weatherIn(train, "bench").isAsleep;
  return weatherIn(train, "kitchen").isUpsideDown;
}

export function readJourney(ride: Ride, deeds: readonly Deed[], clock: number): Journey {
  const found = new Set(ride.found);
  let journey: Omit<Journey, "found"> = { ...ride, lifted: null, wanted: null, shownSince: null, fourthTaken: null, fourthShownSince: null, arrivedSince: null };
  for (const { who, what, at } of deeds) {
    const now = at / 1000;
    const { lifted } = journey;
    const isHeld = lifted !== null && now - lifted.since < PUT_BACK_AFTER;
    const carriage = CARRIAGES.find((name) => what === lift(name));
    const thing = BELONGINGS.find((name) => what === find(name));
    const place = ride.train.findIndex((_, i) => what === setDown(i));
    if (what === DEEDS.show) journey = { ...journey, hasShown: true, shownSince: journey.shownSince ?? now };
    else if (what === DEEDS.fourth) journey = { ...journey, fourthTaken: journey.fourthTaken ?? who };
    else if (what === DEEDS.showFourth) journey = { ...journey, fourthShownSince: now };
    else if (thing && isWithinReach(thing, ride.train)) found.add(thing);
    else if (what === DEEDS.brake && found.size === BELONGINGS.length) journey = { ...journey, hasBraked: true };
    else if (what === DEEDS.liftEngine && journey.hasBraked) journey = { ...journey, arrivedSince: journey.arrivedSince ?? now };
    else if (carriage && !isHeld && !journey.wanted) journey = { ...journey, lifted: { carriage, by: who, since: now } };
    else if (place >= 0 && isHeld && lifted.by === who && !journey.wanted) journey = { ...journey, lifted: null, wanted: couple(ride.train, lifted.carriage, place) };
  }
  const isDropped = journey.lifted !== null && clock - journey.lifted.since >= PUT_BACK_AFTER;
  return { ...journey, lifted: isDropped ? null : journey.lifted, found: BELONGINGS.filter((thing) => found.has(thing)) };
}
