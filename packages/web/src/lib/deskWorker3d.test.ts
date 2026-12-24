import { readFileSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { OfficeLayout } from "@t3-office/protocol";
import { buildOfficeLayout } from "../../../server/src/layout.ts";
import { findChairSpot, leaveChair, mirrorDeskWorker, readBodyPose, stepDeskHop, takeChair } from "./agentRide3d.ts";
import { NO_DETOUR, type Walker, getWalkerLimbs } from "./agentWalk3d.ts";
import { DESK_MODEL, type DeskActivity } from "./deskWorker3d.ts";
import { getModelPrototypeParts, preloadOfficeModels } from "./modelLoader.ts";
import { type AnimatedAgentRig, buildOfficeWorld3D, createDepartingAgentMesh } from "./office3dBuilder.ts";

const MODELS_DIR = path.resolve(import.meta.dirname, "../../public/models");
const FRAME = 1 / 60;
const ACTIVITIES: readonly DeskActivity[] = ["typing", "waiting", "failed", "resting", "listening"];
const SPEAKER_YAW = 2.6;

function stubBrowser(): void {
  const context: object = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (key === "measureText") return () => ({ width: 10 });
        if (key === "createImageData" || key === "getImageData") {
          return (...size: number[]) => ({ data: new Uint8ClampedArray(size.at(-1)! * size.at(-2)! * 4) });
        }
        return () => ({ addColorStop: () => undefined });
      },
      set: () => true,
    },
  );
  const createElement = () => ({
    width: 1,
    height: 1,
    style: {},
    getContext: () => context,
    addEventListener: (event: string, listener: () => void) => {
      if (event === "load") queueMicrotask(listener);
    },
    removeEventListener: () => undefined,
  });
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("document", { createElement, createElementNS: createElement });
  vi.stubGlobal(
    "Request",
    class {
      constructor(readonly url: string) {}
    },
  );
  vi.stubGlobal("fetch", async ({ url }: { readonly url: string }) => {
    const file = readFileSync(path.join(MODELS_DIR, url.split("/models/")[1]!.split("?")[0]!));
    const arrayBuffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    return { status: 200, url, arrayBuffer: async () => arrayBuffer };
  });
}

function createOffice(): OfficeLayout {
  const base = { hostId: "host", provider: "claude", lastActivity: null } as const;
  return buildOfficeLayout(
    [0, 1].map((room) => ({
      ...base,
      id: `t-${room}`,
      projectId: "project",
      projectName: "project",
      title: `Room ${room}`,
      status: "running",
      updatedAt: "2026-12-23T18:00:00Z",
      model: "model",
      branch: null,
      subagents: [0, 1].map((sub) => ({
        ...base,
        id: `s-${room}-${sub}`,
        parentThreadId: `t-${room}`,
        childThreadId: null,
        title: "Subagent",
        role: "Worker",
        status: "running",
        writable: true,
      })),
    })),
  );
}

interface Solid {
  readonly name: string;
  readonly space: THREE.Matrix4;
  readonly box: THREE.Box3;
}

interface Workplace {
  readonly rig: AnimatedAgentRig;
  readonly desk: THREE.Matrix4;
  readonly armPoints: ReadonlyArray<{ readonly mesh: THREE.Mesh; readonly points: readonly THREE.Vector3[] }>;
  step(dt: number, activity: DeskActivity): void;
  fingertip(side: "Left" | "Right"): THREE.Vector3;
  findClipping(): string | null;
}

const box = (min: readonly [number, number, number], max: readonly [number, number, number]) =>
  new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));

