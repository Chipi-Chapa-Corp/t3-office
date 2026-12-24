import { isMachine } from "@t3-office/protocol";
import type { Offering } from "../offers/offer.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { TownSeat } from "./seats.ts";
import type { View } from "./viewpoint.ts";

interface Service {
  readonly view: View;
  readonly turn: number;
  readonly keys: ThingHint["keys"];
  readonly label: readonly [ahead: number, up: number];
}

const FROM_BEHIND = 0;
const FROM_THE_FRONT = Math.PI;

const SERVICES: Readonly<Record<string, Service>> = {
  moon_cat_cabinet: { view: { zoom: 0.13, pitch: 0.5 }, turn: FROM_BEHIND, keys: [], label: [0, 0] },
  dance_machine: { view: { zoom: 0.27, pitch: 0.58 }, turn: FROM_BEHIND, keys: [], label: [0, 0] },
  claw_machine: { view: { zoom: 0.13, pitch: 0.7 }, turn: FROM_BEHIND, keys: [["← ↑ ↓ →", "Steer"], ["Space", "Grab"]], label: [0.4, 0.95] },
  barber_chair: { view: { zoom: 0.17, pitch: 0.06 }, turn: FROM_THE_FRONT, keys: [["← →", "Cut"], ["↑ ↓", "Colour"], ["B", "Beard"], ["E", "Done"]], label: [0.3, 0.85] },
};

export function serviceAt({ id }: Pick<TownSeat, "id">): Service | undefined {
  return SERVICES[/^seat:(.+)-\d+-\d+$/.exec(id)![1]!];
}

export function hintToServe(seat: TownSeat): ThingHint | null {
  const service = serviceAt(seat);
  if (!service || service.keys.length === 0) return null;
  const [ahead, up] = service.label;
  return { at: [seat.x + Math.sin(seat.yaw) * ahead, seat.floor + up, seat.z + Math.cos(seat.yaw) * ahead], keys: service.keys };
}

export const offerService: Offering = ({ selfId, self: { sittingOnId }, place, props, body }) => {
  const seat = sittingOnId ? place.seatOf(sittingOnId) : null;
  const label = seat && !(isMachine(seat.id) && props.arcadeStore.runAt(seat.id, selfId)) ? hintToServe(seat) : null;
  return label && { label, press: body.standUp };
};
