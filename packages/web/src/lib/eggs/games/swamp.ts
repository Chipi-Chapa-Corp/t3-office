import type { Placement } from "../../world/plan.ts";
import { above, type Egg, type EggFrame, headingTo, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { Rhythm } from "../rhythm.ts";
import { ALL_STAR, CLANG, sung, WIN, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.shrek_outhouse;
const MOST_MISSES = 4;
const SOULS = 250;
const GREENS = [0x7cc936, 0xb8e858, 0x568228] as const;
const WAITS = ["Occupied!", "This is MY swamp!", "Did you not read the signs?", "Ogres are like onions. Go away!"] as const;
const SLOWER = 1.55;

export class Swamp implements Egg {
  readonly #stage: Stage;
  readonly #outhouse: Placement;
  #offers: readonly Offer[] = [];
  #song: Rhythm | null = null;
  #knocks = 0;
  #clock = 0;

  constructor(stage: Stage, outhouse: Placement) {
    [this.#stage, this.#outhouse] = [stage, outhouse];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    return this.#song && { title: "Some. Body. Once.", beats: this.#song.laneAt(this.#clock), lines: [{ key: "E", text: "Sing every note as it lands" }], bars: [{ label: "His patience", share: 1 - this.#song.missed / MOST_MISSES, color: "#7cc936" }] };
  }

  step({ clock, you }: EggFrame): void {
    this.#clock = clock;
    const isHere = isNear(you, this.#outhouse, REACH);
    if (!isHere) this.#song = null;
    this.#offers = isHere ? [{ at: above(this.#outhouse, UP), reach: REACH, verb: this.#song ? "Sing" : "Knock", press: () => (this.#song ? this.#sing(this.#song) : this.#knock()) }] : [];
    if (!this.#song || !you) return;
    if (this.#song.letPass(clock)) this.#stage.play(WRONG, this.#outhouse);
    if (this.#song.missed >= MOST_MISSES) {
      const heading = headingTo(this.#outhouse, you);
      this.#song = null;
      this.#stage.fling({ x: Math.sin(heading) * 6, y: 3.6, z: Math.cos(heading) * 6 });
      this.#stage.say("OUT OF MY SWAMP!", "The door opened, but not for you");
    } else if (this.#song.isOver) {
      const { good } = this.#song;
      this.#song = null;
      this.#stage.play(WIN, this.#outhouse);
      this.#stage.burst(above(this.#outhouse, 1.4), 30, GREENS);
      this.#stage.purse.earn(Math.round((SOULS * good) / ALL_STAR.length), you);
      this.#stage.say(good === ALL_STAR.length ? "YOU'RE AN ALL STAR" : "NOT BAD, DONKEY", `${good} of ${ALL_STAR.length} notes`);
    }
  }

  #knock(): void {
    this.#stage.play(CLANG, this.#outhouse);
    this.#knocks += 1;
    if (this.#knocks % 3 !== 0) return this.#stage.say("KNOCK KNOCK", WAITS[this.#knocks % WAITS.length]!);
    this.#song = new Rhythm(ALL_STAR.map(([, after]) => after * SLOWER), this.#clock);
    this.#stage.say("FINE. SING IT THEN", "He knows the song better than you do");
  }

  #sing(song: Rhythm): void {
    const beat = song.good + song.missed;
    const hit = song.hit(this.#clock);
    this.#stage.play(hit === "good" ? sung(Math.min(beat, ALL_STAR.length - 1)) : WRONG, this.#outhouse);
    if (hit === "good") this.#stage.burst(above(this.#outhouse, 2.3), 4, GREENS);
  }
}
