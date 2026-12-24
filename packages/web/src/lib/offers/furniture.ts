import { type FurnitureKind, type PlacedFurniture, WORLD_SCALE } from "@t3-office/protocol";
import { SITTABLE_FURNITURE } from "../collisions.ts";
import type { Body, Offer, Offering } from "./offer.ts";

const SHARED: ReadonlySet<FurnitureKind> = new Set(["meeting_table", "sofa"]);
const HINT_HEIGHT = 1.2;
const VERBS: Readonly<Record<FurnitureKind, readonly [lit: string, dark: string] | null>> = {
  sofa: ["Sit down", "Sit down"],
  armchair: ["Sit down", "Sit down"],
  beanbag: ["Sit down", "Sit down"],
  lounge_bench: ["Sit down", "Sit down"],
  meeting_table: ["Sit down", "Sit down"],
  coffee_table: null,
  plant: ["Shake the leaves", "Shake the leaves"],
  bookshelf: ["Leaf through a book", "Leaf through a book"],
  espresso_bar: ["Make a coffee", "Make a coffee"],
  arcade: ["Play", "Play"],
  slot_machine: ["Pull the lever", "Pull the lever"],
  floor_lamp: ["Switch off", "Switch on"],
  table_lamp: ["Switch off", "Switch on"],
  neon_sign: ["Switch off", "Switch on"],
  jukebox: ["Stop the record", "Play the record"],
  whiteboard: ["Draw on the board", "Draw on the board"],
  ping_pong: ["Play ping pong", "Play ping pong"],
  aquarium: ["Feed the fish", "Feed the fish"],
  fireplace: ["Put out the fire", "Light the fire"],
  chess_table: ["Play chess", "Play chess"],
  vending_machine: ["Buy a soda", "Buy a soda"],
  synth_station: ["Play the synth", "Play the synth"],
  spray_rack: null,
  ride_rack: null,
  mop_bucket: ["Take the mop", "Take the mop"],
};
const REACH = { seated: 118, standing: 96 } as const;

export const offerSharedSeat: Offering = ({ self, furniture, body }) => {
  const seat = self.sittingOnId ? furniture.get(self.sittingOnId) : undefined;
  return seat && SHARED.has(seat.kind) ? { label: null, press: () => body.operate(seat) } : null;
};

function offerAimed({ aimFurniture }: Body): Offer | null {
  const aimed = aimFurniture();
  const verbs = aimed && VERBS[aimed.item.kind];
  if (!verbs) return null;
  const { x, y, lit } = aimed.item;
  return { label: { at: [x * WORLD_SCALE, HINT_HEIGHT, y * WORLD_SCALE], keys: [["E", verbs[lit ? 0 : 1]]] }, press: aimed.use };
}

export const offerFurniture: Offering = ({ self, furniture, viewpoint, body }) => {
  if (viewpoint.isFirstPerson) return offerAimed(body);
  let nearest: PlacedFurniture | null = null;
  let least: number = self.sittingOnId ? REACH.seated : REACH.standing;
  for (const item of furniture.values()) {
    if (SITTABLE_FURNITURE.has(item.kind) && !SHARED.has(item.kind)) continue;
    const away = Math.hypot(item.x - self.x, item.y - self.y);
    if (away < least) [nearest, least] = [item, away];
  }
  const item = nearest;
  return item && { label: null, press: () => body.operate(item) };
};
