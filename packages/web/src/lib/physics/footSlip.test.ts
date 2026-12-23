import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createGait, findGaitBody } from "../gait3d.ts";
import { cloneModel, loadModel, type ModelKey } from "../modelLoader.ts";
import { createFootProbe } from "./testing/footContact.ts";
import { stubBrowser } from "./testing/realModels.ts";

const MAX_SLIP_PER_FRAME = 0.02;
const MAX_PENETRATION = 0.03;
const STAND_SECONDS = 1.2;
const SETTLED_SECONDS = 0.2;

interface Walker {
  readonly name: string;
  readonly model: ModelKey;
  readonly scale: readonly [number, number, number];
  readonly speed: number;
  readonly footNames: readonly string[];
}

const PERSON = {
  model: "player",
  scale: [1.3, 1.12, 1.26],
  footNames: ["LeftAnklePivot", "RightAnklePivot"],
} as const;
const ROBOT = { footNames: ["LeftLegPivot", "RightLegPivot"] } as const;

const WALKERS: readonly Walker[] = [
  { name: "player", ...PERSON, speed: 13.6 },
  { name: "player with a drink", ...PERSON, speed: 15.6 },
  { name: "janitor", ...PERSON, speed: 5.92 },
  { name: "leaving agent", model: "agent-claude", scale: [1.12, 1.12, 1.12], speed: 3.6, ...ROBOT },
  { name: "leaving subagent", model: "agent-codex", scale: [0.96, 0.96, 0.96], speed: 4.1, ...ROBOT },
  { name: "arriving agent", model: "agent-gemini", scale: [1.12, 1.12, 1.12], speed: 5.8, ...ROBOT },
  { name: "arriving subagent", model: "agent-generic", scale: [0.96, 0.96, 0.96], speed: 6.76, ...ROBOT },
];

type Follow = (target: THREE.Vector3, shown: THREE.Vector3, timeSec: number, dt: number) => void;

const FOLLOW: Readonly<Record<string, Follow>> = {
  "own position": (target, shown) => shown.copy(target),
  "position over the network": (() => {
    const received = new THREE.Vector3();
    let receivedAt = -1;
    return (target, shown, timeSec, dt) => {
      if (timeSec === 0) received.set(0, 0, 0);
      if (timeSec === 0 || timeSec - receivedAt >= 0.055) {
        receivedAt = timeSec;
        received.set(Math.round(target.x / 0.04) * 0.04, 0, Math.round(target.z / 0.04) * 0.04);
      }
      shown.x += (received.x - shown.x) * Math.min(1, dt * 12);
      shown.z += (received.z - shown.z) * Math.min(1, dt * 12);
    };
  })(),
};

const COURSE: ReadonlyArray<readonly [untilSec: number, dirX: number, dirZ: number]> = [
  [1.2, 0, 1],
  [2.0, 1, 0],
  [2.6, -1, 0],
  [3.0, 0, 0],
  [3.8, 0.6, -0.8],
  [3.8 + STAND_SECONDS, 0, 0],
];

beforeAll(async () => {
  stubBrowser();
  await Promise.all([...new Set(WALKERS.map(({ model }) => model))].map((model) => loadModel(model)));
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("a foot on the ground stays where it stands", () => {
  const cases = WALKERS.flatMap((walker) =>
    [20, 30, 60, 144].flatMap((fps) => Object.keys(FOLLOW).map((follow) => ({ ...walker, fps, follow }))),
  );
  it.each(cases)("$name, $follow, $fps fps", ({ model, scale, speed, footNames, fps, follow }) => {
    const root = new THREE.Group();
    const mesh = cloneModel(model)!;
    mesh.scale.set(...scale);
    root.add(mesh);
    const body = findGaitBody(root)!;
    const gait = createGait(body);
    const probe = createFootProbe(root, footNames);
    const velocity = new THREE.Vector3();
    const target = new THREE.Vector3();
    const dt = 1 / fps;
    let yaw = 0;
    let lastX = 0;
    let lastZ = 0;
    for (let timeSec = 0; timeSec < COURSE.at(-1)![0]; timeSec += dt) {
      const [, dirX, dirZ] = COURSE.find(([until]) => timeSec < until)!;
      const accel = Math.min(1, dt * 15);
      velocity.x += (dirX * speed - velocity.x) * accel;
      velocity.z += (dirZ * speed - velocity.z) * accel;
      target.addScaledVector(velocity, dt);
      FOLLOW[follow]!(target, root.position, timeSec, dt);
      const movedX = root.position.x - lastX;
      const movedZ = root.position.z - lastZ;
      lastX = root.position.x;
      lastZ = root.position.z;
      if (Math.hypot(movedX, movedZ) > 0.01) {
        const turn = Math.atan2(movedX, movedZ) - yaw;
        yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 12);
      }
      body.bodyPivot.rotation.y = yaw;
      root.updateMatrixWorld(true);
      gait.step(dt, true);
      probe.sample(timeSec, timeSec > COURSE.at(-1)![0] - SETTLED_SECONDS);
    }
    const report = probe.report();
    expect(report.worstSlip, `slip at ${report.worstAtSec.toFixed(2)} s`).toBeLessThan(MAX_SLIP_PER_FRAME);
    expect(report.deepest).toBeGreaterThan(-MAX_PENETRATION);
    expect(report.restingGap).toBeLessThan(0.01);
  });
});
