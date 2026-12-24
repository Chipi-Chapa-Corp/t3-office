import { beforeEach, describe, expect, it } from "vitest";
import { encodeLook, lookOfIdentity } from "@t3-office/protocol";
import { seeded } from "../world/random.ts";
import type { Neighbour } from "./attention.ts";
import { Expression } from "./expression.ts";
import { createSkeleton } from "./skeleton.ts";

const DT = 1 / 60;
const LOOK = encodeLook(lookOfIdentity("ann"));

class Actor implements Neighbour {
  readonly skeleton = createSkeleton(LOOK);
  readonly expression: Expression;
  voice = 0;
  isWaving = false;
  isAsleep = false;
  partner: Actor | null = null;
  isMeetingHands = false;
  nod = 0;

  constructor(seed: number, x: number, z: number) {
    this.expression = new Expression(this.skeleton, seeded(seed));
    this.moveTo(x, z);
  }

  moveTo(x: number, z: number): void {
    this.skeleton.root.position.set(x, 0, z);
    this.skeleton.root.updateMatrixWorld(true);
  }
}

let ann: Actor;
let bob: Actor;
let cat: Actor;

function* live(seconds: number, company: readonly Actor[] = [ann, bob, cat]): Generator<Actor> {
  for (let frame = 0; frame < seconds / DT; frame += 1) {
    for (const actor of company) {
      actor.expression.turnHead(DT, 1, { turn: 0, tilt: 0 }, actor.nod);
      actor.skeleton.root.updateMatrixWorld(true);
      actor.expression.step(actor, company, DT);
    }
    yield ann;
  }
}

const pass = (seconds: number, company?: readonly Actor[]) => Array.from(live(seconds, company)).at(-1)!;
const headTurn = () => ann.skeleton.head.rotation.y;

beforeEach(() => {
  ann = new Actor(1, 0, 0);
  bob = new Actor(2, 5, 1);
  cat = new Actor(3, -5, 1);
});

describe("a living face", () => {
  it("keeps its eyes shut in sleep and opens them afterwards", () => {
    ann.isAsleep = true;
    expect(Array.from(live(12), ({ skeleton }) => skeleton.gaze.visible).some(Boolean)).toBe(false);
    ann.isAsleep = false;
    expect(Array.from(live(1), ({ skeleton }) => skeleton.gaze.visible).some(Boolean)).toBe(true);
  });

  it("blinks several times a minute, briefly, and not together with others", () => {
    const shut = { ann: 0, bob: 0, both: 0, blinks: 0 };
    let wasShut = false;
    for (const { skeleton } of live(60)) {
      const [isAnnShut, isBobShut] = [skeleton, bob.skeleton].map(({ gaze }) => !gaze.visible);
      if (isAnnShut && !wasShut) shut.blinks += 1;
      wasShut = isAnnShut!;
      if (isAnnShut) shut.ann += DT;
      if (isAnnShut && isBobShut) shut.both += DT;
    }
    expect(shut.blinks).toBeGreaterThan(8);
    expect(shut.blinks).toBeLessThan(40);
    expect(shut.ann).toBeLessThan(5);
    expect(shut.both).toBeLessThan(shut.ann / 2);
  });

  it("nods while it looks at somebody, and the head comes back up", () => {
    ann.partner = bob;
    pass(2);
    const level = ann.skeleton.head.rotation.x;
    ann.nod = 0.1;
    pass(1);
    expect(ann.skeleton.head.rotation.x).toBeCloseTo(level + 0.1, 2);
    ann.nod = 0;
    pass(1);
    expect(ann.skeleton.head.rotation.x).toBeCloseTo(level, 2);
  });

  it("looks at the partner of a high five however loud others are, up at the hands when they meet and back into the eyes", () => {
    bob.moveTo(0.3, 0.88);
    bob.skeleton.leftArm.rotation.x = -2.9;
    bob.skeleton.root.updateMatrixWorld(true);
    cat.voice = 1;
    ann.partner = bob;
    pass(1);
    const intoTheEyes = ann.skeleton.gaze.rotation.x + ann.skeleton.head.rotation.x;
    expect(headTurn()).toBeGreaterThan(0.2);
    ann.isMeetingHands = true;
    pass(0.16);
    expect(ann.skeleton.gaze.rotation.x + ann.skeleton.head.rotation.x).toBeLessThan(intoTheEyes - 0.03);
    ann.isMeetingHands = false;
    pass(1);
    expect(ann.skeleton.gaze.rotation.x + ann.skeleton.head.rotation.x).toBeCloseTo(intoTheEyes, 1);
  });

  it("turns to whoever speaks, stays with them between words and turns back afterwards", () => {
    pass(1);
    expect(Math.abs(headTurn())).toBeLessThan(0.05);
    bob.voice = 0.6;
    pass(1);
    expect(headTurn()).toBeGreaterThan(0.6);
    bob.voice = 0;
    pass(0.4);
    expect(headTurn()).toBeGreaterThan(0.6);
    cat.voice = 0.6;
    pass(1.2);
    expect(headTurn()).toBeLessThan(-0.6);
    cat.voice = 0;
    pass(4);
    expect(Math.abs(headTurn())).toBeLessThan(0.05);
  });

  it("notices somebody who comes close, then loses interest although they stay", () => {
    pass(1);
    bob.moveTo(1.2, 1);
    pass(1.2);
    expect(headTurn()).toBeGreaterThan(0.5);
    pass(5);
    expect(Math.abs(headTurn())).toBeLessThan(0.1);
  });

  it("leads with the eyes, and neither neck nor eyes turn further than a person can", () => {
    bob.moveTo(3, -1.5);
    bob.voice = 1;
    pass(0.08);
    expect(ann.skeleton.gaze.rotation.y).toBeGreaterThan(0.02);
    expect(headTurn()).toBeLessThan(0.6);
    pass(3);
    expect(headTurn()).toBeLessThanOrEqual(1.05);
    bob.moveTo(0, -3);
    pass(3);
    expect(Math.abs(headTurn())).toBeLessThan(0.05);
  });

  it("smiles back at a wave and lets the smile go", () => {
    pass(1);
    const calm = ann.skeleton.smile.scale.y;
    bob.isWaving = true;
    pass(1);
    expect(ann.skeleton.smile.scale.y).toBeGreaterThan(calm * 1.5);
    expect(bob.skeleton.smile.scale.y).toBeGreaterThan(calm * 1.5);
    expect(cat.skeleton.smile.scale.y).toBeCloseTo(calm, 1);
    bob.isWaving = false;
    pass(5);
    expect(ann.skeleton.smile.scale.y).toBeCloseTo(calm, 1);
  });

  it("opens the mouth as far as the voice is loud and closes it in silence", () => {
    const openAt = (voice: number) => {
      ann.voice = voice;
      const { mouth } = pass(1).skeleton;
      return mouth.visible ? mouth.scale.y : 0;
    };
    expect([openAt(0), openAt(0.2), openAt(0.9), openAt(0)]).toEqual([0, expect.closeTo(0.45, 1), expect.closeTo(1.32, 1), 0]);
  });
});
