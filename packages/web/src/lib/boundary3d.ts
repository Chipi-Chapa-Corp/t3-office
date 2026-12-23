import * as THREE from "three";
import {
  MODEL_SOLIDS,
  WORLD_SCALE,
  createCollider,
  getOfficeExteriorBounds,
  placeSolids,
  type Collider,
  type OfficeLayout,
} from "@t3-office/protocol";
import type { VehiclePose } from "./vehicleRide.ts";
import type { BuiltExteriorWorld } from "./exteriorWorld3d.ts";
import { type InstanceTransform, buildInstancedGLB } from "./modelLoader.ts";

export interface Boundary {
  readonly root: THREE.Group;
  readonly colliders: readonly Collider[];
  step(vehicles: readonly VehiclePose[], dt: number): boolean;
  dispose(): void;
}

const HEDGE_SCALE = 1.7;
const HEDGE_SPACING = 2.5;
const GATE_MARGIN = 0.5;
const GATE_REACH = 11;
const GATE_OPEN_ANGLE = 1.42;
const GATE_SPEED = 2.6;
const BAR_HEIGHT = 0.95;
const BAR_STRIPES = 9;
const POST_HALF = 0.14;

export function buildBoundary(layout: OfficeLayout, exterior: BuiltExteriorWorld): Boundary | null {
  if (!exterior.throughRoad) return null;
  const bounds = getOfficeExteriorBounds(layout);
  const minX = bounds.x * WORLD_SCALE;
  const maxX = (bounds.x + bounds.w) * WORLD_SCALE;
  const minZ = bounds.y * WORLD_SCALE;
  const maxZ = (bounds.y + bounds.h) * WORLD_SCALE;
  const { x: roadX, halfWidth } = exterior.throughRoad;
  const gateHalf = halfWidth + GATE_MARGIN;
  const root = new THREE.Group();
  const bushes: InstanceTransform[] = [];

  const growHedge = (fromX: number, fromZ: number, toX: number, toZ: number) => {
    const length = Math.hypot(toX - fromX, toZ - fromZ);
    const count = Math.ceil(length / HEDGE_SPACING);
    const facing = Math.abs(toX - fromX) > Math.abs(toZ - fromZ) ? 0 : Math.PI / 2;
    for (let i = 0; i <= count; i += 1) {
      const x = fromX + ((toX - fromX) * i) / count;
      const z = fromZ + ((toZ - fromZ) * i) / count;
      bushes.push({
        x,
        y: exterior.sampleGroundY(x, z) - 0.03,
        z,
        sx: HEDGE_SCALE,
        sy: HEDGE_SCALE,
        sz: HEDGE_SCALE,
        rotY: facing + (i % 2) * Math.PI,
      });
    }
  };
  const bushHalf = 0.9 * HEDGE_SCALE;
  for (const z of [minZ, maxZ]) {
    growHedge(minX, z, roadX - gateHalf - bushHalf, z);
    growHedge(roadX + gateHalf + bushHalf, z, maxX, z);
  }
  growHedge(minX, minZ, minX, maxZ);
  growHedge(maxX, minZ, maxX, maxZ);
  const hedge = buildInstancedGLB("exterior/bush", bushes, { receiveShadow: true });
  if (hedge) root.add(hedge);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.5, metalness: 0.4 });
  const stripeMats = [0xf8fafc, 0xe5484d].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1 }),
  );
  const postGeo = new THREE.BoxGeometry(POST_HALF * 2, BAR_HEIGHT + 0.2, POST_HALF * 2);
  const stripeGeo = new THREE.BoxGeometry((gateHalf * 2) / BAR_STRIPES, 0.16, 0.09);
  const gates = [minZ, maxZ].map((z) => {
    const y = exterior.sampleGroundY(roadX, z);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(roadX + side * gateHalf, y + (BAR_HEIGHT + 0.2) / 2, z);
      root.add(post);
    }
    const bar = new THREE.Group();
    bar.position.set(roadX - gateHalf, y + BAR_HEIGHT, z);
    for (let i = 0; i < BAR_STRIPES; i += 1) {
      const stripe = new THREE.Mesh(stripeGeo, stripeMats[i % 2]);
      stripe.position.x = ((i + 0.5) * gateHalf * 2) / BAR_STRIPES;
      bar.add(stripe);
    }
    root.add(bar);
    return { bar, z };
  });

  return {
    root,
    colliders: [
      ...placeSolids(
        bushes.map((bush) => ({ model: "exterior/bush" as const, ...bush })),
        MODEL_SOLIDS,
      ),
      ...gates.map(({ z }) =>
        createCollider(
          roadX / WORLD_SCALE,
          z / WORLD_SCALE,
          (gateHalf + POST_HALF) / WORLD_SCALE,
          POST_HALF / WORLD_SCALE,
          BAR_HEIGHT + 0.2,
        ),
      ),
    ],
    step(vehicles, dt) {
      let hasMoved = false;
      for (const { bar, z } of gates) {
        const isNear = vehicles.some(
          (vehicle) => Math.abs(vehicle.x - roadX) < gateHalf && Math.abs(vehicle.z - z) < GATE_REACH,
        );
        const target = isNear ? GATE_OPEN_ANGLE : 0;
        const turn = Math.max(-GATE_SPEED * dt, Math.min(GATE_SPEED * dt, target - bar.rotation.z));
        if (turn === 0) continue;
        bar.rotation.z += turn;
        bar.updateMatrixWorld();
        hasMoved = true;
      }
      return hasMoved;
    },
    dispose() {
      for (const resource of [postGeo, stripeGeo, postMat, ...stripeMats]) resource.dispose();
    },
  };
}
