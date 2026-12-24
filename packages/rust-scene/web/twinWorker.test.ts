import { expect, test } from "vitest";
import { Group, Object3D } from "../../web/node_modules/three/build/three.module.js";
import { createDeskWorker } from "../../web/src/lib/deskWorker3d.ts";
import { ACTIVITIES } from "./format.ts";
import { Vec, type Quat } from "./twinVector.ts";
import { Worker } from "./twinWorker.ts";

const FIT = { deskScaleX: 0.72, deskScaleZ: 0.8, robotScale: 0.96, chairScale: 0.82, hasSideMonitors: false };
const SEATING = { fit: FIT, seatToDesk: 0.7442, chairBehindSeat: 0.23646, rootY: 0.3996, seatLift: 0.3636 };
const SEAT = { z: -0.7358, rotY: Math.PI };
const HEAD = new Vec(0, 0.72, 0.01);

function buildRobot() {
  const root = new Group();
  root.position.set(0, 0, SEAT.z);
  root.rotation.y = SEAT.rotY;
  const joint = (name: string, parent: Object3D, x: number, y: number, z: number) => {
    const node = new Object3D();
    node.name = name;
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  };
  const body = joint("BodyPivot", root, 0, 0, 0);
  joint("HeadPivot", body, HEAD.x, HEAD.y, HEAD.z);
  for (const [side, sign] of [["Left", -1], ["Right", 1]] as const) {
    joint(`${side}KneePivot`, joint(`${side}LegPivot`, body, sign * 0.08, 0.355, 0), 0, -0.17, 0);
    const elbow = joint(`${side}ElbowPivot`, joint(`${side}ArmPivot`, body, sign * 0.2, 0.615, 0), 0, -0.16, 0);
    const hand = joint(`${side}HandPivot`, elbow, 0, -0.17, 0);
    joint(`${side}IndexPivot`, hand, 0, 0, 0);
    joint(`${side}FingersPivot`, hand, 0, 0, 0);
  }
  return root;
}

test("the twin moves an agent exactly like the office does", () => {
  for (const seed of [0.11, 0.775, 0.93]) {
    const root = buildRobot();
    const original = createDeskWorker(root, SEATING, seed)!;
    const { chairScale: _, ...fit } = FIT;
    const bones = (sign: number) => ({ shoulder: new Vec(sign * 0.2, 0.615, 0), upper: 0.16, lower: 0.17 });
    const twin = new Worker({ ...SEATING, ...fit, ...SEAT, seed, head: HEAD }, [bones(-1), bones(1)]);
    const quat = (name: string) => root.getObjectByName(name)!.quaternion.toArray();
    const near = (actual: readonly number[], expected: readonly number[], what: string) => {
      const distance = Math.max(...actual.map((value, index) => Math.abs(value - expected[index]!)));
      expect(distance, what).toBeLessThan(1e-9);
    };
    const turn = ({ x, y, z, w }: Quat) => [x, y, z, w];
    for (const activity of ["resting", ...ACTIVITIES, "resting"] as const) {
      for (let frame = 0; frame < 900; frame += 1) {
        original.step(1 / 60, activity, 0);
        twin.step(1 / 60, activity);
        const at = `seed ${seed}, ${activity} frame ${frame}`;
        near([twin.root.x, twin.root.y, twin.root.z, twin.scoot.at, twin.bounce.at, twin.turned], [...root.position.toArray(), original.scoot, original.bounce, original.yaw], `root at ${at}`);
        near([twin.headY], [root.getObjectByName("HeadPivot")!.position.y], `head height at ${at}`);
        near(turn(twin.bodyTurn), quat("BodyPivot"), `body at ${at}`);
        near(turn(twin.headTurn), quat("HeadPivot"), `head at ${at}`);
        near([twin.thigh, ...twin.knees], ["LeftLegPivot", "LeftKneePivot", "RightKneePivot"].map((name) => root.getObjectByName(name)!.rotation.x), `legs at ${at}`);
        for (const arm of twin.arms) {
          near(turn(arm.shoulder), quat(`${arm.side}ArmPivot`), `${arm.side} shoulder at ${at}`);
          near(turn(arm.elbow), quat(`${arm.side}ElbowPivot`), `${arm.side} elbow at ${at}`);
          near(turn(arm.hand), quat(`${arm.side}HandPivot`), `${arm.side} hand at ${at}`);
          near(turn(arm.index), quat(`${arm.side}IndexPivot`), `${arm.side} index at ${at}`);
          near(turn(arm.fingers), quat(`${arm.side}FingersPivot`), `${arm.side} fingers at ${at}`);
        }
      }
    }
  }
});
