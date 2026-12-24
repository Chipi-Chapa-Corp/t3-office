import type { WebGLRenderer } from "three";

export class ProgramKeeper {
  #kept = 0;

  keepNew(programs: NonNullable<WebGLRenderer["info"]["programs"]>): void {
    for (; this.#kept < programs.length; this.#kept += 1) programs[this.#kept]!.usedTimes += 1;
  }
}
