import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { OfficeLayout } from "@t3-office/protocol";
import { loadModel } from "../modelLoader.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { MODELS, stubBrowser } from "../physics/testing/realModels.ts";
import { planGarden } from "./gardenPlan.ts";
import { buildSkateparkMesh } from "../skatepark3d.ts";
import { GROUND_Y } from "./levels.ts";
import { OfficePlan } from "./officePlan.ts";
import { frameCity, planPlace } from "./place.ts";
import { boundsOf, type Building, type BuildingKind, type GroundPainter, inQuad, type Placement, type Quad, SHRUBS, type SurfaceKind, UNPAINTED } from "./plan.ts";
import { planQuarter } from "./quarters/quarterBlueprint.ts";
import { type SolidProp, WORLD_SOLIDS } from "./solids.generated.ts";
import { OVERHEAD_PROPS, SOFT_PROPS } from "./solids.ts";
import { type Footprint, measureClash, type Spot } from "./testing/footprints.ts";

const TOUCHING = 0.05;
const STOREY = 3;
const PAVING_TOP = GROUND_Y + 0.1;
const EDGED: ReadonlySet<SurfaceKind> = new Set(["skate", "court", "gravel", "asphalt"]);
const SPANS_THE_ROAD: ReadonlySet<BuildingKind> = new Set(["gate", "skybridge"]);
const shrub = [...SHRUBS].join("|");
const INTENDED: readonly { readonly pair: RegExp; readonly upTo: number; readonly because: string }[] = [
  { pair: new RegExp(`^(${shrub}) in (${shrub})$`), upTo: 0.45, because: "neighbouring shrubs grow together" },
  { pair: new RegExp(`^(planter in (${shrub})|(${shrub}) in planter)$`), upTo: 0.09, because: "the shrubs are planted in it" },
  { pair: /^(parasol in picnic_table|cafe_set in parasol)$/, upTo: 0.11, because: "the pole goes through the table" },
  { pair: /^hammock in hammock_sling$/, upTo: 0.11, because: "the sling hangs on its posts" },
  { pair: /^rocks_\w in rocks_\w$/, upTo: 0.15, because: "the stones round the pond are piled up" },
  { pair: /^(oak|pine|birch|maple|poplar)\w* in (oak|pine|birch|maple|poplar)\w*$/, upTo: 0.2, because: "two trunks in the woods on the hills grew side by side" },
  { pair: /^site_frame in site_frame$/, upTo: 0.1, because: "two frames of a site fence stand in one foot" },
  { pair: /^fence in fence$/, upTo: 0.1, because: "two fences share the post at the corner" },
];

interface Piece {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly reach: number;
  readonly parts: readonly Footprint[];
}

interface Case {
  readonly depth: number;
  readonly text: string;
}

beforeAll(async () => {
  stubBrowser();
  await Promise.all(MODELS.map((model) => loadModel(model)));
}, 60_000);
afterAll(() => void vi.unstubAllGlobals());

const isStanding = ({ asset }: Placement) => asset in WORLD_SOLIDS && !SOFT_PROPS.has(asset) && !OVERHEAD_PROPS.has(asset);

const reachOf = (x: number, z: number, parts: readonly Footprint[]) => Math.max(0, ...parts.flatMap(({ outline }) => outline).map(([cornerX, cornerZ]) => Math.hypot(cornerX - x, cornerZ - z)));

function pieceOf({ asset, x, y, z, rotY, scale }: Placement): Piece {
  const [cos, sin] = [Math.cos(rotY), Math.sin(rotY)];
  const [sx, sy, sz] = typeof scale === "number" ? [scale, scale, scale] : scale;
  const parts = WORLD_SOLIDS[asset as SolidProp].map(({ x: midX, z: midZ, halfW, halfD, round, bottom, top }) => ({
    bottom: y + bottom * sy,
    top: y + top * sy,
    outline: ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([side, end], quarter) =>
      (round ? [0, 1, 2, 3] : [0]).map((step): Spot => {
        const angle = (quarter + step / 4) * (Math.PI / 2);
        const [u, v] = [(midX + side * halfW + round * Math.cos(angle)) * sx, (midZ + end * halfD + round * Math.sin(angle)) * sz];
        return [x + u * cos + v * sin, z - u * sin + v * cos];
      }),
    ),
  }));
  return { name: asset, x, z, reach: reachOf(x, z, parts), parts };
}

