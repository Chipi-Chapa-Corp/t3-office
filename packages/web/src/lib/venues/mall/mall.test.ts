import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ACROSS_SUFFIX, KIT_UNIT } from "../../world/kitFormat.ts";
import { inQuad, type Placement, type Quad } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import { wrapGeometry } from "../../world/testing/kitModels.ts";
import { BALL, ballAt, rollBall, RUN } from "./ballRun.ts";
import { BASIN, POST, postAt } from "./ballPosts.ts";
import { BRIDGE, climbAlong, ENTRANCE, ESCALATOR_RUN, ESCALATORS, floorsAt, footprintOf, HALL, holesAt, type Level, LEVELS, LIFT, LIFT_BRIDGE, MALL, UNITS, WELL } from "./mallPlan.ts";
import { placeFronts } from "./mallFronts.ts";
import { MALL_PROPS } from "./mallProps.ts";
import { SHUT } from "./mallKnocks.ts";
import { placeBlinds } from "./mallShutters.ts";
import { edgesOf, railsAt } from "./mallEdges.ts";

const BODY = 0.36;
const run = rollBall();
const gapTo = ({ x0, x1, z0, z1 }: Quad, x: number, z: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
const span = (from: number, to: number, step = 0.1) => Array.from({ length: Math.max(2, Math.ceil((to - from) / step) + 1) }, (_, i, all = Math.ceil((to - from) / step)) => from + ((to - from) * i) / all);

describe("the ball machine", () => {
  it("plays a run that is worth waiting for and ends in the basin", () => {
    expect(run.seconds).toBeGreaterThan(40);
    expect(run.seconds).toBeLessThan(60);
    const [x, y, z] = run.path.at(-1)!;
    expect(Math.hypot(x - RUN.x, z - RUN.z)).toBeLessThan(BASIN.drum - BALL);
    expect(y).toBeLessThan(1);
    expect(run.strikes.map(({ time }) => time)).toEqual(run.strikes.map(({ time }) => time).toSorted((a, b) => a - b));
  });

  it("lets the ball fall and hop, but never climb, jump or stop on the way", () => {
    let lowest = Infinity;
    for (let time = 0; time < run.seconds - 0.05; time += 0.05) {
      const [here, next] = [ballAt(run, time)!, ballAt(run, time + 0.05)!];
      const moved = Math.hypot(...here.map((side, axis) => next[axis]! - side));
      expect(moved, `at ${time.toFixed(2)} s`).toBeGreaterThan(0.01);
      expect(moved, `at ${time.toFixed(2)} s`).toBeLessThan(0.6);
      expect(here[1] - lowest, `at ${time.toFixed(2)} s`).toBeLessThan(0.17);
      lowest = Math.min(lowest, here[1]);
    }
  });

  it("keeps the ball clear of its posts, the escalators, the lift and the bridge", () => {
    const posts = Array.from({ length: POST.count }, (_, i) => postAt(i));
    const near: string[] = [];
    for (const [x, y, z] of run.path as readonly Vec[]) {
      if (posts.some(([px, pz]) => Math.hypot(x - px, z - pz) < BALL + 0.08)) near.push(`post at ${y.toFixed(1)} m`);
      if (ESCALATORS.some((escalator) => gapTo(footprintOf(escalator), x, z) < BALL + 0.1)) near.push(`escalator at ${y.toFixed(1)} m`);
      if (gapTo(LIFT.car, x, z) < BALL + 0.2) near.push(`lift at ${y.toFixed(1)} m`);
      if (gapTo(BRIDGE, x, z) < BALL && y < 2 * MALL.storey + 0.5) near.push(`bridge at ${y.toFixed(1)} m`);
    }
    expect([...new Set(near)]).toEqual([]);
  });
});

const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

const SHUTTERS = Object.values(SHUT).flatMap(({ asset, at: [x, y, z], turn = 0, scale }) => (scale?.[0] === 0 ? [] : [{ asset, x, y, z, rotY: turn }]));

function raise({ asset, x, y, z, rotY }: Pick<Placement, "asset" | "x" | "y" | "z" | "rotY">): THREE.Mesh<THREE.BufferGeometry> {
  const mesh = new THREE.Mesh(wrapGeometry(MALL_PROPS[asset]!().build()), material);
  mesh.name = asset;
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.scale.setScalar(KIT_UNIT);
  mesh.updateMatrixWorld(true);
  return mesh;
}

describe("the shopping centre", () => {
  it("has a railing along every edge, open only where an escalator, the lift or the ball machine closes it", () => {
    for (const level of LEVELS) {
      const rails = railsAt(level);
      const fillers: Quad[] = [...ESCALATORS.filter(({ from }) => from === level || from + 1 === level).map(footprintOf), LIFT.car, { x0: -0.33, x1: 0.33, z0: BRIDGE.z0 - 0.1, z1: BRIDGE.z0 + 0.6 }];
      for (const { from, to } of edgesOf(holesAt(level))) {
        for (const share of span(0, 1, 0.02)) {
          const [x, z] = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
          const isRailed = rails.some((rail) => gapTo({ x0: Math.min(rail.from[0], rail.to[0]), x1: Math.max(rail.from[0], rail.to[0]), z0: Math.min(rail.from[1], rail.to[1]), z1: Math.max(rail.from[1], rail.to[1]) }, x, z) < 0.12);
          expect(isRailed || fillers.some((filler) => gapTo(filler, x, z) < 0.12), `storey ${level} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
        }
      }
    }
  });

  it("carries people from floor to floor with room above their heads", () => {
    for (const escalator of ESCALATORS) {
      const { x, foot, heading, from } = escalator;
      const floorAt = (z: number, level: Level) => floorsAt(level).some((piece) => inQuad(piece, x, z));
      const end = foot + heading * ESCALATOR_RUN;
      expect(floorAt(foot - heading * 0.2, from), "a floor to step on from").toBe(true);
      expect(floorAt(end + heading * 0.2, (from + 1) as Level), "a floor to step off to").toBe(true);
      for (const along of span(0, ESCALATOR_RUN)) {
        const height = from * MALL.storey + climbAlong(along);
        const above = LEVELS.filter((level) => level * MALL.storey > height + 0.5 && floorAt(foot + heading * along, level)).map((level) => level * MALL.storey - MALL.slab);
        for (const ceiling of above) expect(ceiling - height).toBeGreaterThan(2.3);
      }
    }
  });

  it("lets a visitor walk to every shop front, escalator and lift door", () => {
    const step = 0.25;
    for (const level of LEVELS) {
      const floors = floorsAt(level);
      const closed: Quad[] = [...(level === 0 ? [{ x0: RUN.x - BASIN.rim, x1: RUN.x + BASIN.rim, z0: RUN.z - BASIN.rim, z1: RUN.z + BASIN.rim }, LIFT.car] : []), ...ESCALATORS.filter(({ from }) => from === level).map(footprintOf)];
      const isFree = (x: number, z: number) => {
        const rims = [[-BODY, 0], [BODY, 0], [0, -BODY], [0, BODY]] as const;
        return inQuad(HALL, x, z, -BODY) && rims.every(([dx, dz]) => floors.some((piece) => inQuad(piece, x + dx, z + dz))) && closed.every((block) => gapTo(block, x, z) > BODY);
      };
      const start = level === 0 ? [(ENTRANCE.x0 + ENTRANCE.x1) / 2, -1] : [0, WELL.z0 - 1.2];
      const seen = new Set<string>();
      const queue: [number, number][] = [[Math.round(start[0]! / step), Math.round(start[1]! / step)]];
      for (const [column, row] of queue) {
        const key = `${column}:${row}`;
        if (seen.has(key) || !isFree(column * step, row * step)) continue;
        seen.add(key);
        queue.push([column + 1, row], [column - 1, row], [column, row + 1], [column, row - 1]);
      }
      const reaches = (x: number, z: number, within: number) => [...seen].some((key) => {
        const [column, row] = key.split(":").map(Number);
        return Math.hypot(column! * step - x, row! * step - z) < within;
      });
      for (const { name, quad, opens } of UNITS.filter((unit) => unit.level === level)) {
        const door = opens === "front" ? [0, quad.z1] : [opens === "left" ? quad.x0 : quad.x1, (quad.z0 + quad.z1) / 2];
        expect(reaches(door[0]!, door[1]!, 0.8), name).toBe(true);
      }
      for (const { from, x, foot, heading } of ESCALATORS) {
        if (from === level) expect(reaches(x, foot, 0.8), `escalator from ${from}`).toBe(true);
        if (from + 1 === level) expect(reaches(x, foot + heading * ESCALATOR_RUN, 0.8), `escalator to ${level}`).toBe(true);
      }
      expect(reaches(0, level === 0 ? LIFT.car.z0 : LIFT_BRIDGE.z1, 0.9), `lift on storey ${level}`).toBe(true);
    }
  });

  it("turns every surface towards the people in the hall, so that none is painted as cut open", () => {
    const ray = new THREE.Raycaster();
    const normal = new THREE.Vector3();
    for (const level of LEVELS) {
      const y = level * MALL.storey;
      const placed = [...["storey", "trim"].map((part) => ({ asset: `mall_${part}_${level}`, x: 0, y: 0, z: 0, rotY: 0 })), ...[...placeFronts(), ...SHUTTERS, ...placeBlinds()].filter((front) => Math.floor(front.y / MALL.storey) === level)];
      const meshes = placed.map(raise);
      const turned = new Set<string>();
      for (const [x, z] of [[-8.6, -4], [-8.4, -19], [8.6, -12], [0.4, -2], [2, -24.3]] as const) {
        for (let i = 0; i < 64; i += 1) {
          const [up, turn] = [1 - (2 * (i + 0.5)) / 64, i * 2.39996];
          const flat = Math.sqrt(1 - up * up);
          ray.set(new THREE.Vector3(x, y + 1.65, z), new THREE.Vector3(Math.cos(turn) * flat, up, Math.sin(turn) * flat));
          const [hit] = ray.intersectObjects(meshes);
          if (!hit) continue;
          const facing = (hit.object as THREE.Mesh).geometry.getAttribute("facing");
          const isTurned = [hit.face!.a, hit.face!.b, hit.face!.c].every((corner) => normal.fromBufferAttribute(facing, corner).transformDirection(hit.object.matrixWorld).dot(ray.ray.direction) > 0.08);
          if (!isTurned) continue;
          turned.add(`${hit.object.name} at ${hit.point.toArray().map((side) => side.toFixed(1)).join(", ")} seen from ${x}, ${z}`);
        }
      }
      expect([...turned], `storey ${level}`).toEqual([]);
    }
  });

  it("shows nothing of a closed shop through the windows to the street", () => {
    const ray = new THREE.Raycaster();
    for (const level of LEVELS) {
      const standing = [...["storey", "trim"].map((part) => ({ asset: `mall_${part}_${level}`, x: 0, y: 0, z: 0, rotY: 0 })), ...placeBlinds().filter(({ y }) => Math.floor(y / MALL.storey) === level)].map(raise);
      for (const x of [-19, -16, -12, -10.5, 10.5, 12, 16, 19]) {
        for (const up of [0.5, 1.7, 3.3]) {
          ray.set(new THREE.Vector3(x, level * MALL.storey + up, 4), new THREE.Vector3(0, 0, -1));
          expect(ray.intersectObjects(standing)[0]?.object.name, `${x}, ${up} on storey ${level}`).toMatch(/^(blind|poster)_/);
        }
      }
    }
  });

  it("stays light enough for a modest computer, storey by storey", () => {
    const corners = new Map(Object.entries(MALL_PROPS).map(([name, make]) => [name, make().build().index.length]));
    const weigh = (names: readonly string[]) => names.reduce((sum, name) => sum + (corners.get(name + ACROSS_SUFFIX) ?? corners.get(name)!), 0);
    for (const level of LEVELS) {
      const fronts = [...placeFronts(), ...SHUTTERS, ...placeBlinds()].filter(({ y }) => Math.floor(y / MALL.storey) === level).map(({ asset }) => asset);
      expect(weigh([`mall_storey_${level}`, `mall_trim_${level}`, ...fronts]), `storey ${level}`).toBeLessThan(30_000);
    }
    expect(["shutter_grip", "shutter_slot", "shutter_flap", "shutter_eyes_person"].reduce((sum, name) => sum + corners.get(name)!, 0), "one door up close").toBeLessThan(7_000);
    expect(weigh(["ball_track", "ball_basin", "ball_hopper", "mall_vault", "lift_shaft", "lift_car", "escalator", "escalator_step"]), "what all storeys share").toBeLessThan(45_000);
  });
});
