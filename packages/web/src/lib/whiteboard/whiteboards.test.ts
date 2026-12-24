import { BOARD, type PlacedFurniture, WORLD_SCALE, defaultLook, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { relaxFingers } from "../people/armPose.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../people/skeleton.ts";
import { BoardStore } from "./boardStore.ts";
import { type Place, Whiteboards, stepAlongBoard } from "./whiteboards.ts";

const ITEM: PlacedFurniture = { id: "b", kind: "whiteboard", x: 400, y: 700, rotation: 0.7, lit: true };
const FIST = 0.03;
const PEN = 0.15;

function stepUp(height: "petite" | "average" | "towering") {
  const store = new BoardStore(() => undefined, () => undefined);
  const boards = new Whiteboards(store);
  boards.hang([ITEM], () => 0);
  const skeleton = createSkeleton(encodeLook({ ...defaultLook("ann"), height }));
  const root = new THREE.Group().add(skeleton.root);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  const draw = (x: number, y: number) => {
    store.hear({ type: "board_pointed", board: "b", by: "ann", x, y, isDown: true, tool: "pointer", selected: [] });
    const place = boards.placeFor("b", "ann");
    root.position.set(place.x * WORLD_SCALE, 0, place.y * WORLD_SCALE);
    for (let frame = 0; frame < 60; frame += 1) {
      for (const joint of [skeleton.body, skeleton.leftArm, skeleton.leftElbow, skeleton.leftLeg, skeleton.rightLeg, skeleton.leftKnee, skeleton.rightKnee]) joint.rotation.set(0, 0, 0);
      skeleton.body.position.set(0, 0, 0);
      skeleton.body.rotation.y = boards.facing("b")!;
      relaxFingers(body);
      root.updateMatrixWorld(true);
      boards.pose("ann", "b", body, false, 1 / 60);
    }
    root.updateMatrixWorld(true);
    const { position: nib, quaternion } = boards.root.children[0]!;
    const wanted = new THREE.Vector3((x - BOARD.width / 2) / 1000, 1.274 + (BOARD.height / 2 - y) / 1000, 0.0495).applyMatrix4(new THREE.Matrix4().makeRotationY(ITEM.rotation).setPosition(ITEM.x * WORLD_SCALE, 0, ITEM.y * WORLD_SCALE));
    const hand = body.arms[0].hand.getWorldPosition(new THREE.Vector3()).sub(nib);
    const alongThePen = hand.dot(new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion));
    return { off: nib.distanceTo(wanted), alongThePen, besideThePen: Math.sqrt(hand.lengthSq() - alongThePen ** 2) };
  };
  return { draw, boards };
}

describe.each(["petite", "average", "towering"] as const)("a %s person at the board", (height) => {
  it("reaches every corner of it with the pen in the hand", () => {
    const { draw } = stepUp(height);
    const misses: string[] = [];
    for (const x of [30, 400, 740, 1100, 1450]) {
      for (const y of [30, 300, 520, 800, 1010]) {
        const { off, alongThePen, besideThePen } = draw(x, y);
        if (off > 0.03 || besideThePen > FIST || alongThePen < 0 || alongThePen > PEN) misses.push(`${x},${y}: ${Math.round(off * 1000)} mm from the line, hand ${Math.round(besideThePen * 1000)} mm beside the pen`);
      }
    }
    expect(misses).toEqual([]);
  });
});

it("knows who stands before a board and not behind it", () => {
  const { boards } = stepUp("average");
  const at = (before: number) => boards.near(ITEM.x * WORLD_SCALE + Math.sin(ITEM.rotation) * before, ITEM.y * WORLD_SCALE + Math.cos(ITEM.rotation) * before);
  expect([at(1), at(-1), at(3)]).toEqual([ITEM, null, null]);
});

it.each([
  ["the same place", 100, 101, 110, 110],
  ["places on the far side of each other", 80, 130, 140, 70],
])("lets two people who want %s stand still side by side", (_, ann, bob, annWants, bobWants) => {
  let places: [Place, Place] = [{ x: ann, y: 0 }, { x: bob, y: 0 }];
  let steps = 0;
  for (let frame = 0; frame < 600; frame += 1) {
    const [a, b] = places;
    const next = [stepAlongBoard(a, { x: annWants, y: 0 }, [b], 0.6), stepAlongBoard(b, { x: bobWants, y: 0 }, [a], 0.6)];
    if (frame > 300) steps += next.filter(Boolean).length;
    places = [next[0] ?? a, next[1] ?? b];
  }
  expect(steps).toBe(0);
  expect(Math.abs(places[0].x - places[1].x)).toBeGreaterThan(17);
});
