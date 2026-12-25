import type { ServerMessage, ThingRequest } from "@t3-office/protocol";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OfficeState } from "./officeState.ts";
import { ThingDesk } from "./thingDesk.ts";
import { ABANDONED_AFTER_MS } from "./thingRegistry.ts";

const BALL = "ball:court";
const PUT: Extract<ThingRequest, { type: "put_thing" }> = { type: "put_thing", id: BALL, frame: { area: "street", isEast: false, isSouth: false }, spot: { at: [1, 0, 1], turn: [0, 0, 0, 1] }, flight: null };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("leaves a thing where it lies while somebody walks around it, not for a tab somebody forgot to close", () => {
  const ann = { id: "ann", x: 100, y: 100 };
  const office = { getAvatars: () => [ann], getAvatar: () => ann, getLayout: () => ({ rooms: [] }), isStunned: () => false, emptyHands: () => null };
  const said: ServerMessage[] = [];
  const desk = new ThingDesk(null, office as unknown as OfficeState, (message) => said.push(message), () => "");
  desk.things.take(BALL, "ann", false);
  desk.handle(PUT, "ann", () => undefined);
  for (let passed = 0; passed < ABANDONED_AFTER_MS * 2; passed += 60_000) {
    ann.x += 1;
    vi.advanceTimersByTime(60_000);
  }
  expect(desk.things.get(BALL)).not.toBeNull();
  vi.advanceTimersByTime(ABANDONED_AFTER_MS);
  expect(said.at(-1)).toEqual({ type: "things_went_home", ids: [BALL] });
  desk.stop();
});

it("hands a thing over to somebody close by whose hands are free, with everything that was done to it", () => {
  const person = (id: string, x: number) => ({ id, x, y: 100, carriedFurnitureKind: null as string | null, carriedAgentZoneId: null });
  const people = new Map([person("ann", 100), person("bo", 120), person("far", 900)].map((one) => [one.id, one]));
  const office = { getAvatars: () => [...people.values()], getAvatar: (id: string) => people.get(id) ?? null, isStunned: () => false, emptyHands: () => null };
  const desk = new ThingDesk(null, office as unknown as OfficeState, () => undefined, () => "");
  const give = (from: string, to: string) => {
    desk.handle({ type: "give_thing", id: BALL, to }, from, () => undefined);
    const place = desk.things.get(BALL)!.place;
    return place.type === "held" && place.by;
  };
  desk.things.take(BALL, "ann", false);
  desk.handle({ type: "make_thing", id: BALL, what: "signed", isKept: true, x: 100, y: 100, frame: PUT.frame, spot: PUT.spot, flight: null }, "ann", () => undefined);
  expect(give("ann", "far")).toBe("ann");
  expect(give("bo", "bo")).toBe("ann");
  people.get("bo")!.carriedFurnitureKind = "sofa";
  expect(give("ann", "bo")).toBe("ann");
  people.get("bo")!.carriedFurnitureKind = null;
  desk.things.take("ball:other", "bo", false);
  expect(give("ann", "bo")).toBe("ann");
  desk.things.release("ball:other");
  expect(give("ann", "bo")).toBe("bo");
  expect(desk.things.get(BALL)).toMatchObject({ isKept: true, made: [{ what: "signed" }] });
  desk.stop();
});
