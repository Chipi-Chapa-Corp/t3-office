import type { OfficeLayout, OfficeRoom, PlacedFurniture, Rect } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { carvePigeon } from "../pigeons/pigeonModel.ts";
import { carveThings, specOf } from "../things/catalog.ts";
import { CARS, DRIVER, FAR, GROUND, HIRED, PORTER, sizeOf, TRAM, TRAM_CREWS, TWO_WHEELERS } from "./vehicles/catalog.ts";
import { rigOf } from "./vehicles/rigs.ts";
import { AT_REST } from "../things/thing.ts";
import { TREE_FORMS } from "./trees.ts";
import { planGarden } from "./gardenPlan.ts";
import { carveGeometries, type KitModels } from "./testing/kitModels.ts";
import { KIT_UNIT } from "./kitFormat.ts";
import { findZones, furnishOffice, OfficePlan } from "./officePlan.ts";
import { planPlace } from "./place.ts";
import { inQuad, type Placement, SHRUBS, UNPAINTED } from "./plan.ts";
import { BIRD_PROPS } from "./birdProps.ts";
import { CITY_PROPS } from "./cityProps.ts";
import { coverOf, crownOf, trunkCoverOf } from "./crownCover.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { PARK_PROPS } from "./parkProps.ts";
import { FACADE_PROPS, SHOP_PROPS } from "./shopProps.ts";
import { STREET_PROPS } from "./street.ts";
import { TOWN_PROPS } from "./townProps.ts";

function room(id: string, rect: Rect, doorRect: Rect): OfficeRoom {
  return {
    id,
    hostId: "host",
    threadId: id,
    projectId: "project",
    title: id,
    ownerName: "Owner",
    ownerUserId: null,
    ownerColor: "#38bdf8",
    projectName: "project",
    status: "idle",
    unlocked: false,
    isPrivate: false,
    hostEnabled: true,
    rect,
    doorRect,
    mainDeskZoneId: "desk",
    cubicleZoneIds: [],
  };
}

const LAYOUT: OfficeLayout = {
  width: 1230,
  height: 2570,
  hallwayRect: { x: 72, y: 2000, w: 896, h: 152 },
  rooms: [
    room("north", { x: 72, y: 1646, w: 420, h: 330 }, { x: 242, y: 1966, w: 80, h: 24 }),
    room("south", { x: 72, y: 2176, w: 420, h: 330 }, { x: 242, y: 2166, w: 80, h: 24 }),
  ],
  zones: [],
  quarters: [],
  newRoomDoor: {
    id: "new-room-door",
    kind: "new_room_door",
    roomId: null,
    hostId: null,
    threadId: null,
    targetThreadId: null,
    subagentId: null,
    label: "+ Connect T3",
    subtitle: null,
    status: null,
    provider: null,
    writable: false,
    accentColor: "#38bdf8",
    agentSeat: null,
    rect: { x: 992, y: 1986, w: 220, h: 180 },
  },
};
const FURNITURE: PlacedFurniture[] = [
  { id: "a", kind: "arcade", x: 700, y: 2050, rotation: 0, lit: false },
  { id: "b", kind: "sofa", x: 300, y: 2060, rotation: 0, lit: false },
];

const RIDERS = Object.keys(TWO_WHEELERS);
const VEHICLES = [...CARS, ...Object.keys(HIRED), TRAM];
const CREWS = [...CARS.map((name) => name + DRIVER), ...TRAM_CREWS];
const ON_THE_STREET = [...VEHICLES, PORTER, ...RIDERS];

let kit: KitModels;

beforeAll(() => {
  kit = carveGeometries();
}, 60_000);

function volumeOf(geometry: THREE.BufferGeometry): number {
  const p = geometry.getAttribute("position");
  const index = geometry.getIndex()!;
  let volume = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    volume +=
      p.getX(a) * (p.getY(b) * p.getZ(c) - p.getZ(b) * p.getY(c)) +
      p.getY(a) * (p.getZ(b) * p.getX(c) - p.getX(b) * p.getZ(c)) +
      p.getZ(a) * (p.getX(b) * p.getY(c) - p.getY(b) * p.getX(c));
  }
  return (volume / 6) * KIT_UNIT ** 3;
}

