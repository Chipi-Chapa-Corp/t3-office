import type { PlacedFurniture } from "@t3-office/protocol";
import type * as THREE from "three";
import type { OfficeScene3DProps } from "../../components/OfficeScene3D.tsx";
import type { Zaplatka } from "../cat/zaplatka.ts";
import type { ElsewhereGate } from "../elsewhere/gate.ts";
import type { MailCorner } from "../mail/mailCorner.ts";
import type { Motors } from "../motoring/motors.ts";
import type { PageBoards } from "../pages/pageBoards.ts";
import type { HandsWorld, ThingHint } from "../things/thingHands.ts";
import type { Things } from "../things/things.ts";
import type { Whiteboards } from "../whiteboard/whiteboards.ts";
import type { Gongs } from "../gong/gongs.ts";
import type { Neighbourhood } from "../world/neighbourhood.ts";
import type { Placement } from "../world/plan.ts";
import type { Carrier, TownSeat } from "../world/seats.ts";
import type { Spot } from "../world/townPlan.ts";
import type { Gaze, Viewpoint } from "../world/viewpoint.ts";
import type { WorldStage } from "../world/worldStage.ts";

type Press = () => void;

export interface Offer {
  readonly label: ThingHint | null;
  readonly press: Press | null;
  readonly lift?: Press | null;
  readonly shines?: string | null;
  readonly also?: Press | null;
}

export interface Self {
  x: number;
  y: number;
  floor: number;
  vx: number;
  vy: number;
  angle: number;
  readonly sittingOnId: string | null;
}

export interface Body {
  readonly tellWhereIAm: () => void;
  readonly carrierOf: (id: string) => Carrier | null;
  readonly getOn: (seat: TownSeat, carrier: Carrier) => void;
  readonly getOff: (doorstep: Spot) => void;
  readonly sitDown: (seat: TownSeat) => void;
  readonly standUp: () => void;
  readonly whistle: () => void;
  readonly aimPaint: () => Press | null;
  readonly lookThrough: (telescope: Placement) => void;
  readonly operate: (item: PlacedFurniture) => void;
}

export interface Surroundings {
  readonly props: OfficeScene3DProps;
  readonly selfId: string;
  readonly self: Self;
  readonly at: Spot;
  readonly body: Body;
  readonly feet: THREE.Vector3 | null;
  readonly isNewlySeated: boolean;
  readonly freeHands: number;
  readonly freeSeat: TownSeat | null;
  readonly ride: { readonly id: string; readonly carrier: Carrier } | null;
  readonly handsWorld: HandsWorld;
  readonly rivalDistance: number;
  readonly aimed: Offer | null;
  readonly furniture: ReadonlyMap<string, PlacedFurniture>;
  readonly things: Things;
  readonly place: Neighbourhood;
  readonly motors: Motors | null;
  readonly stage: WorldStage;
  readonly viewpoint: Viewpoint;
  readonly zaplatka: Zaplatka;
  readonly whiteboards: Whiteboards;
  readonly gongs: Gongs;
  readonly mailCorner: MailCorner | null;
  readonly pageBoards: PageBoards;
  readonly elsewhere: ElsewhereGate;
}

export type Offering = (around: Surroundings) => Offer | null;

interface Doing {
  deedNear(feet: THREE.Vector3, facing: number, gaze: Gaze): { readonly hint: ThingHint; readonly away: number; readonly also?: { press(): void }; press(): void } | null;
}

export function offerNearest({ self, feet, freeSeat, viewpoint }: Surroundings, where: Doing): Offer | null {
  if (!feet || self.sittingOnId) return null;
  const deed = where.deedNear(feet, self.angle, viewpoint);
  const toSeat = freeSeat ? Math.hypot(freeSeat.x - feet.x, freeSeat.z - feet.z) : Infinity;
  return deed && (toSeat > deed.away || viewpoint.missOf(deed.hint.at) < Infinity) ? { label: deed.hint, press: () => deed.press(), also: deed.also?.press } : null;
}

const USE = "E";

export function chooseTag(offers: Iterable<Offer>): { readonly label: ThingHint; readonly shines: string | null; readonly also: Press | null } | null {
  let isTaken = false;
  for (const { label, press, shines = null, also = null } of offers) {
    const keys = label?.keys.filter(([key]) => key !== USE || (press && !isTaken)) ?? [];
    if (label && (keys.length > 0 || label.keys.length === 0 || label.note)) return { label: { ...label, keys }, shines, also };
    isTaken ||= press !== null;
  }
  return null;
}

export function choosePress(offers: Iterable<Offer>): Press | null {
  for (const { press } of offers) if (press) return press;
  return null;
}

export function chooseLift(offers: Iterable<Offer>): Press | null {
  for (const { lift } of offers) if (lift) return lift;
  return null;
}
