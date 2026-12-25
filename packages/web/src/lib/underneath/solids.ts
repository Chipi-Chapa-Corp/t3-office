import type { SolidShape } from "@t3-office/protocol";
import type { Carver } from "../world/carver.ts";

type Stated<Name extends string> = Readonly<Partial<Record<Name, readonly SolidShape[]>>>;

export const NOTHING: readonly SolidShape[] = [];

export const block = (x0: number, x1: number, y0: number, y1: number, top: number, bottom = 0): SolidShape => ({ x: (x0 + x1) / 2, z: -(y0 + y1) / 2, halfW: (x1 - x0) / 2, halfD: (y1 - y0) / 2, round: 0, bottom, top });
export const pillar = (round: number, top: number): SolidShape => ({ x: 0, z: 0, halfW: 0, halfD: 0, round, bottom: 0, top });

export const airy = <Name extends string>(...names: readonly Name[]): Stated<Name> => Object.fromEntries(names.map((name) => [name, NOTHING])) as unknown as Stated<Name>;

export type Carvings = Readonly<Record<string, () => Carver>>;

export function stating<const Models extends Carvings>(models: Models, stated: Stated<Extract<keyof Models, string>>): Models {
  return Object.fromEntries(Object.entries(models).map(([name, make]) => {
    const solids = stated[name as Extract<keyof Models, string>];
    return [name, solids ? (): Carver => make().standAs(solids) : make];
  })) as unknown as Models;
}
