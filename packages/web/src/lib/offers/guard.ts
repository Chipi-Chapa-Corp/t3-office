import { getVakhterBoothRect, WORLD_SCALE } from "@t3-office/protocol";
import type { Offering } from "./offer.ts";

const REACH = 2.4;
const HINT_HEIGHT = 2.05;

export const offerGuard: Offering = ({ self, at: [x, z], props: { layout, onSelectVakhter } }) => {
  const { x: left, y: top, w, h } = getVakhterBoothRect(layout.hallwayRect);
  const [boothX, boothZ] = [(left + w / 2) * WORLD_SCALE, (top + h / 2) * WORLD_SCALE];
  if (self.sittingOnId || !onSelectVakhter || Math.hypot(boothX - x, boothZ - z) > REACH) return null;
  return { label: { title: "Vakhter", at: [boothX, HINT_HEIGHT, boothZ], keys: [["E", "Talk"]] }, press: onSelectVakhter };
};
