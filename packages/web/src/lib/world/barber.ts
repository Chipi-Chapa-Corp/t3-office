import { decodeLook, encodeLook, LOOK_OPTIONS, type Look } from "@t3-office/protocol";
import type { Spot } from "./shops.ts";

const CHAIR = "seat:barber_chair-";
const CUTS = LOOK_OPTIONS.hair.filter((cut) => cut !== "hijab");
const KEYS: Readonly<Record<string, readonly [slot: "hair" | "hairColor" | "facialHair", way: 1 | -1]>> = {
  ArrowRight: ["hair", 1],
  ArrowLeft: ["hair", -1],
  ArrowUp: ["hairColor", 1],
  ArrowDown: ["hairColor", -1],
  KeyB: ["facialHair", 1],
};

const isInChair = (seat: string | null): boolean => seat?.startsWith(CHAIR) ?? false;

function turnOver<T>(options: readonly T[], current: T, way: number): T {
  return options[(options.indexOf(current) + way + options.length) % options.length]!;
}

export function cutHair(code: string, key: string): string | null {
  const look = decodeLook(code);
  const wish = KEYS[key];
  if (!wish || look.hair === "hijab") return null;
  const [slot, way] = wish;
  const options: readonly Look[typeof slot][] = slot === "hair" ? CUTS : LOOK_OPTIONS[slot];
  return encodeLook({ ...look, hat: "none", [slot]: turnOver(options, look[slot], way) });
}

interface Client {
  readonly id: string;
  readonly look: string;
  readonly sittingOnId: string | null;
}

export class Barber {
  readonly #looks = new Map<string, string>();
  readonly #change: (look: string) => void;
  #hat: Look["hat"] = "none";

  constructor(change: (look: string) => void) {
    this.#change = change;
  }

  press({ code, repeat }: Pick<KeyboardEvent, "code" | "repeat">, seat: string | null, lookOf: () => string): boolean {
    if (!isInChair(seat) || !(code in KEYS)) return false;
    const look = lookOf();
    const cut = repeat ? null : cutHair(look, code);
    if (!cut) return true;
    if (decodeLook(look).hat !== "none") this.#hat = decodeLook(look).hat;
    this.#change(cut);
    return true;
  }

  finish(look: string): void {
    if (this.#hat === "none") return;
    this.#change(encodeLook({ ...decodeLook(look), hat: this.#hat }));
    this.#hat = "none";
  }

  watch(people: Iterable<Client>, spotOf: (seat: string) => Spot | null, snip: (at: Spot, color: number) => void): void {
    for (const { id, look, sittingOnId } of people) {
      if (!isInChair(sittingOnId)) {
        this.#looks.delete(id);
        continue;
      }
      const before = this.#looks.get(id);
      this.#looks.set(id, look);
      const at = before !== undefined && before !== look && spotOf(sittingOnId!);
      if (at) snip(at, decodeLook(before).hairColor);
    }
  }
}