const DESK_SOLIDS = {
  tabletop: box([-1.89, 0.755, -0.64], [1.89, 0.834, 0.64]),
  keyboard: box([-0.33, 0.84, 0.35], [0.33, 0.885, 0.565]),
  mouse: box([0.41, 0.84, 0.42], [0.475, 0.892, 0.54]),
};
const CHAIR_SOLIDS = {
  cushion: box([-0.25, 0.4, -0.19], [0.25, 0.465, 0.29]),
  "left armrest": box([-0.35, 0.685, -0.12], [-0.285, 0.715, 0.17]),
  "right armrest": box([0.285, 0.685, -0.12], [0.35, 0.715, 0.17]),
};
const BODY_SOLIDS = { torso: box([-0.145, 0.42, -0.105], [0.145, 0.635, 0.105]) };
const NECK_COLLAR = { top: 0.7325, radius: 0.066 };
const HEAD_SOLIDS = { head: box([-0.25, 0.045, -0.17], [0.25, 0.415, 0.165]) };

function setUpWorkplace(rig: AnimatedAgentRig, isMain: boolean): Workplace {
  const { root, stationGroup, baseRotY, scootDir } = rig;
  const worker = rig.worker!;
  stationGroup.updateWorldMatrix(true, true);
  const seatZ = root.position.z + worker.scoot * -scootDir;
  const deskZ = rig.deskWorldZ - stationGroup.position.z + scootDir * 0.24;
  const width = isMain ? 4.3 : 2.75;
  const desk = new THREE.Matrix4()
    .makeTranslation(stationGroup.position.x, 0, stationGroup.position.z + deskZ)
    .multiply(new THREE.Matrix4().makeRotationY(baseRotY + Math.PI))
    .scale(new THREE.Vector3(width / 3.8, 1, isMain ? 0.96 : 0.8));
  expect(Math.abs(seatZ - deskZ)).toBeLessThan(1);

  const find = (name: string) => root.getObjectByName(name)!;
  const seat = new THREE.Matrix4();
  const solidsIn = (space: THREE.Matrix4, boxes: Readonly<Record<string, THREE.Box3>>): Solid[] =>
    Object.entries(boxes).map(([name, solid]) => ({ name, space, box: solid }));
  const solids = [
    ...solidsIn(desk, DESK_SOLIDS),
    ...solidsIn(seat, CHAIR_SOLIDS),
    ...solidsIn(find("BodyPivot").matrixWorld, BODY_SOLIDS),
    ...solidsIn(find("HeadPivot").matrixWorld, HEAD_SOLIDS),
  ];

  const armPoints: { mesh: THREE.Mesh; points: THREE.Vector3[] }[] = [];
  for (const shoulder of [find("LeftArmPivot"), find("RightArmPivot")]) {
    shoulder.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || object.userData.isInkOutline === true) return;
      const position = object.geometry.getAttribute("position");
      const unique = new Map<string, THREE.Vector3>();
      for (let i = 0; i < position.count; i += 1) {
        const point = new THREE.Vector3().fromBufferAttribute(position, i);
        if (object.parent === shoulder && point.y > -0.08) continue;
        unique.set(point.toArray().map((value) => value.toFixed(3)).join(), point);
      }
      armPoints.push({ mesh: object, points: [...unique.values()] });
    });
  }

  const local = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  return {
    rig,
    desk,
    armPoints,
    step(dt, activity) {
      worker.step(dt, activity, SPEAKER_YAW);
      root.updateWorldMatrix(true, true);
      seat
        .makeTranslation(rig.chairWorldX, rig.seatLift * rig.chairScale + worker.bounce, rig.chairBaseWorldZ + worker.scoot * scootDir)
        .multiply(inverse.makeRotationY(baseRotY + worker.yaw))
        .scale(local.setScalar(rig.chairScale));
    },
    fingertip(side) {
      const lowest = new THREE.Vector3(0, Infinity, 0);
      for (const { mesh, points } of armPoints) {
        if (!mesh.parent!.name.startsWith(side) || !/Index|Fingers/.test(mesh.parent!.name)) continue;
        for (const point of points) {
          local.copy(point).applyMatrix4(mesh.matrixWorld);
          if (local.y < lowest.y) lowest.copy(local);
        }
      }
      return lowest;
    },
    findClipping() {
      for (const solid of solids) {
        inverse.copy(solid.space).invert();
        for (const { mesh, points } of armPoints) {
          for (const point of points) {
            local.copy(point).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
            if (solid.box.containsPoint(local)) {
              return `${mesh.parent!.name} is inside the ${solid.name} at ${local.toArray().map((v) => v.toFixed(3)).join(", ")}`;
            }
          }
        }
      }
      return null;
    },
  };
}