function wallsOf({ kind, x, z, rotY, w, d, floors }: Building): Piece {
  const [cos, sin] = [Math.cos(rotY), Math.sin(rotY)];
  const outline = ([[w / 2, 0], [-w / 2, 0], [-w / 2, -d], [w / 2, -d]] as const).map(([u, v]): Spot => [x + u * cos + v * sin, z - u * sin + v * cos]);
  const parts = [{ outline, bottom: GROUND_Y, top: GROUND_Y + floors * STOREY }];
  return { name: kind, x, z, reach: reachOf(x, z, parts), parts };
}

function rampsOf(layout: OfficeLayout): Piece {
  const park = buildSkateparkMesh(layout);
  const parts = park.children
    .map((part) => new THREE.Box3().setFromObject(part))
    .filter(({ max }) => max.y > PAVING_TOP)
    .map(({ min, max }): Footprint => ({ outline: [[max.x, max.z], [min.x, max.z], [min.x, min.z], [max.x, min.z]], bottom: min.y, top: max.y }));
  const { x, z } = new THREE.Box3().setFromObject(park).getCenter(new THREE.Vector3());
  return { name: "skatepark", x, z, reach: reachOf(x, z, parts), parts };
}

function standAround(rooms: number): { readonly pieces: readonly Piece[]; readonly edged: ReadonlyMap<string, readonly Quad[]> } {
  const edged = new Map([...EDGED].map((kind): [string, Quad[]] => [kind, []]));
  const painter: GroundPainter = { ...UNPAINTED, rect: (quad, _y, kind) => void edged.get(kind)?.push(quad) };
  const layout = createMap(rooms, 7);
  const footprint = buildOfficeWorld3D(layout).exteriorFootprint;
  const place = planPlace(layout, footprint, painter);
  const quarters = layout.quarters.map((name) => planQuarter(name, frameCity(layout, footprint), painter));
  const { parked, gates, streets } = place.plan;
  const [placements, buildings] = [[place.plan, ...quarters].flatMap((plan) => plan.placements), [place.plan, ...quarters].flatMap((plan) => plan.buildings)];
  edged.set("crossing", streets.crossings.map((stripes) => boundsOf(stripes, [-stripes.halfW, stripes.halfW], [-stripes.halfD, stripes.halfD])));
  const props = [...placements, ...parked, ...gates.flatMap(({ bollards }) => bollards), ...planGarden(new OfficePlan(layout), place, painter).placements];
  return { edged, pieces: [rampsOf(layout), ...props.filter(isStanding).map(pieceOf), ...buildings.filter(({ kind }) => !SPANS_THE_ROAD.has(kind)).map(wallsOf)] };
}

function findAcross({ name, x, z, parts }: Piece, edged: ReadonlyMap<string, readonly Quad[]>): string[] {
  const feet = parts.flatMap(({ outline }) => outline).map(([cornerX, cornerZ]): Spot => {
    const away = Math.hypot(cornerX - x, cornerZ - z);
    const share = Math.max(0, away - TOUCHING) / away;
    return [x + (cornerX - x) * share, z + (cornerZ - z) * share];
  });
  return [...edged].flatMap(([kind, quads]) => {
    const inside = feet.filter((foot) => quads.some((quad) => inQuad(quad, ...foot))).length;
    return inside > 0 && inside < feet.length ? [`${name} across ${kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`] : [];
  });
}

function findClashes(pieces: readonly Piece[]): Case[] {
  return pieces.flatMap((piece, i) => {
    const near: Case[] = [];
    for (let k = i + 1; k < pieces.length; k += 1) {
      const other = pieces[k]!;
      if (Math.hypot(piece.x - other.x, piece.z - other.z) > piece.reach + other.reach) continue;
      const pair = [piece.name, other.name].sort().join(" in ");
      const depth = Math.max(0, ...piece.parts.flatMap((a) => other.parts.map((b) => measureClash(a, b))));
      if (depth > (INTENDED.find((one) => one.pair.test(pair))?.upTo ?? TOUCHING)) near.push({ depth, text: `${(depth * 100).toFixed(0)} cm: ${pair} at ${piece.x.toFixed(1)}, ${piece.z.toFixed(1)}` });
    }
    return near;
  });
}

describe.each([0, 1, 2, 3, 8])("what stands around %i rooms", (rooms) => {
  it("stands wholly on one ground and clear of everything else", () => {
    const { pieces, edged } = standAround(rooms);
    const clashes = findClashes(pieces).sort((a, b) => b.depth - a.depth);
    expect([...pieces.flatMap((piece) => findAcross(piece, edged)), ...clashes.map(({ text }) => text)]).toEqual([]);
  });
});
