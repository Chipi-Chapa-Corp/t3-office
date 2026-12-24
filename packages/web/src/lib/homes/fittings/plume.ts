import type { LiveRoom, Piece } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";

const PUFFS = 6;
const RISES_FOR = 1.8;

export interface Plume {
  readonly moving: Readonly<Record<string, Piece>>;
  blow(live: Pick<LiveRoom, "move" | "show">, clock: number, isBlowing: boolean): void;
}

export function plume(mouth: Vec, { rises, wide }: { readonly rises: number; readonly wide: number }): Plume {
  const puffsAt = (clock: number): [string, Piece][] =>
    Array.from({ length: PUFFS }, (_, i) => {
      const share = (clock / RISES_FOR + i / PUFFS) % 1;
      const size = wide * Math.max(0.01, Math.sin(Math.PI * share ** 0.8));
      const sway = Math.sin(share * 5 + i * 2.4) * share * wide;
      return [`puff${i}`, { asset: "home_puff", at: [mouth[0] + sway, mouth[1] + share * rises, mouth[2] + sway * 0.6], scale: [size, size * 1.25, size] }];
    });
  return {
    moving: Object.fromEntries(puffsAt(0)),
    blow(live, clock, isBlowing) {
      for (const [name, puff] of puffsAt(clock)) {
        live.show(name, isBlowing);
        live.move(name, puff);
      }
    },
  };
}
