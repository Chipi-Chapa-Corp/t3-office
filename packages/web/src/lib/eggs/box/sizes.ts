import type { Vec } from "../../world/sculptor.ts";
import { FACES, type Station, STATIONS } from "./flight.ts";

export const SIDES_OF_HALL = 12;
export const HALL = { apothem: 6.4, wall: 4.9, height: 7.6 } as const;
export const PANEL = 2 * HALL.apothem * Math.tan(Math.PI / SIDES_OF_HALL);
export const DAIS = { radius: 3, height: 0.25 } as const;
export const CONSOLE = { rim: 1.12, edge: 0.9, neck: 0.42, crown: 1.28, post: 0.86 } as const;
export const SLOPE = Math.atan2(CONSOLE.crown - CONSOLE.edge, CONSOLE.rim - CONSOLE.neck);
export const slopeAt = (away: number): number => DAIS.height + CONSOLE.edge + (CONSOLE.rim - away) * Math.tan(SLOPE);
export const SELECTORS_ASIDE = 0.33;
export const ROTOR = { foot: 1.44, tall: 1.55, rises: 0.32, radius: 0.34 } as const;
export const GALLERY = { height: 1, front: 3.85, half: 5.1, steps: 4, tread: 0.32, stair: [3.25, 4.45] } as const;
export const DOORWAY = { half: 0.78, height: 2.36, deep: 0.9 } as const;
export const HATCH: Vec = [3.55, 0, 3.55];
export const CHAIR = { at: [-4.45, 0, 3.05] as Vec, turn: 2.2 } as const;
export const HAT_STAND: Vec = [1.75, 0, 5.55];
export const MALLET_HOOK: Vec = [-1.22, 1.2, 6.27];
export const SCANNER: Vec = [0, 3.95, -5.5];
export const TABLE: Vec = [-3.7, 0, 4.25];
export const LAMPS_AT = [[-3.4, 7.2, 1.9], [3.4, 7.2, 1.9], [0, 7.2, -3.8]] as const satisfies readonly Vec[];

export interface Post {
  readonly at: Vec;
  readonly turn: number;
}

const FACE = (Math.PI * 2) / FACES;
const PANEL_TURN = (Math.PI * 2) / SIDES_OF_HALL;
const around = (turn: number, away: number, up: number): Vec => [Math.sin(turn) * away, up, Math.cos(turn) * away];

export const faceTurn = (face: number): number => face * FACE;
export const onConsole = (face: number, aside: number, away: number, up: number): Vec => {
  const turn = faceTurn(face);
  return [Math.sin(turn) * away + Math.cos(turn) * aside, up, Math.cos(turn) * away - Math.sin(turn) * aside];
};

const ON_WALL: Readonly<Record<number, { readonly panel: number; readonly floor: number }>> = { 6: { panel: 3, floor: 0 }, 7: { panel: 9, floor: 0 }, 8: { panel: 7, floor: GALLERY.height }, 9: { panel: 5, floor: GALLERY.height } };

export const POSTS: readonly Post[] = STATIONS.map((_, station: Station): Post => {
  const mounted = ON_WALL[station];
  if (!mounted) return { at: around(faceTurn(station), CONSOLE.post, slopeAt(CONSOLE.post)), turn: faceTurn(station) };
  const turn = mounted.panel * PANEL_TURN;
  return { at: around(turn, HALL.apothem - 0.12, mounted.floor + 1.2), turn: turn + Math.PI };
});
export const STANDS: readonly Vec[] = POSTS.map(({ at, turn }, station) => {
  const away = station < FACES ? 0.92 : 0.72;
  return [at[0] + Math.sin(turn) * away, (ON_WALL[station]?.floor ?? DAIS.height), at[2] + Math.cos(turn) * away];
});
