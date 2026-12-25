import type { Placement } from "../../world/plan.ts";
import { above, type Bearing, type Egg, type EggFrame, type Hud, isNear, type Offer, speedOf, type Stage } from "../egg.ts";
import { MUNCH, WIN } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.forrest_gump_case;
const TASTED = "tasted";
const RECORD = "run-record";
const LASTS = 25;
const SOULS = 300;
const RUN = { above: 5, stopsAfter: 1.1, warmsUp: 40, most: 0.8, waits: 6 } as const;

const FILLINGS: readonly { readonly name: string; readonly says: string; readonly bearing: Partial<Bearing>; readonly leaps?: true }[] = [
  { name: "NOUGAT", says: "Your head feels important", bearing: { head: 2.3 } },
  { name: "MARSHMALLOW", says: "You weigh about as much as a feather", bearing: { gravity: 0.28 } },
  { name: "CHILLI", says: "Hot. Hot! HOT!", bearing: { pace: 1.45 }, leaps: true },
  { name: "TOFFEE", says: "Everything sticks", bearing: { pace: 0.55 } },
  { name: "BITE SIZE", says: "Your head feels unimportant", bearing: { head: 0.45 } },
  { name: "ESPRESSO", says: "Run, Forrest! Run!", bearing: {} },
];
const RUNS = FILLINGS.length - 1;

export class Chocolates implements Egg {
  readonly #stage: Stage;
  readonly #box: Placement;
  #offers: readonly Offer[] = [];
  #eaten: { readonly filling: number; readonly at: number } | null = null;
  #run: { metres: number; readonly from: number; stoppedFor: number } | null = null;
  #left: number[] = [];
  #clock = 0;
  #leaptAt = 0;

  constructor(stage: Stage, box: Placement) {
    [this.#stage, this.#box] = [stage, box];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    if (this.#run) return { title: `${Math.round(this.#run.metres)} m`, lines: [{ text: "Keep running. Do not stop" }, { text: this.#record ? `${this.#record.name} once ran ${this.#record.metres} m` : "Nobody has run from here yet" }] };
    return this.#eaten ? { title: FILLINGS[this.#eaten.filling]!.name, lines: [{ text: `${this.#tasted.length} of ${FILLINGS.length} fillings tasted` }], bars: [{ label: "Wears off", share: 1 - (this.#clock - this.#eaten.at) / LASTS, color: "#c98a45" }] } : null;
  }

  get bearing(): Partial<Bearing> {
    if (this.#run) return { pace: 1 + RUN.most * Math.min(1, this.#run.metres / (RUN.warmsUp * 10)) };
    return this.#eaten ? FILLINGS[this.#eaten.filling]!.bearing : {};
  }

  step({ clock, dt, you }: EggFrame): void {
    this.#clock = clock;
    const isBusy = this.#eaten !== null || this.#run !== null;
    this.#offers = isNear(you, this.#box, REACH) && !isBusy ? [{ at: above(this.#box, UP), reach: REACH, verb: "Take one, unseen", press: () => this.#take() }] : [];
    if (!you) return;
    if (this.#eaten && clock - this.#eaten.at > LASTS) this.#eaten = null;
    if (this.#eaten && FILLINGS[this.#eaten.filling]!.leaps && !you.isUp && clock - this.#leaptAt > 0.9) {
      this.#leaptAt = clock;
      this.#stage.leap({ x: you.vx, y: 6.5, z: you.vz });
      this.#stage.burst(above(you, 1.5), 5, [0xff4518, 0xffdc6b]);
    }
    if (!this.#run) return;
    const speed = speedOf(you);
    this.#run.metres += speed * dt;
    this.#run.stoppedFor = speed > RUN.above || clock - this.#run.from < RUN.waits ? 0 : this.#run.stoppedFor + dt;
    if (this.#run.stoppedFor > RUN.stopsAfter) this.#stop(Math.round(this.#run.metres), you.name);
  }

  fell(): void {
    if (this.#run) this.#run.stoppedFor = Infinity;
  }

  get #tasted(): readonly number[] {
    return (this.#stage.memory.read(TASTED) ?? "").split("").map(Number);
  }

  get #record(): { readonly metres: number; readonly name: string } | null {
    const work = this.#stage.notes.read(RECORD)?.work;
    return work ? { metres: parseInt(work, 10), name: work.slice(work.indexOf(" ") + 1) } : null;
  }

  #take(): void {
    if (this.#left.length === 0) this.#left = FILLINGS.map((_, i) => i).toSorted(() => Math.random() - 0.5);
    const filling = this.#left.pop()!;
    const { name, says } = FILLINGS[filling]!;
    if (filling === RUNS) this.#run = { metres: 0, from: this.#clock, stoppedFor: 0 };
    else this.#eaten = { filling, at: this.#clock };
    this.#stage.play(MUNCH, this.#box);
    this.#stage.say(name, says);
    if (this.#tasted.includes(filling)) return;
    this.#stage.memory.write(TASTED, [...this.#tasted, filling].join(""));
    if (this.#tasted.length < FILLINGS.length) return;
    this.#stage.play(WIN, this.#box);
    this.#stage.purse.earn(SOULS, this.#box);
  }

  #stop(metres: number, name: string): void {
    this.#run = null;
    const record = this.#record?.metres ?? 0;
    if (metres > record) this.#stage.notes.write(RECORD, `${metres} ${name.replace(/[^ -~]/g, "").slice(0, 24) || "Somebody"}`);
    this.#stage.purse.earn(Math.round(metres / 5), this.#box);
    this.#stage.say("I'M PRETTY TIRED", metres > record ? `${metres} m, and nobody has ever run further` : `${metres} m. I think I'll go home now`);
  }
}
