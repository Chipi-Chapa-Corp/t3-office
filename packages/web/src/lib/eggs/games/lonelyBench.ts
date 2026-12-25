import type { Placement } from "../../world/plan.ts";
import { above, type Egg, type EggFrame, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { MUNCH, SIP, WIN } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.sad_keanu_snack;
const NOTE = "cheer";
const NEEDS = 4;
const FORGETS_AFTER = 1200;
const SOULS = 350;
const THANKS = ["Whoa.", "You did not have to do that.", "Nobody has brought me one of these before.", "I know what I would like to say, and it is thank you."] as const;

export class LonelyBench implements Egg {
  readonly #stage: Stage;
  readonly #snack: Placement;
  #offers: readonly Offer[] = [];
  #brought: readonly string[] = [];
  #isHere = false;

  constructor(stage: Stage, snack: Placement) {
    [this.#stage, this.#snack] = [stage, snack];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    return this.#isHere ? { title: "Somebody sat here alone", lines: [{ text: `Bring ${NEEDS} different things to share` }, ...this.#brought.map((kind) => ({ text: kind, isDone: true }))], bars: [{ label: "Spirits", share: this.#brought.length / NEEDS, color: "#f0a0a0" }] } : null;
  }

  step({ clock, you }: EggFrame): void {
    this.#isHere = isNear(you, this.#snack, REACH);
    const note = this.#stage.notes.read(NOTE);
    this.#brought = note && clock - note.at / 1000 < FORGETS_AFTER ? note.work.split(",") : [];
    const kind = you?.holding?.split(":")[0]!.slice(0, 14);
    const canShare = this.#isHere && kind !== undefined && !this.#brought.includes(kind) && this.#brought.length < NEEDS;
    this.#offers = canShare ? [{ at: above(this.#snack, UP), reach: REACH, verb: "Leave it here to share", isGift: true, press: () => this.#share(kind, you!.holding!) }] : [];
  }

  #share(kind: string, id: string): void {
    const brought = [...this.#brought, kind];
    this.#stage.useUp(id);
    this.#stage.notes.write(NOTE, brought.join(","));
    this.#stage.play(brought.length % 2 ? MUNCH : SIP, this.#snack);
    if (brought.length < NEEDS) return this.#stage.say("SOMEBODY SMILES", THANKS[brought.length - 1]!);
    this.#stage.play(WIN, this.#snack);
    this.#stage.purse.earn(SOULS, this.#snack);
    this.#stage.say("YOU'RE BREATHTAKING", "You are all breathtaking");
  }
}
