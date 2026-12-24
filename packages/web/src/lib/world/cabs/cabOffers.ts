import type { Offering } from "../../offers/offer.ts";

export const LOOKS_AT_SHEET = { zoom: 0.13, pitch: 0.62 } as const;
const STANDING_STILL = 0.4;
const SAYS_ABOVE = 2;

export const offerCab: Offering = ({ self, at, ride, freeSeat, feet, place: { flow }, viewpoint, body, props }) => {
  const { cabs } = flow;
  if (ride?.carrier !== cabs) {
    if (ride || self.sittingOnId || freeSeat || !feet || Math.hypot(self.vx, self.vy) > STANDING_STILL || !cabs.isAtKerb(at)) return null;
    const order = cabs.hail(at);
    return order && {
      label: { at: [feet.x, feet.y + SAYS_ABOVE, feet.z], keys: [["E", "Whistle for a cab"]] },
      press: () => {
        cabs.whistle(order);
        props.soundEngine.playWhistle();
        props.send({ type: "gesture", gesture: "wave" });
      },
    };
  }
  const { caption } = viewpoint;
  if (!viewpoint.isInsideHead) return { label: { at: caption, keys: [["E", "Look at the map"]] }, press: () => viewpoint.watch(LOOKS_AT_SHEET, cabs.headingOf(ride.id)) };
  const errand = cabs.pointed;
  if (errand) return { label: { at: caption, keys: [["E", errand.name ? `Drive to ${errand.name}` : "Drive here"]] }, press: errand.take };
  if (cabs.doorstep(ride.id)) return null;
  return { label: { at: caption, keys: [["E", "Stop here"]] }, press: () => cabs.stopHere(ride.id) };
};