describe("models made by code", () => {
  it("exist for everything the city, the garden and the office place", () => {
    const plan = new OfficePlan(LAYOUT);
    const place = planPlace(LAYOUT, { width: 48, depth: 36, centerX: 21, centerZ: 83 });
    const garden = planGarden(plan, place, UNPAINTED);
    const outside = [...place.plan.placements, ...garden.placements, ...place.plan.gates.flatMap((gate) => gate.bollards)];
    const inside = furnishOffice(plan, findZones(plan, FURNITURE), FURNITURE).placements;
    const used = new Set([...outside, ...inside].map((p) => p.asset));
    expect([...used].filter((name) => !kit.has(name))).toEqual([]);
  });

  it("include one mirror in the hall that nobody has to climb over in a doorway", () => {
    const plan = new OfficePlan(LAYOUT);
    const mirrors = furnishOffice(plan, findZones(plan, FURNITURE), FURNITURE).placements.filter(({ asset }) => asset === "mirror");
    expect(mirrors).toHaveLength(1);
    const [{ x, z }] = mirrors as [Placement];
    expect(inQuad(plan.hall, x, z, 0)).toBe(true);
    expect(plan.rooms.filter((room) => inQuad(room.door, x, z, 0.4))).toEqual([]);
  });

  it("exist for everything that moves in the street, near and far, with its shade and every part", () => {
    const assets = [GROUND, ...CREWS, ...ON_THE_STREET.flatMap((name) => [name, name + FAR, ...rigOf(name, null).parts.map(({ asset }) => asset)])];
    expect(assets.filter((asset) => !kit.has(asset))).toEqual([]);
  });

  it("each have a name of their own, so none replaces another", () => {
    const names = [OFFICE_PROPS, CITY_PROPS, PARK_PROPS, BIRD_PROPS, TOWN_PROPS, STREET_PROPS, FLORA_RECIPES, FACADE_PROPS, SHOP_PROPS, carveThings(), carvePigeon()].flatMap((recipes) => Object.keys(recipes));
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it("exist for every thing people can take, whole and in parts", () => {
    const place = planPlace(LAYOUT, { width: 48, depth: 36, centerX: 21, centerZ: 83 });
    const { things } = planGarden(new OfficePlan(LAYOUT), place, UNPAINTED);
    expect(things.length).toBeGreaterThan(0);
    const assets = things.flatMap(({ id }) => {
      const { model, pieces } = specOf(id)!;
      return [model, ...[true, false].flatMap((stands) => pieces({ ...AT_REST, stands }).map(({ asset }) => asset))];
    });
    expect(assets.filter((asset) => !kit.has(asset))).toEqual([]);
  });

  it("are solid shapes turned outwards that fit the packed vertex range", () => {
    for (const [name, geometry] of kit) {
      const position = geometry.getAttribute("position").array;
      expect(geometry.getIndex()!.count, name).toBeGreaterThan(0);
      expect(position.every((value) => Math.abs(value) < 32767), name).toBe(true);
    }
    for (const name of ["bench", "lamp", "tram", "crane", "fountain", "hydrant", "bookcase", "fence"]) {
      expect(volumeOf(kit.get(name)!), name).toBeGreaterThan(0.01);
    }
  });

  it("get lighter with every level of distance and never point outside their own vertices", () => {
    for (const name of [...Object.keys(TREE_FORMS), "street_tree", ...SHRUBS]) {
      const levels = ["", "#mid", "#far"].map((suffix) => kit.get(name + suffix)!);
      const counts = levels.map((geometry) => geometry.getIndex()!.count / 3);
      expect(counts[0], name).toBeLessThan(6000);
      expect(counts[1], name).toBeLessThan(counts[0]!);
      expect(counts[2], name).toBeLessThan(counts[1]!);
      for (const geometry of levels) {
        const index = geometry.getIndex()!;
        const highest = Array.from({ length: index.count }, (_, i) => index.getX(i)).reduce((most, vertex) => Math.max(most, vertex), 0);
        expect(highest, name).toBeLessThan(geometry.getAttribute("position").count);
      }
    }
  });

  it("give way only where a tree stands between the camera and the player, the trunk only when it hides them", () => {
    const eye = new THREE.Vector3(0, 6, 12);
    const focus = new THREE.Vector3(0, 1, 0);
    const crown = new THREE.Box3().setFromBufferAttribute(kit.get("oak_a#far")!.getAttribute("position") as THREE.BufferAttribute);
    const oakAt = (x: number, z: number) => crownOf(crown, new THREE.Matrix4().makeScale(KIT_UNIT, KIT_UNIT, KIT_UNIT).setPosition(x, 0, z));
    const cover = (x: number, z: number) => [coverOf(oakAt(x, z), eye, focus), trunkCoverOf(oakAt(x, z), eye, focus)];
    expect(cover(0, 3)).toEqual([1, 1]);
    expect(cover(1.3, 3)).toEqual([1, 0]);
    expect(cover(0, -9)).toEqual([0, 0]);
    expect(cover(9, 4)).toEqual([0, 0]);
    expect(trunkCoverOf(oakAt(0, -0.3), eye, focus)).toBe(0);
  });

  it("are vehicles as long and wide as the traffic believes, standing on the road", () => {
    for (const name of VEHICLES) {
      const { length, halfWidth } = sizeOf(name);
      for (const model of [name, name + FAR]) {
        const geometry = kit.get(model)!;
        geometry.computeBoundingBox();
        const { min, max } = geometry.boundingBox!;
        expect((max.z - min.z) * KIT_UNIT - length, model).toBeGreaterThan(-0.02);
        expect((max.z - min.z) * KIT_UNIT - length, model).toBeLessThan(0.4);
        expect(Math.min(max.x, -min.x) * KIT_UNIT - halfWidth, model).toBeGreaterThan(-0.02);
        expect(Math.max(max.x, -min.x) * KIT_UNIT - halfWidth, model).toBeLessThan(0.3);
        expect(min.y * KIT_UNIT, model).toBeGreaterThan(-0.01);
      }
    }
  });

  it("stay light enough to draw a whole street of them", () => {
    const triangles = (name: string) => kit.get(name)!.getIndex()!.count / 3;
    for (const name of ON_THE_STREET) {
      expect(triangles(name), name).toBeLessThan(12000);
      expect(triangles(name + FAR), name).toBeLessThan(1900);
    }
    for (const name of ["lamp", "bench", "fence", "bollard", "hydrant"]) expect(triangles(name), name).toBeLessThan(700);
  });

  it("carry the arms of a street lamp on both sides", () => {
    const at = kit.get("lamp")!.getAttribute("position");
    const across = Array.from({ length: at.count }, (_, i) => at.getX(i) * KIT_UNIT).filter((x) => Math.abs(x) > 0.1);
    expect(across.filter((x) => x < 0)).toHaveLength(across.filter((x) => x > 0).length);
  });
});
