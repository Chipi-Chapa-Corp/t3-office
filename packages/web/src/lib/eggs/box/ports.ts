export const BOX = { place: "box", copy: "town", flightNote: "flight" } as const;

export const LONGEST_FLIGHT = 240;

export const PORTS = [
  { asset: "telescope", name: "The top of the church tower" },
  { asset: "bandstand", name: "A concert, some time ago" },
  { asset: "fountain", name: "The market, five minutes from now" },
  { asset: "dark_souls_bonfire", name: "The end of an age of fire" },
  { asset: "rubber_duck", name: "The seaside. It looked bigger in the brochure" },
  { asset: "headstone", name: "Your own funeral. Lovely turnout" },
  { asset: "crane", name: "The future. It is not finished yet" },
] as const;

export type Port = number;

export interface Parting {
  readonly port: Port;
  readonly isCrash: boolean;
  readonly wins: readonly number[];
}

export const writeParting = (parting: Parting): string => JSON.stringify(parting);
export const readParting = (word: string): Parting => JSON.parse(word) as Parting;

export type Sighting = { readonly isUp: true; readonly since: number } | { readonly isUp: false; readonly since: number; readonly port: Port };

export const writeSighting = (sighting: Sighting): string => (sighting.isUp ? `up:${sighting.since}` : `down:${sighting.since}:${sighting.port}`);

export function readSighting(note: string): Sighting {
  const [state, since, port] = note.split(":");
  return state === "up" ? { isUp: true, since: Number(since) } : { isUp: false, since: Number(since), port: Number(port) };
}
