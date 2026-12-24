import type { WebGLProgram } from "three";
import { expect, it } from "vitest";
import { ProgramKeeper } from "./programKeeper.ts";

it("holds every program once, so the last material to leave does not destroy it", () => {
  const program = () => ({ usedTimes: 1 }) as WebGLProgram;
  const programs = [program(), program()];
  const keeper = new ProgramKeeper();
  keeper.keepNew(programs);
  keeper.keepNew(programs);
  programs.push(program());
  keeper.keepNew(programs);
  expect(programs.map(({ usedTimes }) => usedTimes)).toEqual([2, 2, 2]);
});
