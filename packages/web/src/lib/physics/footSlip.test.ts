import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { encodeLook, lookOfIdentity } from "@t3-office/protocol";
import { type GaitBody, createGait, findGaitBody, turnToward } from "../gait3d.ts";
import { cloneModel, loadModel } from "../modelLoader.ts";
import { createWalker } from "../people/testing/walker.ts";
import { JANITOR_LOOK } from "../people/uniforms.ts";
import { createFootProbe } from "./testing/footContact.ts";
import { stubBrowser } from "./testing/realModels.ts";

const MAX_SLIP_PER_FRAME = 0.02;
const MAX_PENETRATION = 0.03;
const STAND_SECONDS = 1.2;
const SETTLED_SECONDS = 0.2;

interface Walker {
  readonly name: string;
  readonly speed: number;
  enter(): { readonly root: THREE.Object3D; readonly body: GaitBody };
}

const AGENTS = ["agent-claude", "agent-codex", "agent-gemini", "agent-generic"] as const;

function agent(model: (typeof AGENTS)[number], scale: number): Walker["enter"] {
  return () => {
    const root = new THREE.Group();
    const mesh = cloneModel(model)!;
    mesh.scale.setScalar(scale);
    root.add(mesh);
    return { root, body: findGaitBody(root)! };
  };
}

function person(height: "petite" | "average" | "towering", shoes: "sneakers" | "boots" | "loafers"): Walker["enter"] {
  return () => createWalker(encodeLook({ ...lookOfIdentity("walker"), height, shoes }));
}

