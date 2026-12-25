import { type FurnitureKind, type PlacedFurniture, WORLD_SCALE } from "@t3-office/protocol";
import { SITTABLE_FURNITURE } from "../collisions.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { Offering } from "./offer.ts";

const STRUCK_BY_HAND: FurnitureKind = "gong";
const SHARED: ReadonlySet<FurnitureKind> = new Set(["meeting_table", "sofa"]);
const FREE_TO_USE: ReadonlySet<FurnitureKind> = new Set([...SITTABLE_FURNITURE, "whiteboard", "arcade", "ping_pong", "chess_table", "synth_station"]);
const GETS_UP: ThingHint["keys"] = [["W A S D", "Get up"]];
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
  gong: ["Strike the gong", "Strike the gong"],
};
const REACH = { seated: 118, standing: 96 } as const;

export const offerSharedSeat: Offering = ({ self, furniture, body }) => {
  const seat = self.sittingOnId ? furniture.get(self.sittingOnId) : undefined;
  return seat && SHARED.has(seat.kind) ? { label: null, press: () => body.operate(seat) } : null;
};

export function hintToUse({ kind, x, y, lit }: PlacedFurniture, isRoomOpen: boolean): ThingHint | null {
  const verbs = isRoomOpen || FREE_TO_USE.has(kind) ? VERBS[kind] : null;
  return verbs && { at: [x * WORLD_SCALE, HINT_HEIGHT, y * WORLD_SCALE], keys: [["E", verbs[lit ? 0 : 1]]] };
}

export const offerGettingUp: Offering = ({ self, furniture, isNewlySeated, viewpoint }) =>
  isNewlySeated && self.sittingOnId && furniture.has(self.sittingOnId) ? { label: { at: viewpoint.caption, keys: GETS_UP }, press: null } : null;

export const offerAimed: Offering = ({ aimed }) => aimed;

export const offerFurniture: Offering = ({ self, furniture, viewpoint, body }) => {
  if (viewpoint.isFirstPerson) return null;
  let nearest: PlacedFurniture | null = null;
  let least: number = self.sittingOnId ? REACH.seated : REACH.standing;
  for (const item of furniture.values()) {
    if (item.kind === STRUCK_BY_HAND || (SITTABLE_FURNITURE.has(item.kind) && !SHARED.has(item.kind))) continue;
    const away = Math.hypot(item.x - self.x, item.y - self.y);
    if (away < least) [nearest, least] = [item, away];
  }
  const item = nearest;
  return item && { label: null, press: () => body.operate(item) };
};
