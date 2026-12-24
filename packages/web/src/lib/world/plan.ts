export interface Quad {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export interface Disc {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

export interface Placement {
  readonly asset: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly scale: number | readonly [number, number, number];
  readonly roll?: number;
  readonly pitch?: number;
  readonly tint?: number;
  readonly isShadowless?: boolean;
}

export interface Stance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
}

export type Footing = Pick<Stance, "x" | "z" | "rotY">;

export function toWorldSpot({ x, z, rotY }: Footing, across: number, out: number): { readonly x: number; readonly z: number } {
  const [cos, sin] = [Math.cos(rotY), Math.sin(rotY)];
  return { x: x + across * cos + out * sin, z: z - across * sin + out * cos };
}

export function toLocalSpot({ x, z, rotY }: Footing, worldX: number, worldZ: number): { readonly across: number; readonly out: number } {
  const [cos, sin, dx, dz] = [Math.cos(rotY), Math.sin(rotY), worldX - x, worldZ - z];
  return { across: dx * cos - dz * sin, out: dx * sin + dz * cos };
}

export function boundsOf(footing: Footing, across: readonly [number, number], out: readonly [number, number]): Quad {
  const corners = across.flatMap((a) => out.map((o) => toWorldSpot(footing, a, o)));
  const [xs, zs] = [corners.map(({ x }) => x), corners.map(({ z }) => z)];
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

export type LandmarkKind = "gate" | "church" | "water_tower" | "skybridge" | "barn";

export type AccentKind = "cathedral" | "minster" | "belfry" | "opera" | "brewery";

export type HallKind = "shopping_centre" | "market_hall" | "town_hall" | "department_store";

export type BuildingKind = "shop" | "hall" | "civic" | "cinema" | "backdrop" | "horizon" | "mural" | HallKind | LandmarkKind | AccentKind;

export type HouseStyle = "terrace" | "boulevard" | "canal" | "painted" | "deco" | "loft" | "timber";

export type Address = "second_hand" | "south_street_63";

export interface Building {
  readonly kind: BuildingKind;
  readonly x: number;
  readonly z: number;
  readonly rotY: number;
  readonly w: number;
  readonly d: number;
  readonly floors: number;
  readonly seed: number;
  readonly color: number;
  readonly wall: "brick" | "stucco" | "stone" | "clapboard";
  readonly style: HouseStyle;
  readonly roof: "flat" | "mansard" | "gable" | "step" | "bell" | "crown";
  readonly sign: number;
  readonly address: Address | null;
}

export interface Room extends Stance {
  readonly building: Building;
  readonly halfWidth: number;
  readonly back: number;
  readonly height: number;
  readonly canopy: number;
}

export interface Glow {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly color: number;
  readonly strength: number;
  readonly clip?: Quad;
  readonly from?: Placement;
}

export type SurfaceKind =
  | "flat"
  | "lawn"
  | "asphalt"
  | "pavers"
  | "herringbone"
  | "gravel"
  | "oak"
  | "tile"
  | "arcade"
  | "rug"
  | "deck"
  | "water"
  | "soil"
  | "checker"
  | "court"
  | "skate";

export interface GroundPainter {
  rect(q: Quad, y: number, kind: SurfaceKind, color: number, curb?: number): void;
  disc(x: number, z: number, rx: number, rz: number, y: number, kind: SurfaceKind, color: number, wobble?: number, turn?: number): void;
  path(points: readonly (readonly [number, number])[], width: number, y: number, kind: SurfaceKind, color: number): void;
  strip(near: readonly (readonly [number, number])[], far: readonly (readonly [number, number])[], y: number, kind: SurfaceKind, color: number, curb?: number): void;
  field(q: Quad, cell: number, heightAt: (x: number, z: number) => number, kind: SurfaceKind, color: number): void;
  dig(hole: Quad): void;
}

export const SHRUBS: ReadonlySet<string> = new Set(["bush_a", "hydrangea", "dogwood", "hedge"]);

export const UNPAINTED: GroundPainter = { rect() {}, disc() {}, path() {}, strip() {}, field() {}, dig() {} };

export function padded({ x0, x1, z0, z1 }: Quad, pad: number): Quad {
  return { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad };
}

export function overlaps(a: Quad, b: Quad): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

export interface Box extends Footing {
  readonly halfW: number;
  readonly halfD: number;
}

export function boxOf({ x0, x1, z0, z1 }: Quad): Box {
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, rotY: 0, halfW: (x1 - x0) / 2, halfD: (z1 - z0) / 2 };
}

export function inBox(box: Box, x: number, z: number, padW = 0, padD = padW): boolean {
  const { across, out } = toLocalSpot(box, x, z);
  return Math.abs(across) <= box.halfW + padW && Math.abs(out) <= box.halfD + padD;
}

export function inQuad(q: Quad, x: number, z: number, pad = 0): boolean {
  return x >= q.x0 - pad && x <= q.x1 + pad && z >= q.z0 - pad && z <= q.z1 + pad;
}
