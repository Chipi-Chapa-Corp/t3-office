// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Object3D, PerspectiveCamera, Vector3 } from "three";
import { ColliderField } from "../colliderField.ts";
import { ANY_PITCH } from "./cellar/cellarPlan.ts";
import { Viewpoint } from "./viewpoint.ts";

const FIRST_PERSON = 0.13;
const canvas = document.createElement("canvas");
const zoom = { current: FIRST_PERSON };
const yaw = { current: 0 };
const pitch = { current: 0 };
let holder: Element | null;
let isWindowOpen: boolean;
let viewpoint: Viewpoint;

function wait(seconds: number, body = new Object3D(), head: Object3D | null = null, ridingBody: Object3D | null = null) {
  for (let frame = 0; frame < seconds * 30; frame++) {
    viewpoint.update({ focus: body.position, head, ridingBody, distance: 20, buildings: [], solids: new ColliderField([]), floorAt: () => 0, room: null, space: null, leastPitchAt: () => ANY_PITCH, rose: 0, eye: null, widens: 0, dt: 1 / 30 });
  }
}

function hold(element: Element | null) {
  holder = element;
  document.dispatchEvent(new Event("pointerlockchange"));
}

beforeEach(() => {
  holder = null;
  isWindowOpen = false;
  [zoom.current, yaw.current, pitch.current] = [FIRST_PERSON, 0, 0];
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => holder });
  document.exitPointerLock = () => hold(null);
  canvas.requestPointerLock = async () => hold(canvas);
  viewpoint = new Viewpoint(canvas, new PerspectiveCamera(), { yaw, pitch, zoom }, vi.fn(), () => isWindowOpen);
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
    wait(3, body, head, ridingBody);
    return viewpoint.position;
  };
  const eyes = head.localToWorld(new Vector3(0, 0.2, 0.06));
  expect(settle(body).distanceTo(eyes)).toBeLessThan(0.01);
  expect(settle(null).distanceTo(new Vector3(4, eyes.y, 7))).toBeLessThan(0.01);
});

