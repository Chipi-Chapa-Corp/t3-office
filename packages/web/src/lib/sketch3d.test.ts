import { SKETCH_LINES } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it } from "vitest";
import { drawSketch, SKETCH } from "./sketch3d.ts";

it("a board shows as many lines as were drawn on it and is empty again after a wipe", () => {
  const board = new THREE.Group();
  const own = board.add(new THREE.Object3D()).children.length;
  for (const lines of [1, 2, SKETCH_LINES, 0, 3]) {
    drawSketch(board, lines);
    expect(board.children).toHaveLength(own + lines);
  }
  expect(SKETCH).toHaveLength(SKETCH_LINES);
});
