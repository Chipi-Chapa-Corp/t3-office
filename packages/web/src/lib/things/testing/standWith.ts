import { type HandsRequest, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { vi } from "vitest";
import { BenchStore } from "../../benchStore.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { OfficeSoundEngine } from "../../soundEngine.ts";
import { planPlace } from "../../world/place.ts";
import type { Placement } from "../../world/plan.ts";
import { ThingAreas } from "../areas.ts";
import type { Sky } from "../bearers.ts";
import type { Goal } from "../goals.ts";
import { Nets } from "../nets.ts";
import { Surface } from "../surface.ts";
import { AT_REST } from "../thing.ts";
import { type HandsWorld, ThingHands } from "../thingHands.ts";
import { ThingStage } from "../thingStage.ts";
import { ThingStore } from "../thingStore.ts";
import { Wares } from "../wares.ts";

const layout = createMap(3, 3);
export const areas = new ThingAreas(layout, planPlace(layout, { width: 72, depth: 36, centerX: 36, centerZ: 84 }));
export const HERE = { x: 36, z: 60 };
export const IN_THE_OPEN = () => ({ walls: [], rise: 0 });
export const EMPTY_SKY: Sky = { caughtAt: () => null, incomingTo: () => null, beatAt: () => null, pullOn: () => null };

export function stopTheClock(): void {
  vi.useFakeTimers({ toFake: ["performance"] });
  vi.stubGlobal("Worker", class { postMessage(): void {} });
}

export function startTheClock(): void {
  vi.useRealTimers();
  vi.unstubAllGlobals();
}

interface Company {
  readonly goals?: readonly Goal[];
  readonly people?: readonly THREE.Vector3[];
  readonly hoops?: readonly Placement[];
}

export function standWith(kinds: readonly string[], { goals = [], people = [], hoops = [] }: Company = {}) {
  const store = new ThingStore();
  const benches = new BenchStore(() => undefined, () => 0);
  const sounds = new OfficeSoundEngine();
  const carriageOf = (avatarId: string) => {
    const reach = avatarId === "me" ? 0.3 : 0.7;
    return { matrix: new THREE.Matrix4().makeTranslation(HERE.x, 1.1, HERE.z + reach), motion: { ...AT_REST, used: store.heldBy(avatarId)?.isUsed ? 1 : 0 } };
  };
  const [scored, bumps]: [string[], string[]] = [[], []];
  const nets = new Nets(hoops);
  const stage = new ThingStage(store, carriageOf, benches, {
    heard: () => undefined,
    splashed: () => undefined,
    bump: ({ id }, bump) => bumps.push(`${id} ${bump}`),
    launch: () => undefined,
    swish: ({ id, spot: { at } }) => {
      hands.noteBasket(id, at);
      scored.push(`swish ${at[1].toFixed(1)}`);
    },
    hits: (at) => people.some(({ x, z }) => Math.hypot(at[0] - x, at[2] - z) < 0.34),
    score: ({ id }, { kind }) => scored.push(`${id} ${kind}`),
  });
  const sent: HandsRequest[] = [];
  const hands = new ThingHands(store, stage, carriageOf, (request) => sent.push(request), () => sounds, () => people);
  stage.settle(kinds.map((kind, i) => ({ id: `${kind}:home`, x: HERE.x + i * 0.3, y: 0, z: HERE.z + 0.6, rotY: 0 })), areas, goals, nets);
  const world: HandsWorld = {
    selfId: "me",
    self: { x: HERE.x / WORLD_SCALE, y: HERE.z / WORLD_SCALE, vx: 0, vy: 0, angle: 0, facing: "down", sittingOnId: null },
    elevation: 0,
    aim: 0.5,
    sight: null,
    isByTouch: false,
    isAhead: () => true,
    areas,
    isBusy: false,
    isDownstairs: () => false,
    colliders: [],
    rise: 0,
    groundAt: () => 0,
    supports: [],
    hoops: nets.hoops,
    obstaclesNear: (x, z) => stage.bodiesNear(x, z),
    surfaceIn: (around) => new Surface([], around, new Set()),
    *outlineOf() {
      return null;
    },
  };
  const pass = (ms: number) => {
    vi.advanceTimersByTime(ms);
    stage.animate();
    stage.refresh(null);
  };
  const press = (key: "E" | "Q", ms = 1_000) => {
    pass(0);
    (key === "E" ? hands.pressUse : hands.pressCarry).call(hands, world, Infinity);
    pass(ms);
    hands.live(world);
    pass(0);
  };
  const wares = new Wares(store, stage, hands);
  wares.live(world);
  return { store, stage, hands, wares, world, sent, scored, bumps, press, pass };
}