function openOffice(): { readonly main: Workplace; readonly cubicle: Workplace; readonly rigs: readonly AnimatedAgentRig[] } {
  const { agentRigs } = buildOfficeWorld3D(createOffice());
  return {
    main: setUpWorkplace(agentRigs.find(({ isMain, scootDir }) => isMain && scootDir === 1)!, true),
    cubicle: setUpWorkplace(agentRigs.find(({ isMain, scootDir }) => !isMain && scootDir === -1)!, false),
    rigs: agentRigs,
  };
}

function run(workplace: Workplace, activity: DeskActivity, seconds: number, check?: (time: number) => void, dt = FRAME): void {
  for (let time = 0; time < seconds; time += dt) {
    workplace.step(dt, activity);
    check?.(time);
  }
}

beforeAll(async () => {
  stubBrowser();
  await preloadOfficeModels();
});

describe.each(["main", "cubicle"] as const)("an agent at the %s desk", (place) => {
  const deskPoint = new THREE.Vector3();
  const inverseDesk = new THREE.Matrix4();
  const heightOverKeys = (workplace: Workplace, side: "Left" | "Right"): number => {
    deskPoint.copy(workplace.fingertip(side)).applyMatrix4(inverseDesk.copy(workplace.desk).invert());
    const [first, second] = DESK_MODEL.keyRowsZ;
    const row = Math.min(4, Math.max(0, (deskPoint.z - first) / (second - first)));
    return deskPoint.y - (DESK_MODEL.keyTopY - row * DESK_MODEL.keyRowDrop);
  };

  it("keeps the hands over the keyboard or the mouse however hard it types", () => {
    const workplace = openOffice()[place];
    run(workplace, "typing", 4);
    let onMouse = 0;
    let frames = 0;
    let worst = 0;
    run(workplace, "typing", 60, () => {
      frames += 1;
      for (const side of ["Left", "Right"] as const) {
        const height = Math.abs(heightOverKeys(workplace, side));
        const isOnMouse = side === "Left" && deskPoint.x > 0.33;
        if (isOnMouse) onMouse += 1;
        else worst = Math.max(worst, height);
        expect(Math.abs(deskPoint.x)).toBeLessThan(isOnMouse ? 0.5 : 0.33);
        expect(deskPoint.z).toBeGreaterThan(0.33);
        expect(deskPoint.z).toBeLessThan(0.585);
      }
    });
    expect(worst).toBeGreaterThan(0.1);
    expect(worst).toBeLessThan(0.3);
    expect(onMouse / frames).toBeGreaterThan(0.01);
    expect(onMouse / frames).toBeLessThan(0.4);
  });

  it("touches a key on every stroke without sinking into it", () => {
    const workplace = openOffice()[place];
    const worker = workplace.rig.worker!;
    run(workplace, "typing", 4);
    let strokes = worker.strokeCount;
    let closest = Infinity;
    let deepest = Infinity;
    const gaps: number[] = [];
    let sinceStroke = Infinity;
    run(workplace, "typing", 30, () => {
      if (worker.strokeCount !== strokes && worker.lastKey !== "mouse") {
        if (sinceStroke < 1) gaps.push(closest);
        closest = Infinity;
        sinceStroke = 0;
      }
      strokes = worker.strokeCount;
      sinceStroke += FRAME;
      for (const side of ["Left", "Right"] as const) {
        const gap = heightOverKeys(workplace, side);
        if (Math.abs(deskPoint.x) < 0.33) deepest = Math.min(deepest, gap);
        if (sinceStroke < 0.1) closest = Math.min(closest, gap);
      }
    });
    expect(gaps.length).toBeGreaterThan(60);
    expect(Math.max(...gaps)).toBeLessThan(0.004);
    expect(deepest).toBeGreaterThan(-0.005);
  });

  it("types in bursts with pauses between them", () => {
    const workplace = openOffice()[place];
    const worker = workplace.rig.worker!;
    run(workplace, "typing", 4);
    const times: number[] = [];
    let strokes = worker.strokeCount;
    run(workplace, "typing", 60, (time) => {
      if (worker.strokeCount > strokes) times.push(time);
      strokes = worker.strokeCount;
    });
    const intervals = times.slice(1).map((time, i) => time - times[i]!);
    expect(intervals.filter((interval) => interval < 0.25).length / intervals.length).toBeGreaterThan(0.7);
    expect(intervals.filter((interval) => interval > 0.3).length).toBeGreaterThan(9);
    expect(Math.max(...intervals)).toBeLessThan(6);
  });

  it.each(ACTIVITIES.flatMap((from) => ACTIVITIES.filter((to) => to !== from).map((to) => [from, to] as const)))(
    "moves from %s to %s without a jump and without passing through anything",
    (from, to) => {
      const workplace = openOffice()[place];
      const hand = new THREE.Vector3();
      const before = new THREE.Vector3();
      for (const interruptedAfter of [3.2, 0.35, 0.8]) {
        run(workplace, from, interruptedAfter, () => expect(workplace.findClipping()).toBeNull());
        const joint = workplace.rig.root.getObjectByName("LeftHandPivot")!;
        before.setFromMatrixPosition(joint.matrixWorld);
        run(workplace, to, interruptedAfter, () => {
          hand.setFromMatrixPosition(joint.matrixWorld);
          expect(hand.distanceTo(before)).toBeLessThan(0.12);
          before.copy(hand);
          expect(workplace.findClipping()).toBeNull();
        });
      }
    },
  );

  it("rolls back from the keyboard, gets off the chair and sits down again without a single jump", () => {
    const { rig, step } = openOffice()[place];
    const worker = rig.worker!;
    const mesh = createDepartingAgentMesh(rig.brand, rig.isMain);
    const standing = readBodyPose(mesh);
    const walker: Walker = {
      ...getWalkerLimbs(mesh),
      mesh,
      waypoints: [],
      waypointIdx: 0,
      speed: 4,
      pace: 0,
      yaw: 0,
      detour: NO_DETOUR,
    };
    const agent: Parameters<typeof takeChair>[0] = {
      ...walker,
      boarding: { phase: "atDesk" },
    };
    const joints = ["HeadPivot", "LeftHandPivot", "RightHandPivot", "LeftKneePivot"].map(
      (name) => [mesh.getObjectByName(name)!, rig.root.getObjectByName(name)!] as const,
    );
    const track = () => {
      mesh.updateMatrixWorld(true);
      return joints.map(([joint]) => new THREE.Vector3().setFromMatrixPosition(joint.matrixWorld));
    };
    for (let time = 0; time < 5; time += FRAME) step(FRAME, "typing");
    mirrorDeskWorker(mesh, standing, rig);
    let previous = track();
    const expectSmoothStep = () => {
      const current = track();
      for (const [i, point] of current.entries()) expect(point.distanceTo(previous[i]!)).toBeLessThan(0.16);
      previous = current;
    };
    for (const [i, [, seated]] of joints.entries()) {
      expect(previous[i]!.distanceTo(new THREE.Vector3().setFromMatrixPosition(seated.matrixWorld))).toBeLessThan(1e-6);
    }

    let rollingBack = 0;
    while (!worker.isRolledBack) {
      step(FRAME, "resting");
      mirrorDeskWorker(mesh, standing, rig);
      expectSmoothStep();
      rollingBack += FRAME;
    }
    expect(rollingBack).toBeLessThan(1.5);

    const ground = new THREE.Vector3(rig.worldX + 1.1, rig.baseY, mesh.position.z);
    leaveChair(agent, standing, rig, ground);
    while (!stepDeskHop(agent, FRAME)) expectSmoothStep();
    expectSmoothStep();
    expect(mesh.position.distanceTo(ground)).toBeLessThan(1e-6);
    for (const { joint, turn } of standing) expect(joint.quaternion.angleTo(turn)).toBeLessThan(1e-3);

    takeChair(agent, rig);
    while (!stepDeskHop(agent, FRAME)) expectSmoothStep();
    expectSmoothStep();
    for (const [i, [, seated]] of joints.entries()) {
      expect(previous[i]!.distanceTo(new THREE.Vector3().setFromMatrixPosition(seated.matrixWorld))).toBeLessThan(1e-4);
    }
  });

  it("stays calm when frames are slow", () => {
    const workplace = openOffice()[place];
    for (const activity of [...ACTIVITIES, "typing"] as const) {
      run(workplace, activity, 5, () => expect(workplace.findClipping()).toBeNull(), 0.05);
    }
  });
});

