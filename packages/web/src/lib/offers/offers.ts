import { offerCat } from "../cat/zaplatka.ts";
import { offerEgg, offerGift } from "../eggs/offer.ts";
import { offerElsewhere } from "../elsewhere/gate.ts";
import { offerLetter } from "../mail/offerLetter.ts";
import { offerLocked } from "../motoring/doorKeys.ts";
import { offerWinding } from "../motoring/windUp.ts";
import { offerPage } from "../pages/pageBoards.ts";
import { offerPaint, offerThing } from "../things/thingOffers.ts";
import { offerDeed, offerVenueKeys } from "../venues/venues.ts";
import { offerWhiteboard } from "../whiteboard/whiteboards.ts";
import { offerHandle } from "../world/cellar/cellarParty.ts";
import { offerTelescope } from "../world/lookout.ts";
import { offerNotice, offerRide, offerSeat } from "../world/seats.ts";
import { offerService } from "../world/services.ts";
import { offerMirror } from "../world/worldStage.ts";
import { offerFurniture, offerSharedSeat } from "./furniture.ts";
import type { Offer, Offering, Surroundings } from "./offer.ts";

export const OFFERINGS: readonly Offering[] = [
  offerSharedSeat,
  offerRide,
  offerService,
  offerVenueKeys,
  offerCat,
  offerGift,
  offerWinding,
  offerThing,
  offerPaint,
  offerHandle,
  offerElsewhere,
  offerDeed,
  offerSeat,
  offerLocked,
  offerMirror,
  offerLetter,
  offerWhiteboard,
  offerPage,
  offerTelescope,
  offerEgg,
  offerNotice,
  offerFurniture,
];

export function* offersAround(around: Surroundings): Generator<Offer> {
  for (const offering of OFFERINGS) {
    const offer = offering(around);
    if (offer) yield offer;
  }
}
