import type { ThingRequest } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { ThingBearers } from "./bearers.ts";
import { ThingHands } from "./thingHands.ts";
import { ThingStage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

export class Things {
  readonly stage: ThingStage;
  readonly bearers: ThingBearers;
  readonly hands: ThingHands;

  constructor(store: ThingStore, send: (request: ThingRequest) => void, sounds: () => OfficeSoundEngine) {
    this.bearers = new ThingBearers(store);
    this.stage = new ThingStage(store, (avatarId) => this.bearers.carriageOf(avatarId));
    this.hands = new ThingHands(store, this.stage, send, sounds);
  }
}