it("celebrates finished work with one full turn of the chair, then sits calmly", () => {
  const { main } = openOffice();
  const worker = main.rig.worker!;
  const highestHand = () => new THREE.Vector3().setFromMatrixPosition(main.rig.root.getObjectByName("LeftHandPivot")!.matrixWorld).y;
  run(main, "typing", 5);
  const typingHeight = highestHand();
  let farthestTurn = 0;
  let highest = 0;
  run(main, "resting", 4, () => {
    farthestTurn = Math.max(farthestTurn, worker.yaw);
    highest = Math.max(highest, highestHand());
    expect(main.findClipping()).toBeNull();
  });
  expect(farthestTurn).toBeGreaterThan(6);
  expect(highest).toBeGreaterThan(typingHeight + 0.15);
  run(main, "resting", 20, () => expect(Math.abs(worker.yaw)).toBeLessThan(0.4));
});

it("never lets the head fly off the neck", () => {
  const { main } = openOffice();
  const { root } = main.rig;
  const head = root.getObjectByName("HeadPivot")!;
  const lowestNeckPoint = Math.min(
    ...head.children
      .filter((child) => child instanceof THREE.Mesh)
      .map(({ geometry }) => {
        geometry.computeBoundingBox();
        return geometry.boundingBox!.min.y;
      }),
  );
  const neckEnd = new THREE.Vector3();
  for (const activity of [...ACTIVITIES, "typing"] as const) {
    run(main, activity, 20, () => {
      neckEnd.set(0, lowestNeckPoint, 0).applyMatrix4(head.matrix);
      expect(neckEnd.y).toBeLessThan(NECK_COLLAR.top);
      expect(Math.hypot(neckEnd.x, neckEnd.z)).toBeLessThan(NECK_COLLAR.radius * 0.7);
    });
  }
});

