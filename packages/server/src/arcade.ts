import fs from "node:fs";
import { type ArcadeRequest, type Champions, ChampionsSchema, type GameName, Run, type RunRecord, type ServerMessage, TICKS_PER_SECOND } from "@t3-office/protocol";
import type { OfficeState } from "./officeState.ts";

const CHAMPIONS_KEPT = 5;
const TICKS_EARLY = 60;

interface Playing {
  readonly run: Run;
  readonly startedAt: number;
}

export class Arcade {
  readonly #file: string | null;
  readonly #office: OfficeState;
  readonly #broadcast: (message: ServerMessage) => void;
  readonly #playing = new Map<string, Playing>();
  #champions: Champions;

  constructor(file: string | null, office: OfficeState, broadcast: (message: ServerMessage) => void) {
    this.#file = file;
    this.#office = office;
    this.#broadcast = broadcast;
    this.#champions = file && fs.existsSync(file) ? ChampionsSchema.parse(JSON.parse(fs.readFileSync(file, "utf8"))) : {};
  }

  get champions(): Champions {
    return this.#champions;
  }

  get runs(): RunRecord[] {
    this.#forgetAbsent();
    return [...this.#playing.values()].map(({ run }) => run.record);
  }

  handle(request: ArcadeRequest, by: string): void {
    if (request.type === "start_run") this.#start(request.machine, request.seed, by);
    else this.#play(request, by);
  }

  #start(machine: string, seed: number, by: string): void {
    if (this.#office.getAvatar(by)?.sittingOnId !== machine) return;
    this.#forgetAbsent();
    const run = new Run({ by, machine, seed, tick: 0, presses: [] });
    this.#playing.set(by, { run, startedAt: Date.now() });
    this.#broadcast({ type: "run_started", run: run.record });
  }

  #play({ tick, presses }: Extract<ArcadeRequest, { type: "play_run" }>, by: string): void {
    const playing = this.#playing.get(by);
    if (!playing || playing.run.game.isOver) return;
    const { run, startedAt } = playing;
    const isTooEarly = tick > ((Date.now() - startedAt) / 1000) * TICKS_PER_SECOND + TICKS_EARLY;
    if (isTooEarly || !run.follows(tick, presses)) {
      this.#playing.delete(by);
      return;
    }
    run.hear(tick, presses);
    for (const _ of run.play(tick));
    this.#broadcast({ type: "run_played", by, tick, presses });
    if (run.game.isOver && run.game.score > 0) this.#enter(run.name, this.#office.getAvatar(by)!.name, run.game.score);
  }

  #enter(game: GameName, name: string, score: number): void {
    const known = this.#champions[game] ?? [];
    const best = Math.max(score, ...known.filter((champion) => champion.name === name).map((champion) => champion.score));
    const table = [...known.filter((champion) => champion.name !== name), { name, score: best }].sort((a, b) => b.score - a.score).slice(0, CHAMPIONS_KEPT);
    if (JSON.stringify(table) === JSON.stringify(known)) return;
    this.#champions = { ...this.#champions, [game]: table };
    this.#broadcast({ type: "champions_changed", champions: this.#champions });
    if (!this.#file) return;
    fs.writeFileSync(`${this.#file}.next`, JSON.stringify(this.#champions), { mode: 0o600 });
    fs.renameSync(`${this.#file}.next`, this.#file);
  }

  #forgetAbsent(): void {
    for (const [by, { run }] of this.#playing) if (this.#office.getAvatar(by)?.sittingOnId !== run.machine) this.#playing.delete(by);
  }
}
