import * as THREE from "three";
import type { GraffitiStroke } from "@t3-office/protocol";
import { onRelease } from "./releases.ts";

const SPRAY_DAB_GEO = new THREE.CircleGeometry(1, 14);
const UP_VEC = new THREE.Vector3(0, 0, 1);

let cachedSprayTexture: THREE.CanvasTexture | null = null;

onRelease(() => (cachedSprayTexture = null));

function getSprayDabTexture(): THREE.CanvasTexture {
  if (cachedSprayTexture) return cachedSprayTexture;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, size * 0.08, cx, cx, size * 0.5);
    grad.addColorStop(0, "rgba(255,255,255,0.96)");
    grad.addColorStop(0.58, "rgba(255,255,255,0.72)");
    grad.addColorStop(0.84, "rgba(255,255,255,0.22)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSprayTexture = tex;
  return tex;
}

export function createGraffitiStrokeObject(stroke: Pick<GraffitiStroke, "color" | "radius" | "nx" | "ny" | "nz" | "points">): THREE.Object3D {
  const normal = new THREE.Vector3(stroke.nx, stroke.ny, stroke.nz);
  if (normal.lengthSq() < 0.001) {
    normal.set(0, 1, 0);
  } else {
    normal.normalize();
  }

  const samples: THREE.Vector3[] = [];
  const stepDist = Math.max(Math.min(0.045, stroke.radius), stroke.radius * 0.42);
  for (let i = 0; i < stroke.points.length; i += 1) {
    const pt = stroke.points[i]!;
    const v = new THREE.Vector3(pt.x, pt.y, pt.z);
    if (samples.length === 0) {
      samples.push(v);
      continue;
    }
    const prev = samples[samples.length - 1]!;
    const dist = prev.distanceTo(v);
    if (dist < stepDist * 0.4) continue;
    const subSteps = Math.min(14, Math.max(1, Math.ceil(dist / stepDist)));
    for (let s = 1; s <= subSteps; s += 1) {
      samples.push(new THREE.Vector3().lerpVectors(prev, v, s / subSteps));
    }
  }
  if (samples.length === 0) {
    return new THREE.Group();
  }

  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(stroke.color),
    map: getSprayDabTexture(),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(SPRAY_DAB_GEO, mat, samples.length);
  mesh.userData.sharedGeometry = true;
  mesh.renderOrder = 3;

  const quat = new THREE.Quaternion().setFromUnitVectors(UP_VEC, normal);
  const scale = new THREE.Vector3(stroke.radius, stroke.radius, 1);
  const matrix = new THREE.Matrix4();
  const offset = normal.clone().multiplyScalar(0.018);

  for (let i = 0; i < samples.length; i += 1) {
    const pos = samples[i]!.clone().add(offset);
    matrix.compose(pos, quat, scale);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
