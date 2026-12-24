import { z } from "zod";
import { Claw } from "./claw.ts";
import type { Game } from "./game.ts";
import { MoonCat } from "./moonCat.ts";
import { MoonStep } from "./moonStep.ts";

const LARGEST_SEED = 2147483646;
const MOST_BUTTONS = 31;
const MOST_PRESSES = 64;
const MACHINE = /^seat:(?:[a-z-]{1,24}-)?(moon_cat_cabinet|dance_machine|claw_machine)-\d{1,3}-1$/;

export const GameNameSchema = z.enum(["moon_cat", "moon_step", "claw"]);
export type GameName = z.infer<typeof GameNameSchema>;

const NAMES: Readonly<Record<string, GameName>> = { moon_cat_cabinet: "moon_cat", dance_machine: "moon_step", claw_machine: "claw" };

export const MachineIdSchema = z.string().regex(MACHINE);

const tick = z.number().int().nonnegative();
const PressSchema = z.tuple([tick, z.number().int().min(0).max(MOST_BUTTONS)]);
export type Press = z.infer<typeof PressSchema>;

export const RunSchema = z.object({
  by: z.string(),
  machine: MachineIdSchema,
  seed: z.number().int().min(1).max(LARGEST_SEED),
  tick,
  presses: z.array(PressSchema),
});
export type RunRecord = z.infer<typeof RunSchema>;

export const ChampionSchema = z.object({ name: z.string(), score: z.number().int().positive() });
export type Champion = z.infer<typeof ChampionSchema>;
export const ChampionsSchema = z.record(GameNameSchema, z.array(ChampionSchema));
export type Champions = z.infer<typeof ChampionsSchema>;

export const StartRunSchema = z.object({ type: z.literal("start_run"), machine: MachineIdSchema, seed: RunSchema.shape.seed });
export const PlayRunSchema = z.object({ type: z.literal("play_run"), tick, presses: z.array(PressSchema).max(MOST_PRESSES) });
export type ArcadeRequest = z.infer<typeof StartRunSchema> | z.infer<typeof PlayRunSchema>;

export const RunStartedSchema = z.object({ type: z.literal("run_started"), run: RunSchema });
export const RunPlayedSchema = PlayRunSchema.extend({ type: z.literal("run_played"), by: z.string() });
export const ChampionsChangedSchema = z.object({ type: z.literal("champions_changed"), champions: ChampionsSchema });
export type ArcadeNews = z.infer<typeof RunStartedSchema> | z.infer<typeof RunPlayedSchema> | z.infer<typeof ChampionsChangedSchema>;

export function isMachine(seat: string): boolean {
  return MACHINE.test(seat);
}

export function gameOf(machine: string): GameName {
  return NAMES[MACHINE.exec(machine)![1]!]!;
}

function createGame(name: GameName, seed: number): Game {
  if (name === "claw") return new Claw(seed);
  return name === "moon_cat" ? new MoonCat(seed) : new MoonStep();
}

export class Run {
  readonly by: string;
  readonly machine: string;
  readonly seed: number;
  readonly name: GameName;
  readonly game: Game;
  readonly #presses: Press[] = [];
  #heardUntil = 0;
  #next = 0;
  #buttons = 0;

  constructor({ by, machine, seed, tick, presses }: RunRecord) {
    this.by = by;
    this.machine = machine;
    this.seed = seed;
    this.name = gameOf(machine);
    this.game = createGame(this.name, seed);
    this.hear(tick, presses);
  }

  get heardUntil(): number {
    return this.#heardUntil;
  }

  get record(): RunRecord {
    return { by: this.by, machine: this.machine, seed: this.seed, tick: this.#heardUntil, presses: [...this.#presses] };
  }

  hear(tick: number, presses: readonly Press[]): void {
    this.#presses.push(...presses);
    this.#heardUntil = tick;
  }

  follows(tick: number, presses: readonly Press[]): boolean {
    return [...presses.map(([at]) => at), tick].every((at, i, all) => at >= (all[i - 1] ?? this.#heardUntil));
  }

  *play(until: number): Generator<number> {
    const { game } = this;
    while (game.tick < Math.min(until, this.#heardUntil) && !game.isOver) {
      while (this.#presses[this.#next] && this.#presses[this.#next]![0] <= game.tick) {
        this.#buttons = this.#presses[this.#next]![1];
        this.#next += 1;
      }
      game.step(this.#buttons);
      yield game.events;
    }
  }
}
