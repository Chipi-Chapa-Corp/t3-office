import type { Offering } from "../../offers/offer.ts";

export const LOOKS_AT_SHEET = { zoom: 0.13, pitch: 0.62 } as const;
const STANDING_STILL = 0.4;
const SAYS_ABOVE = 2;

export const offerWhistle: Offering = ({ self, at, feet, place: { flow: { cabs } }, body, props }) => {
  if (self.sittingOnId || !feet || Math.hypot(self.vx, self.vy) > STANDING_STILL || !cabs.isAtKerb(at)) return null;
  const hail = cabs.hail(at);
  return hail && {
    label: { at: [feet.x, feet.y + SAYS_ABOVE, feet.z], keys: [["E", "Whistle for a cab"]] },
    press: () => {
      hail();
      body.whistle();
      props.send({ type: "gesture", gesture: "wave" });
    },
  };
};

export const offerCabRide: Offering = ({ ride, place: { flow: { cabs } }, viewpoint }) => {
  if (ride?.carrier !== cabs) return null;
  const at = viewpoint.caption;
  if (!viewpoint.isInsideHead) return { label: { at, keys: [["E", "Look at the map"]] }, press: () => viewpoint.watch(LOOKS_AT_SHEET, cabs.headingOf(ride.id)) };
  const errand = cabs.pointed;
  if (errand?.take) return { label: { at, keys: [["E", errand.name ? `Drive to ${errand.name}` : "Drive here"]] }, press: errand.take };
  if (errand) return { label: { at, keys: [], note: errand.isHere ? "You are there already" : "The cab cannot turn round here" }, press: null };
  return cabs.doorstep(ride.id) ? null : { label: { at, keys: [["E", "Stop here"]] }, press: () => cabs.stopHere(ride.id) };
};