describe("where the browser refuses to lock the mouse", () => {
  const WIDTH = 1200;
  const HEIGHT = 800;
  const FORBIDDEN = new DOMException("The root document of this element is not valid for pointer lock.", "SecurityError");
  const TOO_SOON = new DOMException("Pointer lock cannot be acquired immediately after the user has exited the lock.", "SecurityError");
  const NOT_PRESSED = new DOMException("A user gesture is required to request Pointer Lock.", "NotAllowedError");
  const mouse = (type: string, clientX = 0, clientY = 0) => canvas.dispatchEvent(Object.assign(new Event(type), { pointerType: "mouse", clientX, clientY, movementX: 0, movementY: 0 }));
  const slide = (from: number, to: number, y = HEIGHT / 2) => {
    for (let step = 0; step <= 20; step++) mouse("pointermove", from + ((to - from) * step) / 20, y);
  };
  const refuse = (refusal: DOMException) => (canvas.requestPointerLock = () => Promise.reject(refusal));
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const click = async () => {
    const isTaken = viewpoint.takesPress(0);
    await settle();
    return isTaken;
  };
  const turnedDuring = (act: () => void) => {
    const before = yaw.current;
    act();
    return yaw.current - before;
  };

  beforeEach(() => {
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT }) as DOMRect;
    refuse(FORBIDDEN);
  });

  it("looks where the mouse goes with no button pressed, and acts on what is in the middle", async () => {
    const ahead = viewpoint.sight!.direction.clone();
    expect(await click()).toBe(true);
    expect(turnedDuring(() => slide(500, 700))).toBeCloseTo(-0.44);
    expect(viewpoint.isHoldingMouse).toBe(true);
    expect(viewpoint.sight!.direction.angleTo(ahead)).toBeCloseTo(0);
    expect(await click()).toBe(false);
    expect(viewpoint.aim({ button: 0, clientX: 7, clientY: 7, shiftKey: false, pointerId: 1 } as PointerEvent)).toMatchObject({ clientX: WIDTH / 2, clientY: HEIGHT / 2 });
  });

  it("stands still while the mouse rests in the middle", async () => {
    await click();
    slide(500, 700);
    expect(turnedDuring(() => wait(2))).toBe(0);
  });

  it.each([
    ["right", WIDTH - 60, WIDTH - 2, -1],
    ["left", 60, 1, 1],
  ])("goes on turning to the %s at the edge, faster the closer", async (_side, near, edge, sign) => {
    await click();
    slide(WIDTH / 2, near);
    const slow = turnedDuring(() => wait(2)) * sign;
    slide(near, edge);
    const fast = turnedDuring(() => wait(2)) * sign;
    expect(slow).toBeGreaterThan(0.2);
    expect(fast).toBeGreaterThan(slow * 1.5);
    expect(fast).toBeLessThan(5);
  });

  it("stops turning when the mouse comes back a little from the edge", async () => {
    await click();
    slide(WIDTH / 2, WIDTH - 5);
    wait(1);
    slide(WIDTH - 5, WIDTH - 30);
    wait(1);
    expect(Math.abs(turnedDuring(() => wait(1)))).toBeLessThan(0.01);
  });

  it("does not run away when the mouse is taken right at the edge", async () => {
    await click();
    mouse("pointermove", WIDTH - 3, 300);
    expect(turnedDuring(() => wait(1))).toBeCloseTo(0);
  });

  it("stops when the cursor leaves, and does not jump when it comes back elsewhere", async () => {
    await click();
    slide(WIDTH / 2, WIDTH - 1);
    wait(1);
    mouse("pointerleave");
    expect(turnedDuring(() => wait(1))).toBe(0);
    expect(turnedDuring(() => mouse("pointermove", 20, 700))).toBe(0);
    expect(turnedDuring(() => wait(1))).toBe(0);
  });

  it("reaches straight up and straight down before the mouse runs out of screen, and never turns over", async () => {
    await click();
    for (let y = HEIGHT / 2; y <= HEIGHT; y += 10) mouse("pointermove", 600, y);
    expect(pitch.current).toBeCloseTo(1.5);
    wait(1);
    expect(pitch.current).toBeCloseTo(1.5);
    for (let y = HEIGHT; y >= 0; y -= 10) mouse("pointermove", 600, y);
    expect(pitch.current).toBeCloseTo(-1.5);
  });

  it("gives the cursor back on Esc without closing anything else, and takes it on the next press", async () => {
    const elsewhere = vi.fn();
    window.addEventListener("keydown", elsewhere);
    const escape = () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await click();
    escape();
    expect(viewpoint.isHoldingMouse).toBe(false);
    expect(turnedDuring(() => slide(300, 900))).toBe(0);
    expect(elsewhere).not.toHaveBeenCalled();
    escape();
    expect(elsewhere).toHaveBeenCalledOnce();
    window.removeEventListener("keydown", elsewhere);
    await click();
    expect(viewpoint.isHoldingMouse).toBe(true);
  });

  it("gives the cursor to a window, and looks on without a press when it closes", async () => {
    await click();
    isWindowOpen = true;
    viewpoint.release();
    expect(viewpoint.isHoldingMouse).toBe(false);
    isWindowOpen = false;
    viewpoint.resume();
    await settle();
    expect(viewpoint.isHoldingMouse).toBe(true);
  });

  it("looks around right after Esc too, and locks the mouse on a later press", async () => {
    refuse(TOO_SOON);
    for (let press = 0; press < 3; press++) await click();
    expect(viewpoint.isHoldingMouse).toBe(true);
    expect(holder).toBeNull();
    canvas.requestPointerLock = async () => hold(canvas);
    expect(await click()).toBe(false);
    expect(holder).toBe(canvas);
    slide(WIDTH / 2, WIDTH - 1);
    expect(turnedDuring(() => wait(1))).toBe(0);
  });

  it("waits for a press when that is all the browser misses", async () => {
    refuse(NOT_PRESSED);
    viewpoint.resume();
    await settle();
    expect(viewpoint.isHoldingMouse).toBe(false);
  });

  it("lets go when a finger touches the screen", async () => {
    await click();
    canvas.dispatchEvent(Object.assign(new Event("pointerdown"), { pointerType: "touch", clientX: 5, clientY: 5 }));
    expect(viewpoint.isHoldingMouse).toBe(false);
  });
});
