import type { Collider } from "@t3-office/protocol";
import { expect, it } from "vitest";
import { ColliderField, FIELD_REACH, LONGEST_STEP } from "./colliderField.ts";
import { resolveCircleCollisions, sampleColliderSupportY } from "./collisions.ts";

let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (from: number, to: number) => from + random() * (to - from);

function anyCollider(): Collider {
  const [halfW, halfH, round, angle] = [between(1, 90), between(1, 90), between(0, 12), between(0, Math.PI)];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return {
    x: between(-900, 900),
    y: between(-900, 900),
    halfW,
    halfH,
    round,
    cos,
    sin,
    reachX: Math.abs(cos) * halfW + Math.abs(sin) * halfH + round,
    reachY: Math.abs(sin) * halfW + Math.abs(cos) * halfH + round,
    bottom: -0.5,
    top: between(0, 1),
  };
}

it("answers for one spot exactly as the whole office would", () => {
  const field = new ColliderField(Array.from({ length: 300 }, anyCollider));
  let supported = 0;
  let blocked = 0;
  for (let probe = 0; probe < 5000; probe += 1) {
    const [x, y, radius] = [between(-1100, 1100), between(-1100, 1100), between(1, FIELD_REACH)];
    const near = field.around(x, y);
    const support = sampleColliderSupportY(x, y, radius, field.all, 0.5);
    expect(sampleColliderSupportY(x, y, radius, near, 0.5)).toBe(support);
    const moves = (colliders: readonly Collider[]) => {
      const free = resolveCircleCollisions(x, y, radius, colliders);
      return free.x !== x || free.y !== y;
    };
    expect(moves(near)).toBe(moves(field.all));
    if (support > 0) supported += 1;
    if (moves(near)) blocked += 1;
  }
  expect(supported).toBeGreaterThan(100);
  expect(blocked).toBeGreaterThan(100);
});

it("lets a walker slide along everything exactly as the whole office would", () => {
  const field = new ColliderField(Array.from({ length: 300 }, anyCollider));
  const radius = 9;
  let stopped = 0;
  for (let probe = 0; probe < 20_000; probe += 1) {
    const from = { x: between(-900, 900), y: between(-900, 900) };
    const start = resolveCircleCollisions(from.x, from.y, radius, field.all);
    if (start.x !== from.x || start.y !== from.y) continue;
    const [angle, length] = [between(0, 2 * Math.PI), between(0, LONGEST_STEP * 1.5)];
    const to = { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
    const reached = resolveCircleCollisions(to.x, to.y, radius, field.all);
    expect(resolveCircleCollisions(to.x, to.y, radius, field.along(from, to))).toEqual(reached);
    if (reached.x !== to.x || reached.y !== to.y) stopped += 1;
  }
  expect(stopped).toBeGreaterThan(500);
});
