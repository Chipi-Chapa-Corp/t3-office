// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Object3D, PerspectiveCamera, Vector3 } from "three";
import { ColliderField } from "../colliderField.ts";
import { ANY_PITCH } from "./cellar/cellarPlan.ts";
import { Viewpoint } from "./viewpoint.ts";

const FIRST_PERSON = 0.13;
const canvas = document.createElement("canvas");
const zoom = { current: FIRST_PERSON };
let holder: Element | null;
let isWindowOpen: boolean;
let viewpoint: Viewpoint;

function hold(element: Element | null) {
  holder = element;
  document.dispatchEvent(new Event("pointerlockchange"));
}

beforeEach(() => {
  holder = null;
  isWindowOpen = false;
  zoom.current = FIRST_PERSON;
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => holder });
  document.exitPointerLock = () => hold(null);
  canvas.requestPointerLock = async () => hold(canvas);
  viewpoint = new Viewpoint(canvas, new PerspectiveCamera(), { yaw: { current: 0 }, pitch: { current: 0 }, zoom }, vi.fn(), () => isWindowOpen);
});
afterEach(() => viewpoint.dispose());

it("takes the mouse again when the last window closes", () => {
  viewpoint.takesPress(0);
  isWindowOpen = true;
  viewpoint.release();
  expect(viewpoint.isHoldingMouse).toBe(false);
  isWindowOpen = false;
  viewpoint.resume();
  expect(viewpoint.isHoldingMouse).toBe(true);
});

it("leaves the mouse to an open window, whatever is pressed beside it", () => {
  isWindowOpen = true;
  expect(viewpoint.takesPress(0)).toBe(false);
  viewpoint.resume();
  expect(viewpoint.isHoldingMouse).toBe(false);
});

it("never takes the mouse from someone who looks from above", () => {
  zoom.current = 1;
  viewpoint.resume();
  expect(viewpoint.isHoldingMouse).toBe(false);
});

it("lets a finger press what it touches instead of asking for the mouse, and forgets it when it lifts", () => {
  const touch = (type: string) => canvas.dispatchEvent(Object.assign(new Event(type), { pointerType: "touch", clientX: 0, clientY: 0 }));
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect;
  const ahead = viewpoint.sight!.direction.clone();
  touch("pointerdown");
  expect(viewpoint.isByTouch).toBe(true);
  expect(viewpoint.takesPress(0)).toBe(false);
  expect(viewpoint.sight!.direction.angleTo(ahead)).toBeGreaterThan(0.1);
  touch("pointerup");
  expect(viewpoint.sight!.direction.angleTo(ahead)).toBeCloseTo(0);
});

it("looks out of the head of someone who leans over a ride, and out of the middle of someone on foot", () => {
  const body = new Object3D();
  const head = new Object3D();
  head.position.set(0, 1.2, 0.3);
  body.add(head);
  body.position.set(4, 0, 7);
  body.rotation.y = Math.PI / 2;
  const settle = (ridingBody: Object3D | null) => {
    for (let frame = 0; frame < 90; frame++) {
      viewpoint.update({ focus: body.position, head, ridingBody, distance: 20, buildings: [], solids: new ColliderField([]), floorAt: () => 0, room: null, space: null, leastPitchAt: () => ANY_PITCH, rose: 0, eye: null, widens: 0, dt: 1 / 30 });
    }
    return viewpoint.position;
  };
  const eyes = head.localToWorld(new Vector3(0, 0.2, 0.06));
  expect(settle(body).distanceTo(eyes)).toBeLessThan(0.01);
  expect(settle(null).distanceTo(new Vector3(4, eyes.y, 7))).toBeLessThan(0.01);
});
