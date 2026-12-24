import { type ArcadeNews, type ArcadeRequest, type Champion, type Champions, type GameName, type Press, Run, type RunRecord, TICKS_PER_SECOND } from "@t3-office/protocol";

const NEWS_EVERY = 12;
const DELAY = 14;
const CATCH_UP_WITHIN = 40;
const JUMP_AHEAD_FROM = 150;
const LONGEST_FRAME = 0.1;
const SILENT_MS = 1500;
const REST_MS = 700;
const FAREWELL_MS = 6000;
const LARGEST_SEED = 2147483646;

export class LiveRun {
  readonly run: Run;
  readonly isOwn: boolean;
  #position: number;
  #heardAt = performance.now();

  constructor(record: RunRecord, isOwn: boolean) {
    this.run = new Run(record);
    this.isOwn = isOwn;
    this.#position = record.tick;
  }

  get isLive(): boolean {
    return this.isOwn || performance.now() - this.#heardAt < (this.run.game.isOver ? FAREWELL_MS : SILENT_MS);
  }

  hear(tick: number, presses: readonly Press[]): void {
    this.run.hear(tick, presses);
    this.#heardAt = performance.now();
  }

  live(dt: number): number {
    const behind = this.run.heardUntil - this.#position;
    if (this.isOwn || behind > JUMP_AHEAD_FROM) this.#position = this.run.heardUntil;
    else this.#position = Math.min(this.run.heardUntil, this.#position + dt * TICKS_PER_SECOND * (1 + (behind - DELAY) / CATCH_UP_WITHIN));
    let events = 0;
    for (const happened of this.run.play(Math.floor(this.#position))) events |= happened;
    return events;
  }
}

export class ArcadeStore {
  readonly #runs = new Map<string, LiveRun>();
  readonly #send: (request: ArcadeRequest) => void;
  #champions: Champions = {};
  #own: LiveRun | null = null;
  #buttons = 0;
  #sinceTick = 0;
  #untold: Press[] = [];
  #toldUntil = 0;
  #playedAt = 0;

  constructor(send: (request: ArcadeRequest) => void) {
    this.#send = send;
  }

  setAll(runs: readonly RunRecord[], champions: Champions): void {
    this.#runs.clear();
    for (const run of runs) this.#runs.set(run.by, new LiveRun(run, false));
    this.#champions = champions;
    this.#own = null;
  }

  hear(news: ArcadeNews): void {
    if (news.type === "champions_changed") this.#champions = news.champions;
    else if (news.type === "run_started") {
      if (news.run.by !== this.#own?.run.by) this.#runs.set(news.run.by, new LiveRun(news.run, false));
    } else if (news.by !== this.#own?.run.by) this.#runs.get(news.by)?.hear(news.tick, news.presses);
  }

  championsOf(game: GameName): readonly Champion[] {
    return this.#champions[game] ?? [];
  }

  runAt(machine: string, by: string): LiveRun | null {
    const live = this.#runs.get(by);
    return live?.run.machine === machine && live.isLive ? live : null;
  }

  get isReadyToStart(): boolean {
    return !this.#own || (this.#own.run.game.isOver && performance.now() - this.#playedAt > REST_MS);
  }

  start(machine: string, by: string): void {
    const seed = 1 + Math.floor(Math.random() * LARGEST_SEED);
    this.#own = new LiveRun({ by, machine, seed, tick: 0, presses: [] }, true);
    this.#runs.set(by, this.#own);
    [this.#sinceTick, this.#untold, this.#toldUntil] = [0, [], 0];
    this.#send({ type: "start_run", machine, seed });
  }

  leave(): void {
    if (!this.#own) return;
    this.#runs.delete(this.#own.run.by);
    this.#own = null;
  }

  press(buttons: number): void {
    const own = this.#own;
    if (buttons === this.#buttons) return;
    this.#buttons = buttons;
    if (!own || own.run.game.isOver) return;
    const press: Press = [own.run.heardUntil, buttons];
    own.hear(press[0], [press]);
    this.#untold.push(press);
    this.#tell(own.run);
  }

  advance(dt: number): void {
    const own = this.#own;
    if (!own || own.run.game.isOver) return;
    this.#playedAt = performance.now();
    this.#sinceTick += Math.min(dt, LONGEST_FRAME) * TICKS_PER_SECOND;
    const ticks = Math.floor(this.#sinceTick);
    this.#sinceTick -= ticks;
    own.hear(own.run.heardUntil + ticks, []);
    if (own.run.heardUntil - this.#toldUntil >= NEWS_EVERY) this.#tell(own.run);
  }

  #tell({ heardUntil }: Run): void {
    this.#send({ type: "play_run", tick: heardUntil, presses: this.#untold });
    [this.#untold, this.#toldUntil] = [[], heardUntil];
  }
}
