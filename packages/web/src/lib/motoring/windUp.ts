import type { Offering } from "../offers/offer.ts";
import { GOOD_KINDS } from "../things/goodKinds.ts";

const ABOVE_THE_KEY = 0.75;

export const offerWinding: Offering = ({ self, at, motors, things: { hands }, handsWorld }) => {
  if (!motors || self.sittingOnId) return null;
  const near = motors.keyholeNear(at);
  if (!near) return null;
  const { motor, spring } = near;
  const { x, y, z } = motor.keyhole;
  const spot = [x, y + ABOVE_THE_KEY, z] as const;
  if (spring.hasKey) return spring.isFull ? null : { label: { at: spot, keys: [["E", "Wind it up"]] }, press: () => motors.crank(motor) };
  if (!hands.carries(GOOD_KINDS.winding_key.name, handsWorld)) return { label: { at: spot, keys: [], note: "A keyhole as big as a hand" }, press: null };
  const press = () => {
    hands.useUp(handsWorld);
    motors.crank(motor);
  };
  return { label: { at: spot, keys: [["E", "Put the key in"]] }, press };
};