it("throws the whole body into the work", () => {
  const { main } = openOffice();
  const head = new THREE.Vector3();
  const reached = new THREE.Box3();
  let slams = 0;
  run(main, "typing", 4);
  run(main, "typing", 20, () => {
    reached.expandByPoint(head.setFromMatrixPosition(main.rig.root.getObjectByName("HeadPivot")!.matrixWorld));
    if (main.rig.worker!.hasSlammed) slams += 1;
  });
  const { x, y } = reached.getSize(head);
  expect(x).toBeGreaterThan(0.06);
  expect(y).toBeGreaterThan(0.05);
  expect(slams).toBeGreaterThan(2);
});

it("stands exactly where arriving agents expect the chair to be", () => {
  const layout = createOffice();
  for (const { zoneId, stationGroup, root } of buildOfficeWorld3D(layout).agentRigs) {
    const zone = layout.zones.find(({ id }) => id === zoneId)!;
    const spot = findChairSpot(layout.rooms.find(({ id }) => id === zone.roomId)!, zone);
    expect(stationGroup.position.x + root.position.x).toBeCloseTo(spot.x, 1);
    expect(stationGroup.position.z + root.position.z).toBeCloseTo(spot.z, 1);
  }
});

it("gives every neighbour a rhythm of its own", () => {
  const { rigs } = openOffice();
  const histories = rigs.map(({ worker }) => {
    const history: number[] = [];
    for (let i = 0; i < 600; i += 1) {
      worker!.step(FRAME, "typing", 0);
      history.push(worker!.strokeCount);
    }
    return history.join();
  });
  expect(new Set(histories).size).toBe(rigs.length);
});

