import * as THREE from "three";

export type ParticleKind = "spark" | "smoke" | "ring" | "shout";

export interface SpawnParticleParams {
  readonly kind: ParticleKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly colorHex: number;
  readonly opacity: number;
  readonly baseScale: number;
  readonly grow: number;
  readonly shrink?: number;
  readonly spin: number;
  readonly maxAge: number;
  readonly windCurl?: number;
  readonly rotX?: number;
  readonly rotY?: number;
  readonly rotZ?: number;
}

interface PoolBucket {
  readonly mesh: THREE.InstancedMesh;
  readonly mat: THREE.MeshBasicMaterial;
  readonly capacity: number;
  readonly opacityAttr: THREE.InstancedBufferAttribute;
  readonly opacities: Float32Array;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly pz: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly rx: Float32Array;
  readonly ry: Float32Array;
  readonly rz: Float32Array;
  readonly grow: Float32Array;
  readonly shrink: Float32Array;
  readonly spin: Float32Array;
  readonly baseScale: Float32Array;
  readonly windCurl: Float32Array;
  readonly hasWindCurl: Uint8Array;
  readonly age: Float32Array;
  readonly maxAge: Float32Array;
  readonly initOpacity: Float32Array;
  readonly cr: Float32Array;
  readonly cg: Float32Array;
  readonly cb: Float32Array;
  count: number;
  colorsDirty: boolean;
}

interface PooledBeam {
  readonly ring: THREE.Mesh;
  readonly ringMat: THREE.MeshBasicMaterial;
  readonly pillar: THREE.Mesh;
  readonly pillarMat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
}

const SHARED_SMOKE_GEO = new THREE.SphereGeometry(0.18, 7, 7);
const SHARED_RING_GEO = new THREE.TorusGeometry(0.22, 0.042, 7, 18);
const SHARED_SHOUT_GEO = new THREE.RingGeometry(0.11, 0.16, 14, 1, -0.8, 1.6);
const SHARED_SPARK_GEO = new THREE.OctahedronGeometry(0.06, 0);
const SHARED_BEAM_RING_GEO = new THREE.RingGeometry(0.32, 0.5, 22);
const SHARED_BEAM_PILLAR_GEO = new THREE.CylinderGeometry(0.4, 0.54, 4.0, 14, 1, true);

