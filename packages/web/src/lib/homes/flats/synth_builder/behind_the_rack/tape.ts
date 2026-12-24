import type { Vec } from "../../../../world/sculptor.ts";

export const DELAY = 6;
const SPARE = 0.5;

export interface Take<Pose> {
  readonly clock: number;
  readonly at: Vec;
  readonly turn: number;
  pose: Pose | null;
}

export class Tape<Pose> {
  readonly #takes = new Map<string, Take<Pose>[]>();

  record(who: string, clock: number, at: Vec, turn: number): Take<Pose> {
    const takes = this.#takes.get(who) ?? [];
    this.#takes.set(who, takes);
    while (takes.length > 1 && takes[1]!.clock < clock - DELAY - SPARE) takes.shift();
    const take: Take<Pose> = { clock, at, turn, pose: null };
    takes.push(take);
    return take;
  }

  replay(who: string, clock: number): Take<Pose> | null {
    const heard = clock - DELAY;
    const take = this.#takes.get(who)?.findLast((one) => one.clock <= heard);
    return take && heard - take.clock < SPARE ? take : null;
  }

  get voices(): readonly string[] {
    return [...this.#takes.keys()];
  }

  forget(who: string): void {
    this.#takes.delete(who);
  }
}
