import type { Venue } from "../venue.ts";
import { Aquarium, IN_THE_WATER } from "./aquarium.ts";
import { BackRoom, IN_THE_DARK } from "./backroom.ts";
import { Counter, IN_THE_JAR } from "./counter.ts";
import { Flock, ON_THE_WING } from "./flock.ts";
import { CARRIED, Hands } from "./hands.ts";
import { Herd, IN_THE_MEADOW } from "./herd.ts";
import { furnishPets } from "./layout.ts";
import { Manners } from "./manners.ts";
import { ON_THE_RUN, Runaway } from "./runaway.ts";
import { ON_THE_STAND, Songbird } from "./songbird.ts";
import { ON_THE_LINE, Tortoise } from "./tortoise.ts";
import { IN_THE_RUN, Warren } from "./warren.ts";

export default {
  furnish: () => ({ ...furnishPets(), moving: { ...IN_THE_WATER, ...IN_THE_MEADOW, ...IN_THE_RUN, ...ON_THE_WING, ...ON_THE_RUN, ...ON_THE_LINE, ...ON_THE_STAND, ...IN_THE_DARK, ...IN_THE_JAR, ...CARRIED } }),
  run(room) {
    const [hands, manners] = [new Hands(room), new Manners()];
    const lives = [new Aquarium(room, hands), new Herd(room, hands, manners), new Warren(room, hands, manners), new Flock(room, hands, manners), new Runaway(room, hands, manners), new Tortoise(room, hands), new Songbird(room), new BackRoom(room, hands, manners), new Counter(room, hands)];
    return {
      step(moment) {
        manners.step(moment);
        hands.step(moment);
        for (const life of lives) life.step(moment);
      },
    };
  },
} satisfies Venue;
