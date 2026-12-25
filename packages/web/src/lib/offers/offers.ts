import { offerCat } from "../cat/zaplatka.ts";
import { offerEgg, offerGift as offerEggGift } from "../eggs/offer.ts";
import { offerElsewhere } from "../elsewhere/gate.ts";
import { offerLetter } from "../mail/offerLetter.ts";
import { offerLocked } from "../motoring/doorKeys.ts";
import { offerWinding } from "../motoring/windUp.ts";
import { offerPage } from "../pages/pageBoards.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { offerGift } from "../things/giving.ts";
import { offerPaint, offerThing } from "../things/thingOffers.ts";
import { offerDeed, offerHandiwork, offerVenueKeys } from "../venues/venues.ts";
import { offerWhiteboard } from "../whiteboard/whiteboards.ts";
import { offerCabRide, offerWhistle } from "../world/cabs/cabOffers.ts";
import { offerGong } from "../gong/gongs.ts";
import { offerHandle } from "../world/cellar/cellarParty.ts";
import { offerTelescope } from "../world/lookout.ts";
import { offerNotice, offerRide, offerSeat } from "../world/seats.ts";
import { offerService } from "../world/services.ts";
import { offerMirror } from "../world/worldStage.ts";
import { offerAimed, offerFurniture, offerGettingUp, offerSharedSeat } from "./furniture.ts";
import { offerGuard } from "./guard.ts";
import type { Offer, Offering, Surroundings } from "./offer.ts";

export const OFFERINGS: readonly Offering[] = [
  offerSharedSeat,
  offerCabRide,
  offerRide,
  offerService,
  offerVenueKeys,
  offerCat,
  offerHandiwork,
  offerEggGift,
  offerGift,
  offerWinding,
  offerThing,
  offerAimed,
  offerPaint,
  offerGuard,
  offerHandle,
  offerElsewhere,
  offerDeed,
  offerSeat,
  offerLocked,
  offerMirror,
  offerLetter,
  offerWhiteboard,
  offerGong,
  offerPage,
  offerTelescope,
  offerEgg,
  offerWhistle,
  offerNotice,
  offerGettingUp,
  offerFurniture,
];

const spotOf = ({ at: [x, , z] }: ThingHint) => ({ x, z });

function findSeen(around: Surroundings): Offer | null {
  const { viewpoint, self, aimed } = around;
  if (!viewpoint.isFirstPerson || self.sittingOnId) return null;
  const inHands = offerThing({ ...around, rivalDistance: 0 });
  if (inHands?.press) return inHands.shines ? inHands : null;
  const seen = OFFERINGS.flatMap((offering) => {
    const offer = offering === offerThing ? null : offering(around);
    const miss = offer?.press && offer.label ? viewpoint.missOf(offer.label.at) : Infinity;
    return offer && miss < Infinity ? [{ offer, miss }] : [];
  });
  return seen.toSorted((a, b) => a.miss - b.miss)[0]?.offer ?? aimed;
}

export function* offersAround(around: Surroundings): Generator<Offer> {
  const seen = findSeen(around);
  if (seen) yield seen;
  for (const offering of OFFERINGS) {
    const offer = offering(around);
    if (offer && (around.self.sittingOnId || !offer.label || around.viewpoint.isAhead(spotOf(offer.label)))) yield offer;
  }
}
