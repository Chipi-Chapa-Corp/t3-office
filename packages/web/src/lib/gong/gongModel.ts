import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { gongTextures, PLAQUE } from "./gongPaint.ts";

export const GONG = { hangs: 1.79, middle: 1.08, radius: 0.43, face: 0.105 } as const;
export const BEATER = { grip: 0.1, head: 0.47 } as const;
export const PARTS = { disc: "GongDisc", beater: "GongBeater", plaque: "GongPlaque" } as const;

type Spot = readonly [number, number, number];

const POST = 0.6;
const SIDES = [-1, 1] as const;
const DROP = GONG.middle - GONG.hangs;
const ROPE = { x: 0.2, y: 0.335, thick: 0.0135 } as const;
const HOOK: Spot = [POST, 1.36, 0.058];
const PROFILE = [[0, 0.036], [0.05, 0.03], [0.09, 0.006], [0.12, -0.004], [0.33, -0.012], [0.39, -0.018], [0.411, -0.036], [0.414, -0.08], [0.427, -0.076], [0.43, -0.034], [0.42, -0.017], [0.395, -0.006], [0.352, 0.003], [0.34, 0.007], [0.33, 0], [0.2, 0.006], [0.113, 0.011], [0.1, 0.017], [0.08, 0.038], [0.045, 0.05], [0, 0.052]] as const;

const lathe = (outline: readonly (readonly [number, number])[], around = 40): THREE.BufferGeometry => new THREE.LatheGeometry(outline.map(([radius, y]) => new THREE.Vector2(radius, y)), around);
const tube = (path: readonly Spot[], radius: number, steps = 24): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map((spot) => new THREE.Vector3(...spot))), steps, radius, 9);
const merge = (parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));

function timber(outline: readonly (readonly [number, number])[], thick: number, bevel = 0.008): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: thick - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, bevel - thick / 2);
}

const block = (width: number, height: number, thick: number, [x, y, z]: Spot, bevel?: number): THREE.BufferGeometry =>
  timber([[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]], thick, bevel).translate(x, y, z);

const stud = ([x, y, z]: Spot, size: number, facing: 1 | -1 = 1): THREE.BufferGeometry =>
  lathe([[1, -0.2], [1, 0], [0.8, 0.26], [0.45, 0.48], [0, 0.55]], 14).scale(size, size, size).rotateX(facing * (Math.PI / 2)).translate(x, y, z);

function crossbeam(): THREE.BufferGeometry {
  const under = Array.from({ length: 15 }, (_, i) => i / 7 - 1);
  const rise = (share: number) => 0.055 * Math.abs(share) ** 4;
  return timber([...under.map((share) => [share * 0.7, 1.735 + rise(share)] as const), ...under.toReversed().map((share) => [share * 0.715, 1.85 + rise(share) * 1.5] as const)], 0.13, 0.012);
}

const FOOT = [[-0.31, 0], [-0.17, 0], [-0.12, 0.026], [0.12, 0.026], [0.17, 0], [0.31, 0], [0.31, 0.052], [0.2, 0.092], [0.09, 0.112], [-0.09, 0.112], [-0.2, 0.092], [-0.31, 0.052]] as const;
const BRACE = [[0.03, 0.1], [0.2, 0.085], [0.13, 0.13], [0.075, 0.2], [0.048, 0.29], [0.03, 0.36]] as const;

function frame(): THREE.BufferGeometry {
  const upright = SIDES.flatMap((side) => [
    block(0.088, 1.7, 0.088, [side * POST, 0.93, 0], 0.013),
    timber(FOOT, 0.12, 0.011).rotateY(Math.PI / 2).translate(side * POST, 0, 0),
    timber(BRACE, 0.05, 0.007).rotateY(Math.PI / 2).translate(side * POST, 0, 0),
    timber(BRACE, 0.05, 0.007).rotateY(-Math.PI / 2).translate(side * POST, 0, 0),
    block(0.032, 0.05, 0.17, [side * (POST + 0.062), 0.34, 0], 0.006),
  ]);
  return merge([...upright, crossbeam(), block(1.36, 0.088, 0.05, [0, 0.34, 0], 0.009), block(PLAQUE.width + 0.05, PLAQUE.height + 0.05, 0.026, [0, 0, -0.014], 0.007).rotateX(-0.24).translate(0, 0.51, 0.055)]);
}

function brass(): THREE.BufferGeometry {
  const caps = SIDES.flatMap((side) => [
    block(0.022, 0.155, 0.142, [side * 0.7, 1.862, 0], 0.005),
    block(0.102, 0.03, 0.102, [side * POST, 1.7, 0], 0.005),
    ...([1, -1] as const).flatMap((face) => [stud([side * POST, 1.79, face * 0.064], 0.017, face), stud([side * POST, 0.34, face * 0.043], 0.014, face)]),
  ]);
  const corners = SIDES.flatMap((side) => [1, -1].map((up) => stud([side * (PLAQUE.width / 2 - 0.022), up * (PLAQUE.height / 2 - 0.022), 0.0015], 0.0075).rotateX(-0.24).translate(0, 0.51, 0.055)));
  const [x, y, z] = HOOK;
  return merge([...caps, ...corners, tube([[x, y, z - 0.02], [x, y, z + 0.03], [x, y - 0.018, z + 0.046], [x, y + 0.004, z + 0.06]], 0.0052, 12), stud([x, y, z - 0.013], 0.015)]);
}

