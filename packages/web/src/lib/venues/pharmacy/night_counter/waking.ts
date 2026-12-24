import type { Deed } from "@t3-office/protocol";

export const LAPS = 4;
export const DEEDS = { song: "song", lap: "lap", suds: "suds" } as const;

export interface Waking {
  readonly laps: number;
  readonly song: number | null;
  readonly heat: number | null;
  readonly suds: number | null;
  readonly awake: number | null;
}

export function wakingOf(deeds: readonly Pick<Deed, "what" | "at">[]): Waking {
  const at = (what: string, nth = 0): number | null => {
    const deed = deeds.filter((told) => told.what === what)[nth];
    return deed ? deed.at / 1000 : null;
  };
  const [song, heat, suds] = [at(DEEDS.song), at(DEEDS.lap, LAPS - 1), at(DEEDS.suds)];
  const laps = Math.min(LAPS, deeds.filter(({ what }) => what === DEEDS.lap).length);
  return { laps, song, heat, suds, awake: song !== null && heat !== null && suds !== null ? Math.max(song, heat, suds) : null };
}
