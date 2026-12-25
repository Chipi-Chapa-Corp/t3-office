import type { Placement } from "../../world/plan.ts";
import { above, type Choice, type Egg, type EggFrame, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { PAT, TILL, WIN, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.change_my_mind_desk;
const KNOWN = "retorts";
const ROUNDS = 3;
const SOULS = 280;
const SHOWN = 4;

const BOUTS = [
  { claim: "Tabs are better than spaces.", retort: "Then why does your diff look like a staircase?" },
  { claim: "It works on my machine.", retort: "Wonderful. We'll ship your machine." },
  { claim: "Tests only slow me down.", retort: "So do brakes, until the first corner." },
  { claim: "I'll write the documentation later.", retort: "Later has been your co-author for years." },
  { claim: "We should rewrite it from scratch.", retort: "Good. The scratch is what we have now." },
  { claim: "Deploying on a Friday is perfectly safe.", retort: "So says everybody with no plans for Saturday." },
  { claim: "One more prompt will fix it.", retort: "That is what the last forty prompts said." },
  { claim: "Pineapple belongs on pizza.", retort: "And you belong in a kitchen under supervision." },
] as const;

const pick = <T>(all: readonly T[]): T => all[Math.floor(Math.random() * all.length)]!;

export class Debate implements Egg {
  readonly #stage: Stage;
  readonly #desk: Placement;
  #offers: readonly Offer[] = [];
  #bout: { readonly claim: number; readonly answers: readonly number[] } | null = null;
  #won = 0;
  #lost = 0;
  #asked: number[] = [];

  constructor(stage: Stage, desk: Placement) {
    [this.#stage, this.#desk] = [stage, desk];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#bout ? this.#bout.answers.map((answer, i) => ({ digit: i + 1, press: () => this.#reply(answer) })) : [];
  }

  get hud(): Hud | null {
    if (!this.#bout) return null;
    const { claim, answers } = this.#bout;
    return { title: BOUTS[claim]!.claim, lines: answers.map((answer, i) => ({ key: String(i + 1), text: answer < 0 ? "I am rubber, you are glue." : BOUTS[answer]!.retort })), bars: [{ label: `You ${this.#won}, the desk ${this.#lost}`, share: this.#won / ROUNDS, color: "#f8fafc" }] };
  }

  step({ you }: EggFrame): void {
    const isHere = isNear(you, this.#desk, REACH);
    if (!isHere) this.#bout = null;
    this.#offers = isHere && !this.#bout ? [{ at: above(this.#desk, UP), reach: REACH, verb: "Change their mind", press: () => this.#sit() }] : [];
  }

  get #known(): readonly number[] {
    return (this.#stage.memory.read(KNOWN) ?? "").split("").map(Number);
  }

  #sit(): void {
    [this.#won, this.#lost, this.#asked] = [0, 0, []];
    this.#stage.say("CHANGE MY MIND", "Lose an argument and you will remember what beat you");
    this.#claim();
  }

  #claim(): void {
    const claim = pick(BOUTS.map((_, i) => i).filter((i) => !this.#asked.includes(i)));
    const known = this.#known.toSorted(() => Math.random() - 0.5);
    const fitting = known.filter((retort) => retort === claim);
    const answers = [...fitting, ...known.filter((retort) => retort !== claim).slice(0, SHOWN - 1 - fitting.length), -1].toSorted(() => Math.random() - 0.5);
    this.#asked.push(claim);
    this.#bout = { claim, answers };
    this.#stage.play(PAT, this.#desk);
  }

  #reply(answer: number): void {
    const { claim } = this.#bout!;
    if (answer === claim) {
      this.#won += 1;
      this.#stage.play(TILL, this.#desk);
    } else {
      this.#lost += 1;
      this.#stage.play(WRONG, this.#desk);
      if (!this.#known.includes(claim)) this.#stage.memory.write(KNOWN, [...this.#known, claim].join(""));
      this.#stage.say("THE DESK ANSWERS ITSELF", BOUTS[claim]!.retort);
    }
    if (this.#won === ROUNDS) return this.#finish("MIND CHANGED", "They fold up the table and rethink their life", true);
    if (this.#lost === ROUNDS) return this.#finish("MIND UNCHANGED", `You know ${this.#known.length} of ${BOUTS.length} answers now`, false);
    this.#claim();
  }

  #finish(title: string, subtitle: string, isWon: boolean): void {
    this.#bout = null;
    this.#stage.say(title, subtitle);
    if (!isWon) return;
    this.#stage.play(WIN, this.#desk);
    this.#stage.purse.earn(SOULS, this.#desk);
  }
}