function ropes(): THREE.BufferGeometry {
  const { x, y, thick } = ROPE;
  const [hole, over] = [DROP + y, 0.082];
  return merge(
    SIDES.flatMap((side) => [
      tube([[side * x, hole, -0.045], [side * x, hole + 0.012, 0.035], [side * x, hole + 0.1, 0.066], [side * x, -0.06, 0.078], [side * x, over - 0.01, 0.072], [side * x, over, 0], [side * x, over - 0.01, -0.072], [side * x, -0.06, -0.078], [side * x, hole + 0.1, -0.062], [side * x, hole, -0.045]], thick, 54),
      new THREE.SphereGeometry(0.026, 14, 10).scale(1, 1.15, 0.9).translate(side * x, hole + 0.055, 0.056),
      tube([[side * x, hole + 0.04, 0.066], [side * (x + 0.012), hole - 0.02, 0.07], [side * (x + 0.006), hole - 0.075, 0.062]], 0.0085, 10),
      new THREE.ConeGeometry(0.015, 0.045, 10).translate(side * (x + 0.006), hole - 0.09, 0.062),
    ]),
  );
}

function disc(): THREE.BufferGeometry {
  const geometry = lathe(PROFILE, 72).rotateX(Math.PI / 2);
  const { position, uv } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  for (let i = 0; i < position!.count; i += 1) uv!.setXY(i, 0.5 + position!.getX(i) / (GONG.radius * 2), 0.5 + position!.getY(i) / (GONG.radius * 2));
  return geometry.translate(0, DROP, 0);
}

const { head } = BEATER;
const HANDLE = [[0, -0.004], [0.012, 0], [0.0165, 0.008], [0.0165, 0.02], [0.0125, 0.03], [0.0135, 0.09], [0.0115, 0.16], [0.0105, 0.38], [0.012, head]] as const;
const FELT = [[0, head - 0.05], [0.03, head - 0.048], [0.05, head - 0.034], [0.06, head - 0.012], [0.061, head + 0.012], [0.051, head + 0.034], [0.03, head + 0.047], [0, head + 0.05]] as const;

function cord(): THREE.BufferGeometry {
  const neck = [0, 1, 2, 3].map((turn) => new THREE.TorusGeometry(0.0185 + (turn % 2) * 0.0015, 0.0048, 7, 18).rotateX(Math.PI / 2).translate(0, head - 0.052 - turn * 0.0085, 0));
  const seams = Array.from({ length: 6 }, (_, i) => new THREE.TorusGeometry(0.0505, 0.0022, 6, 22, Math.PI).rotateZ(Math.PI / 2).scale(1.21, 1, 1).rotateY((i / 6) * Math.PI * 2).translate(0, head, 0));
  const loop = tube([[0, 0.012, 0.012], [0.014, -0.03, 0.006], [0, -0.062, 0], [-0.014, -0.03, -0.006], [0, 0.012, -0.012]], 0.0034, 18);
  return merge([...neck, ...seams, loop]);
}

const SHAPES = { frame, brass, ropes, disc, handle: () => lathe(HANDLE, 16), felt: () => lathe(FELT, 28), cord, plate: () => new THREE.PlaneGeometry(PLAQUE.width, PLAQUE.height) } as const;
type ShapeName = keyof typeof SHAPES;
const made = new Map<ShapeName, THREE.BufferGeometry>();

function part(shape: ShapeName, material: THREE.Material): THREE.Mesh {
  const geometry = made.get(shape) ?? SHAPES[shape]();
  made.set(shape, geometry);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.sharedGeometry = true;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function buildBeater(): THREE.Group {
  return new THREE.Group().add(
    part("handle", new THREE.MeshStandardMaterial({ color: 0x4a2a1a, roughness: 0.5 })),
    part("felt", new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.95 })),
    part("cord", new THREE.MeshStandardMaterial({ color: 0xa8322c, roughness: 0.8 })),
  );
}

export function buildGong(): THREE.Group {
  const textures = gongTextures();
  const swinging = new THREE.Group().add(part("disc", new THREE.MeshStandardMaterial({ map: textures.disc, roughness: 0.34, metalness: 0.3 })), part("ropes", new THREE.MeshStandardMaterial({ color: 0xb23a31, roughness: 0.85 })));
  swinging.name = PARTS.disc;
  swinging.position.y = GONG.hangs;
  const beater = buildBeater();
  beater.name = PARTS.beater;
  beater.position.set(HOOK[0], HOOK[1] - 0.052, HOOK[2] + 0.05);
  beater.rotation.z = Math.PI;
  const plate = part("plate", new THREE.MeshStandardMaterial({ map: textures.plaque, roughness: 0.4, metalness: 0.2 }));
  plate.name = PARTS.plaque;
  plate.rotation.x = -0.24;
  plate.position.set(0, 0.51, 0.056);
  return new THREE.Group().add(
    part("frame", new THREE.MeshStandardMaterial({ map: textures.grain, roughness: 0.42 })),
    part("brass", new THREE.MeshStandardMaterial({ color: 0xb0761f, roughness: 0.3, metalness: 0.35 })),
    swinging,
    beater,
    plate,
  );
}