const WALKERS: readonly Walker[] = [
  { name: "player", enter: person("average", "sneakers"), speed: 13.6 },
  { name: "petite player", enter: person("petite", "loafers"), speed: 13.6 },
  { name: "towering player with a drink", enter: person("towering", "boots"), speed: 15.6 },
  { name: "janitor", enter: () => createWalker(JANITOR_LOOK), speed: 5.92 },
  { name: "leaving agent", enter: agent("agent-claude", 1.12), speed: 3.6 },
  { name: "leaving subagent", enter: agent("agent-codex", 0.96), speed: 4.1 },
  { name: "arriving agent", enter: agent("agent-gemini", 1.12), speed: 5.8 },
  { name: "arriving subagent", enter: agent("agent-generic", 0.96), speed: 6.76 },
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
  await Promise.all(AGENTS.map((model) => loadModel(model)));
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("a foot on the ground stays where it stands", () => {
  const cases = WALKERS.flatMap((walker) =>
    [20, 30, 60, 144].flatMap((fps) => Object.keys(FOLLOW).map((follow) => ({ ...walker, fps, follow }))),
  );
  it.each(cases)("$name, $follow, $fps fps", ({ enter, speed, fps, follow }) => {
    const { root, body } = enter();
    const gait = createGait(body);
    const probe = createFootProbe(root, body.legs.map(({ ankle }) => ankle));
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
        yaw = turnToward(yaw, Math.atan2(movedX, movedZ), dt);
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

describe("legs move like legs", () => {
  it.each(WALKERS)("$name", ({ enter, speed }) => {
    const { root, body } = enter();
    root.updateMatrixWorld(true);
    const legs = body.legs.map(({ hip, knee, ankle }) => {
      const spot = (joint: THREE.Object3D) => joint.getWorldPosition(new THREE.Vector3());
      const measure = () => ({ thigh: spot(hip).distanceTo(spot(knee)), shin: spot(knee).distanceTo(spot(ankle)) });
      return { hip, knee, ankle, measure, rest: measure(), hipRest: hip.position.clone(), last: new THREE.Vector3() };
    });
    const scale = body.bodyPivot.getWorldScale(new THREE.Vector3()).y;
    const legLength = legs[0]!.hipRest.y * scale;
    const gait = createGait(body);
    const dt = 1 / 60;
    let pace = 0;
    let steps = 0;
    let highest = -Infinity;
    let lowest = Infinity;
    for (let frame = 0; frame < 420; frame += 1) {
      const isCruising = frame > 90 && frame < 270;
      pace += ((frame < 270 ? speed : 0) - pace) * Math.min(1, dt * 15);
      root.position.z += pace * dt;
      body.bodyPivot.rotation.y = 0;
      if (gait.step(dt, true).landed && isCruising) steps += 1;
      root.updateMatrixWorld(true);
      if (isCruising) {
        highest = Math.max(highest, body.bodyPivot.position.y);
        lowest = Math.min(lowest, body.bodyPivot.position.y);
      }
      for (const { hip, knee, ankle, measure, rest, hipRest, last } of legs) {
        const { thigh, shin } = measure();
        expect(thigh, `thigh in frame ${frame}`).toBeCloseTo(rest.thigh, 5);
        expect(shin, `shin in frame ${frame}`).toBeCloseTo(rest.shin, 5);
        expect(hip.position.distanceTo(hipRest)).toBeLessThan(1e-6);
        expect(knee.rotation.x, `knee in frame ${frame}`).toBeGreaterThan(-0.05);
        expect(knee.rotation.x, `knee in frame ${frame}`).toBeLessThan(2.6);
        const seen = ankle.getWorldPosition(new THREE.Vector3()).sub(root.position);
        if (frame > 0) expect(seen.distanceTo(last), `jump in frame ${frame}`).toBeLessThan(2.4 * speed * dt + 0.03);
        last.copy(seen);
      }
    }
    const stepLength = speed / (steps / 3) / legLength;
    expect(stepLength).toBeGreaterThan(1.1);
    expect(stepLength).toBeLessThan(3.4);
    expect((highest - lowest) * scale, "the body rises and falls with every step").toBeGreaterThan(0.02 * legLength);
    expect((highest - lowest) * scale).toBeLessThan(0.16 * legLength);
  });
});

describe("the body carries a run through sharp turns", () => {
  const TURNS = [0, Math.PI / 2, Math.PI / 4, (-3 * Math.PI) / 4, 0];
  const LEG_SECONDS = 0.8;

  it.each(WALKERS)("$name", ({ enter, speed }) => {
    const { root, body } = enter();
    const gait = createGait(body);
    const spot = (joint: THREE.Object3D) => joint.getWorldPosition(new THREE.Vector3());
    const facingOf = (joint: THREE.Object3D) => {
      const facing = new THREE.Vector3(0, 0, 1).transformDirection(joint.matrixWorld);
      return Math.atan2(facing.x, facing.z);
    };
    const legLength = spot(body.legs[0].hip).y;
    const turnFrom = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
    const dt = 1 / 60;
    const velocity = new THREE.Vector3();
    let yaw = 0;
    const asides: number[] = [];
    const twists: number[] = [];
    let shoulders = { least: Infinity, most: -Infinity };
    let deepestBank = 0;
    for (let frame = 0; frame < (TURNS.length * LEG_SECONDS) / dt; frame += 1) {
      const course = TURNS[Math.floor((frame * dt) / LEG_SECONDS)]!;
      velocity.x += (Math.sin(course) * speed - velocity.x) * dt * 15;
      velocity.z += (Math.cos(course) * speed - velocity.z) * dt * 15;
      root.position.addScaledVector(velocity, dt);
      yaw = turnToward(yaw, Math.atan2(velocity.x, velocity.z), dt);
      body.bodyPivot.rotation.y = yaw;
      gait.step(dt, true);
      root.updateMatrixWorld(true);
      for (const { hip, knee, ankle } of body.legs) {
        const leg = spot(ankle).sub(spot(hip));
        const aside = leg.x * Math.cos(yaw) - leg.z * Math.sin(yaw);
        asides.push(Math.abs(aside) / legLength);
        const kneeFacing = new THREE.Vector3(1, 0, 0).transformDirection(knee.matrixWorld);
        const footFacing = new THREE.Vector3(1, 0, 0).transformDirection(ankle.matrixWorld);
        twists.push(kneeFacing.angleTo(footFacing));
      }
      const twist = turnFrom(yaw, facingOf(body.spine));
      shoulders = { least: Math.min(shoulders.least, twist), most: Math.max(shoulders.most, twist) };
      const up = new THREE.Vector3(0, 1, 0).transformDirection(body.spine.matrixWorld);
      deepestBank = Math.max(deepestBank, up.angleTo(new THREE.Vector3(0, 1, 0)));
    }
    asides.sort((a, b) => a - b);
    expect(asides[Math.floor(asides.length * 0.95)], "legs swing forward and back, not out to the side").toBeLessThan(0.5);
    expect(asides.at(-1), "a leg never does the splits").toBeLessThan(0.85);
    twists.sort((a, b) => a - b);
    expect(twists[Math.floor(twists.length * 0.97)], "a foot points where its knee points").toBeLessThan(1.1);
    expect(shoulders.most - shoulders.least, "shoulders turn against the hips").toBeGreaterThan(0.2);
    expect(deepestBank, "the body leans into a turn").toBeGreaterThan(0.15);
    expect(deepestBank).toBeLessThan(0.8);
  });
});

it("walks without recomputing the matrices of parts the legs do not carry", () => {
  const { root, body } = agent("agent-claude", 1)();
  const gait = createGait(body);
  const meshes: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) meshes.push(object);
  });
  const updates = meshes.flatMap((mesh) => [vi.spyOn(mesh, "updateMatrixWorld"), vi.spyOn(mesh, "updateWorldMatrix")]);
  for (let frame = 0; frame < 30; frame += 1) {
    root.position.z += 0.08;
    gait.step(1 / 60, true);
  }
  expect(updates.length).toBeGreaterThan(20);
  for (const update of updates) expect(update).not.toHaveBeenCalled();
});
