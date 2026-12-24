import type { ServerMessage, ThingRequest } from "@t3-office/protocol";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OfficeState } from "./officeState.ts";
import { ThingDesk } from "./thingDesk.ts";
import { ABANDONED_AFTER_MS } from "./thingRegistry.ts";

const BALL = "ball:court";
const PUT: ThingRequest = { type: "put_thing", id: BALL, frame: { area: "street", isEast: false, isSouth: false }, spot: { at: [1, 0, 1], turn: [0, 0, 0, 1] }, flight: null };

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
