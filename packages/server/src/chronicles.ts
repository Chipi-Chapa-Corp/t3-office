import { type Chronicle, ChronicleSchema, type Deed, MOST_DEEDS, type Whereabouts } from "@t3-office/protocol";
import { z } from "zod";
import { SavedSoon } from "./savedSoon.ts";

export const MOST_CHRONICLES = 500;
export const MOST_DEEDS_BETWEEN_SAVES = 60;

const keyOf = ({ place, copy }: Whereabouts): string => `${place}:${copy}`;

export class Chronicles {
  readonly #file: SavedSoon<Chronicle[]>;
  readonly #chronicles: Map<string, Chronicle>;
  readonly #told = new Map<string, number>();

  constructor(file: string | null) {
    this.#file = new SavedSoon({ file, schema: z.array(ChronicleSchema), read: () => [...this.#chronicles.values()], onSave: () => this.#told.clear() });
    this.#chronicles = new Map((this.#file.saved ?? []).map((chronicle) => [keyOf(chronicle), chronicle]));
  }

  open({ place, copy }: Whereabouts, brief: string): Chronicle {
    return this.#keep(this.#chronicles.get(keyOf({ place, copy })) ?? { place, copy, brief, visit: 0, deeds: [] });
  }

  tell(where: Whereabouts, visit: number, what: string, who: string): Deed | null {
    const chronicle = this.#chronicles.get(keyOf(where));
    const told = (this.#told.get(who) ?? 0) + 1;
    if (chronicle?.visit !== visit || chronicle.deeds.length === MOST_DEEDS || told > MOST_DEEDS_BETWEEN_SAVES) return null;
    this.#told.set(who, told);
    const deed = { who, what, at: Date.now() };
    this.#keep({ ...chronicle, deeds: [...chronicle.deeds, deed] });
    return deed;
  }

  restart(where: Whereabouts, visit: number, brief: string): Chronicle | null {
    const chronicle = this.#chronicles.get(keyOf(where));
    return chronicle?.visit === visit ? this.#keep({ ...chronicle, brief, visit: visit + 1, deeds: [] }) : null;
  }

  save(): void {
    this.#file.save();
  }

  #keep(chronicle: Chronicle): Chronicle {
    this.#chronicles.delete(keyOf(chronicle));
    this.#chronicles.set(keyOf(chronicle), chronicle);
    if (this.#chronicles.size > MOST_CHRONICLES) this.#chronicles.delete(this.#chronicles.keys().next().value!);
    this.#file.saveSoon();
    return chronicle;
  }
}
