import type { Placement } from "../../world/plan.ts";
import { above, type Egg, type EggFrame, headingTo, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { CRACKLE, SIP, WIN } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.this_is_fine_dog;
const BURNS_FOR = 45;
const CUP = 9;
const CALMS = 0.32;
const PANIC = { first: 0.03, last: 0.125 } as const;
const SOULS = 220;
const FLAMES = [0xff7b24, 0xffe054, 0xff3b1f] as const;
const THOUGHTS = ["This is fine.", "I'm okay with the events that are unfolding currently.", "That's okay, things are going to be okay.", "The coffee is still hot, at least."] as const;

export class OnFire implements Egg {
  readonly #stage: Stage;
  readonly #dog: Placement;
  #offers: readonly Offer[] = [];
  #since: number | null = null;
  #calm = 1;
  #sips = CUP;
  #flamedAt = 0;
  #clock = 0;

  constructor(stage: Stage, dog: Placement) {
    [this.#stage, this.#dog] = [stage, dog];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    if (this.#since === null) return null;
    const fire = (this.#clock - this.#since) / BURNS_FOR;
    return {
      title: THOUGHTS[Math.min(THOUGHTS.length - 1, Math.floor(fire * THOUGHTS.length))]!,
      bars: [
        { label: "Fire", share: fire, color: "#ff7b24" },
        { label: "Calm", share: this.#calm, color: "#5ce1ff" },
        { label: `Coffee, ${this.#sips} sips`, share: this.#sips / CUP, color: "#c9a26a" },
      ],
    };
  }

  step({ clock, dt, you }: EggFrame): void {
    this.#clock = clock;
    const isHere = isNear(you, this.#dog, REACH);
    if (!isHere && this.#since !== null) {
      this.#since = null;
      this.#stage.say("SENSIBLE", "Most people leave when the ceiling burns");
    }
    this.#offers = isHere ? [{ at: above(this.#dog, UP), reach: REACH, verb: this.#since === null ? "Sit with the dog" : "Sip", press: () => (this.#since === null ? this.#sit() : this.#sip()) }] : [];
    if (this.#since === null || !you) return;
    const fire = (clock - this.#since) / BURNS_FOR;
    this.#calm -= (PANIC.first + (PANIC.last - PANIC.first) * fire) * dt;
    if (clock - this.#flamedAt > 0.16 - fire * 0.11) {
      this.#flamedAt = clock;
      const [turn, far] = [Math.random() * Math.PI * 2, 0.5 + Math.random() * (0.4 + fire * 1.5)];
      const at = { x: this.#dog.x + Math.sin(turn) * far, y: this.#dog.y, z: this.#dog.z + Math.cos(turn) * far };
      this.#stage.burst(at, 1 + Math.round(fire * 2), FLAMES);
      if (Math.random() < 0.25) this.#stage.play(CRACKLE, at);
    }
    if (this.#calm <= 0) {
      const heading = headingTo(this.#dog, you);
      this.#since = null;
      this.#stage.fling({ x: Math.sin(heading) * 4, y: 3, z: Math.cos(heading) * 4 });
      this.#stage.say("THIS IS NOT FINE", "You ran out of calm before the room ran out of wood");
    } else if (fire >= 1) {
      const left = this.#sips;
      this.#since = null;
      this.#stage.play(WIN, you);
      this.#stage.purse.earn(SOULS + left * 40, you);
      this.#stage.say("THIS WAS FINE", left > 0 ? `and there is coffee for ${left} more sips` : "The last sip was the best one");
    }
  }

  #sit(): void {
    [this.#since, this.#calm, this.#sips] = [this.#clock, 1, CUP];
    this.#stage.play(CRACKLE, this.#dog);
  }

  #sip(): void {
    if (this.#sips === 0) return;
    this.#sips -= 1;
    this.#calm = Math.min(1, this.#calm + CALMS);
    this.#stage.play(SIP, this.#dog);
  }
}