it("continues the same movement after the office is rebuilt", () => {
  const { main } = openOffice();
  run(main, "typing", 5);
  const hand = (workplace: Workplace) =>
    new THREE.Vector3().setFromMatrixPosition(workplace.rig.root.getObjectByName("RightHandPivot")!.matrixWorld);
  const before = hand(main);
  const rebuilt = openOffice().main;
  rebuilt.rig.worker!.resume(main.rig.worker!.springs);
  rebuilt.step(FRAME, "typing");
  expect(hand(rebuilt).distanceTo(before)).toBeLessThan(0.09);
});

it("keeps every robot whose desk is still there when an agent leaves", () => {
  const office = createOffice();
  const gone = office.zones.find(({ kind }) => kind === "cubicle")!;
  const before = buildOfficeWorld3D(office);
  const smaller = { ...office, zones: office.zones.filter((zone) => zone !== gone) };
  const after = buildOfficeWorld3D(smaller, 8, [], undefined, undefined, before);
  expect(after.agentRigByZoneId.has(gone.id)).toBe(false);
  expect(after.agentRigs).toHaveLength(before.agentRigs.length - 1);
  for (const { zoneId, root, worker, stationGroup } of after.agentRigs) {
    const previous = before.agentRigByZoneId.get(zoneId)!;
    expect(root).toBe(previous.root);
    expect(worker).toBe(previous.worker);
    expect(root.parent).toBe(stationGroup);
  }
});

it("seats a different robot when the agent changes", () => {
  const office = createOffice();
  const [first] = office.zones.filter(({ kind }) => kind === "main_desk");
  const before = buildOfficeWorld3D(office);
  const zones = office.zones.map((zone) => (zone === first ? { ...zone, provider: "codex" } : zone));
  const after = buildOfficeWorld3D({ ...office, zones }, 8, [], undefined, undefined, before);
  expect(after.agentRigByZoneId.get(first!.id)!.root).not.toBe(before.agentRigByZoneId.get(first!.id)!.root);
});

it("knows where the keys of the desk model are", () => {
  const keys = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const { geo, localMatrix } of getModelPrototypeParts("desk")!) {
    const position = geo.getAttribute("position");
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(localMatrix);
      if (Math.abs(point.x) < 0.32 && point.y > 0.896 && point.y < 0.93 && point.z > 0.3) keys.expandByPoint(point);
    }
  }
  const [first, , , , last] = DESK_MODEL.keyRowsZ;
  const halfKey = DESK_MODEL.keyPitchX / 2;
  expect(keys.max.y).toBeCloseTo(DESK_MODEL.keyTopY, 3);
  expect(keys.min.x).toBeCloseTo(-DESK_MODEL.lastColumn * DESK_MODEL.keyPitchX - halfKey + 0.002, 2);
  expect(keys.max.x).toBeCloseTo(DESK_MODEL.lastColumn * DESK_MODEL.keyPitchX + halfKey - 0.002, 2);
  expect(first).toBeCloseTo(keys.min.z + 0.018, 2);
  expect(last).toBeCloseTo(keys.max.z - 0.018, 2);
});