function createInstancedParticleMaterial(doubleSide: boolean): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 1,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: false,
  });
  mat.customProgramCacheKey = () => (doubleSide ? "inst_particle_ds_v1" : "inst_particle_v1");
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aOpacity;
varying float vInstOpacity;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vInstOpacity = aOpacity;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vInstOpacity;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
diffuseColor.a *= vInstOpacity;`,
      );
  };
  return mat;
}

function createBucket(
  baseGeo: THREE.BufferGeometry,
  capacity: number,
  doubleSide: boolean,
): PoolBucket {
  const geo = baseGeo.clone();
  const opacities = new Float32Array(capacity);
  const opacityAttr = new THREE.InstancedBufferAttribute(opacities, 1);
  opacityAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aOpacity", opacityAttr);

  const mat = createInstancedParticleMaterial(doubleSide);
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;

  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < capacity; i += 1) {
    mesh.setColorAt(i, white);
  }
  if (mesh.instanceColor) {
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.needsUpdate = true;
  }

  return {
    mesh,
    mat,
    capacity,
    opacityAttr,
    opacities,
    px: new Float32Array(capacity),
    py: new Float32Array(capacity),
    pz: new Float32Array(capacity),
    vx: new Float32Array(capacity),
    vy: new Float32Array(capacity),
    vz: new Float32Array(capacity),
    rx: new Float32Array(capacity),
    ry: new Float32Array(capacity),
    rz: new Float32Array(capacity),
    grow: new Float32Array(capacity),
    shrink: new Float32Array(capacity),
    spin: new Float32Array(capacity),
    baseScale: new Float32Array(capacity),
    windCurl: new Float32Array(capacity),
    hasWindCurl: new Uint8Array(capacity),
    age: new Float32Array(capacity),
    maxAge: new Float32Array(capacity),
    initOpacity: new Float32Array(capacity),
    cr: new Float32Array(capacity),
    cg: new Float32Array(capacity),
    cb: new Float32Array(capacity),
    count: 0,
    colorsDirty: false,
  };
}

const scratchMat = new THREE.Matrix4();
const scratchPos = new THREE.Vector3();
const scratchQuat = new THREE.Quaternion();
const scratchScl = new THREE.Vector3();
const scratchEuler = new THREE.Euler();
const scratchColor = new THREE.Color();

export class ParticlePool3D {
  readonly #buckets: Record<ParticleKind, PoolBucket>;
  readonly #bucketList: readonly PoolBucket[];
  readonly #beams: PooledBeam[] = [];
  readonly #scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.#scene = scene;
    const spark = createBucket(SHARED_SPARK_GEO, 240, false);
    const smoke = createBucket(SHARED_SMOKE_GEO, 180, false);
    const ring = createBucket(SHARED_RING_GEO, 36, false);
    const shout = createBucket(SHARED_SHOUT_GEO, 36, true);
    this.#buckets = { spark, smoke, ring, shout };
    this.#bucketList = [spark, smoke, ring, shout];
    for (const b of this.#bucketList) {
      scene.add(b.mesh);
    }

    for (let i = 0; i < 8; i += 1) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const beamRing = new THREE.Mesh(SHARED_BEAM_RING_GEO, ringMat);
      beamRing.userData.sharedGeometry = true;
      beamRing.rotation.x = -Math.PI / 2;
      beamRing.visible = false;

      const pillarMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const pillar = new THREE.Mesh(SHARED_BEAM_PILLAR_GEO, pillarMat);
      pillar.userData.sharedGeometry = true;
      pillar.visible = false;

      scene.add(beamRing, pillar);
      this.#beams.push({
        ring: beamRing,
        ringMat,
        pillar,
        pillarMat,
        active: false,
        age: 0,
        maxAge: 0.5,
      });
    }
  }

  get totalActive(): number {
    return (
      this.#buckets.spark.count +
      this.#buckets.smoke.count +
      this.#buckets.ring.count +
      this.#buckets.shout.count
    );
  }

  spawn(params: SpawnParticleParams): void {
    const b = this.#buckets[params.kind];
    if (b.count >= b.capacity) return;
    const idx = b.count;
    b.count += 1;

    b.px[idx] = params.x;
    b.py[idx] = params.y;
    b.pz[idx] = params.z;
    b.vx[idx] = params.vx;
    b.vy[idx] = params.vy;
    b.vz[idx] = params.vz;
    b.rx[idx] = params.rotX ?? 0;
    b.ry[idx] = params.rotY ?? 0;
    b.rz[idx] = params.rotZ ?? 0;
    b.grow[idx] = params.grow;
    b.shrink[idx] = params.shrink !== undefined ? params.shrink : -1;
    b.spin[idx] = params.spin;
    b.baseScale[idx] = params.baseScale;
    if (params.windCurl !== undefined) {
      b.windCurl[idx] = params.windCurl;
      b.hasWindCurl[idx] = 1;
    } else {
      b.windCurl[idx] = 0;
      b.hasWindCurl[idx] = 0;
    }
    b.age[idx] = 0;
    b.maxAge[idx] = params.maxAge;
    b.initOpacity[idx] = params.opacity;

    scratchColor.setHex(params.colorHex);
    b.cr[idx] = scratchColor.r;
    b.cg[idx] = scratchColor.g;
    b.cb[idx] = scratchColor.b;
    b.mesh.setColorAt(idx, scratchColor);
    b.colorsDirty = true;
    b.opacities[idx] = params.opacity;

    scratchPos.set(params.x, params.y, params.z);
    scratchEuler.set(b.rx[idx]!, b.ry[idx]!, b.rz[idx]!, "XYZ");
    scratchQuat.setFromEuler(scratchEuler);
    scratchScl.setScalar(params.baseScale);
    scratchMat.compose(scratchPos, scratchQuat, scratchScl);
    b.mesh.setMatrixAt(idx, scratchMat);
  }

  spawnTeleportBeam(worldX: number, worldZ: number, colorHex: number): void {
    let slot: PooledBeam | null = null;
    for (let i = 0; i < this.#beams.length; i += 1) {
      const candidate = this.#beams[i]!;
      if (!candidate.active) {
        slot = candidate;
        break;
      }
    }
    if (!slot) {
      slot = this.#beams[0]!;
      for (let i = 1; i < this.#beams.length; i += 1) {
        if (this.#beams[i]!.age > slot.age) slot = this.#beams[i]!;
      }
    }
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 0.5;
    slot.ringMat.color.setHex(colorHex);
    slot.ringMat.opacity = 0.9;
    slot.ring.position.set(worldX, 0.08, worldZ);
    slot.ring.scale.setScalar(1);
    slot.ring.visible = true;
    slot.ring.updateMatrixWorld();

    slot.pillarMat.color.setHex(colorHex);
    slot.pillarMat.opacity = 0.36;
    slot.pillar.position.set(worldX, 2.0, worldZ);
    slot.pillar.scale.set(1, 1, 1);
    slot.pillar.visible = true;
    slot.pillar.updateMatrixWorld();
  }

  update(dt: number): void {
    for (let bi = 0; bi < this.#bucketList.length; bi += 1) {
      const b = this.#bucketList[bi]!;
      if (b.count === 0) {
        if (b.mesh.visible) b.mesh.visible = false;
        continue;
      }

      let i = 0;
      let colorsDirty = b.colorsDirty;
      b.colorsDirty = false;
      while (i < b.count) {
        const nextAge = b.age[i]! + dt;
        const maxAge = b.maxAge[i]!;
        if (nextAge >= maxAge) {
          const last = b.count - 1;
          if (i !== last) {
            b.px[i] = b.px[last]!;
            b.py[i] = b.py[last]!;
            b.pz[i] = b.pz[last]!;
            b.vx[i] = b.vx[last]!;
            b.vy[i] = b.vy[last]!;
            b.vz[i] = b.vz[last]!;
            b.rx[i] = b.rx[last]!;
            b.ry[i] = b.ry[last]!;
            b.rz[i] = b.rz[last]!;
            b.grow[i] = b.grow[last]!;
            b.shrink[i] = b.shrink[last]!;
            b.spin[i] = b.spin[last]!;
            b.baseScale[i] = b.baseScale[last]!;
            b.windCurl[i] = b.windCurl[last]!;
            b.hasWindCurl[i] = b.hasWindCurl[last]!;
            b.age[i] = b.age[last]!;
            b.maxAge[i] = b.maxAge[last]!;
            b.initOpacity[i] = b.initOpacity[last]!;
            b.cr[i] = b.cr[last]!;
            b.cg[i] = b.cg[last]!;
            b.cb[i] = b.cb[last]!;
            scratchColor.setRGB(b.cr[i]!, b.cg[i]!, b.cb[i]!);
            b.mesh.setColorAt(i, scratchColor);
            colorsDirty = true;
          }
          b.count = last;
          continue;
        }

        b.age[i] = nextAge;
        const progress = nextAge / maxAge;
        const hasCurl = b.hasWindCurl[i] === 1;
        const swirl = hasCurl ? Math.sin(nextAge * 5.2 + b.windCurl[i]!) * 0.45 : 0;

        const nx = b.px[i]! + (b.vx[i]! + swirl * 0.5) * dt;
        const ny = b.py[i]! + (b.vy[i]! + swirl * 0.35) * dt;
        const nz = b.pz[i]! + (b.vz[i]! + swirl) * dt;
        b.px[i] = nx;
        b.py[i] = ny;
        b.pz[i] = nz;

        const spinVal = b.spin[i]!;
        const nry = b.ry[i]! + spinVal * dt;
        b.ry[i] = nry;
        const nrx = hasCurl ? b.rx[i]! + spinVal * 0.6 * dt : b.rx[i]!;
        b.rx[i] = nrx;

        const shrinkVal = b.shrink[i]!;
        const scaleFactor =
          shrinkVal >= 0
            ? Math.max(0.05, 1 - shrinkVal * progress)
            : Math.max(0.05, 1 + b.grow[i]! * progress);
        const s = Math.max(0.02, b.baseScale[i]! * scaleFactor);

        scratchPos.set(nx, ny, nz);
        scratchEuler.set(nrx, nry, b.rz[i]!, "XYZ");
        scratchQuat.setFromEuler(scratchEuler);
        scratchScl.setScalar(s);
        scratchMat.compose(scratchPos, scratchQuat, scratchScl);
        b.mesh.setMatrixAt(i, scratchMat);

        b.opacities[i] = b.initOpacity[i]! * (1 - progress * progress);
        i += 1;
      }

      b.mesh.count = b.count;
      b.mesh.visible = b.count > 0;
      if (b.count > 0) {
        b.mesh.instanceMatrix.needsUpdate = true;
        b.opacityAttr.needsUpdate = true;
        if (colorsDirty && b.mesh.instanceColor) {
          b.mesh.instanceColor.needsUpdate = true;
        }
      }
    }

    for (let i = 0; i < this.#beams.length; i += 1) {
      const b = this.#beams[i]!;
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.active = false;
        b.ring.visible = false;
        b.pillar.visible = false;
        continue;
      }
      const progress = b.age / b.maxAge;
      b.ring.scale.setScalar(1 + progress * 2.8);
      b.ring.updateMatrixWorld();
      b.ringMat.opacity = 0.9 * (1 - progress);
      b.pillar.scale.set(1 - progress * 0.65, 1, 1 - progress * 0.65);
      b.pillar.updateMatrixWorld();
      b.pillarMat.opacity = 0.36 * (1 - progress);
    }
  }

  dispose(): void {
    for (const b of this.#bucketList) {
      this.#scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.mat.dispose();
    }
    for (const b of this.#beams) {
      this.#scene.remove(b.ring, b.pillar);
      b.ringMat.dispose();
      b.pillarMat.dispose();
    }
  }
}
