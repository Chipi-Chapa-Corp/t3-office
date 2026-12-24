import * as THREE from "three";
import { type Look, decodeLook } from "@t3-office/protocol";
import { type Body, shapeBody } from "./anatomy.ts";
import { ROW_TEXELS, createFigureMaterials } from "./figureMaterial.ts";
import { emptyFigure } from "./figures.ts";
import { BONE_FLOATS, type Skeleton, createSkeleton, writeBones } from "./skeleton.ts";

const FIRST_SEATS = 8;
const FIRST_VERTICES = 36_000;
const FIRST_INDICES = 160_000;
const GROWTH = 1.5;
const SEATED_HIP = 0.679;

type Order = (lookCode: string, hasHat: boolean) => Promise<THREE.BufferGeometry>;

export interface Person {
  readonly skeleton: Skeleton;
  readonly seatedHip: number;
  wear(lookCode: string, hasHat?: boolean): void;
  leave(): void;
}

interface Member {
  readonly skeleton: Skeleton;
  rest: Body;
  lookCode: string;
  hasHat: boolean;
  readonly onFit: () => void;
  dressed: { readonly instance: number; readonly geometry: number } | null;
}

function boneTexture(people: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Float32Array(ROW_TEXELS * 4 * people), ROW_TEXELS, people, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

function isShown(node: THREE.Object3D | null): boolean {
  return node === null || (node.visible && isShown(node.parent));
}

export class Crowd {
  readonly mesh: THREE.BatchedMesh;
  readonly #order: Order;
  readonly #bones = { value: boneTexture(FIRST_SEATS) };
  readonly #members = new Set<Member>();
  readonly #onChange: () => void;

  constructor(order: Order, onChange: () => void = () => undefined, night: { readonly value: number } = { value: 0 }) {
    this.#order = order;
    this.#onChange = onChange;
    const { cloth, shadow } = createFigureMaterials(this.#bones, night);
    this.mesh = new THREE.BatchedMesh(FIRST_SEATS, FIRST_VERTICES, FIRST_INDICES, cloth);
    this.mesh.customDepthMaterial = shadow;
    this.mesh.sortObjects = false;
    this.mesh.perObjectFrustumCulled = false;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.deleteGeometry(this.mesh.addGeometry(emptyFigure()));
  }

  enter(lookCode: string, onFit: () => void): Person {
    const member: Member = { skeleton: createSkeleton(lookCode), rest: shapeBody(decodeLook(lookCode)), lookCode, hasHat: false, onFit, dressed: null };
    this.#members.add(member);
    const wear = (code: string, hasHat: boolean) => {
      Object.assign(member, { lookCode: code, hasHat });
      void this.#order(code, hasHat).then((geometry) => {
        if (member.lookCode === code && member.hasHat === hasHat && this.#members.has(member)) this.#dress(member, decodeLook(code), geometry);
      });
    };
    wear(lookCode, false);
    return {
      skeleton: member.skeleton,
      get seatedHip() {
        return SEATED_HIP * member.skeleton.root.scale.y;
      },
      wear: (code, hasHat = false) => {
        if (code !== member.lookCode || hasHat !== member.hasHat) wear(code, hasHat);
      },
      leave: () => {
        this.#members.delete(member);
        this.#undress(member);
      },
    };
  }

  update(): void {
    const { value: texture } = this.#bones;
    const data = texture.image.data as Float32Array;
    for (const { dressed, skeleton, rest } of this.#members) {
      if (!dressed) continue;
      const isVisible = isShown(skeleton.root);
      this.mesh.setVisibleAt(dressed.instance, isVisible);
      if (!isVisible) continue;
      writeBones(data, dressed.instance * ROW_TEXELS * 4, skeleton, rest);
      texture.needsUpdate = true;
    }
  }

  dispose(): void {
    this.#members.clear();
    this.mesh.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial!.dispose();
    this.#bones.value.dispose();
  }

  #dress(member: Member, look: Look, geometry: THREE.BufferGeometry): void {
    this.#undress(member);
    this.#makeRoom(geometry);
    const id = this.mesh.addGeometry(geometry);
    const instance = this.mesh.addInstance(id);
    member.dressed = { instance, geometry: id };
    member.rest = shapeBody(look);
    member.skeleton.fit(look);
    member.skeleton.root.updateMatrixWorld(true);
    member.onFit();
    const data = this.#bones.value.image.data as Float32Array;
    const start = instance * ROW_TEXELS * 4 + BONE_FLOATS;
    [look.topAccent, look.bottomColor].forEach((color, slot) => {
      data.set([((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, 1], start + slot * 4);
    });
    this.#onChange();
  }

  #undress(member: Member): void {
    if (!member.dressed) return;
    this.mesh.deleteGeometry(member.dressed.geometry);
    member.dressed = null;
  }

  #makeRoom(geometry: THREE.BufferGeometry): void {
    const { mesh } = this;
    const [vertices, indices] = [geometry.getAttribute("position").count, geometry.index!.count];
    if (mesh.instanceCount === mesh.maxInstanceCount) {
      const seats = Math.ceil(mesh.maxInstanceCount * GROWTH);
      mesh.setInstanceCount(seats);
      const wider = boneTexture(seats);
      (wider.image.data as Float32Array).set(this.#bones.value.image.data as Float32Array);
      this.#bones.value.dispose();
      this.#bones.value = wider;
    }
    if (mesh.unusedVertexCount >= vertices && mesh.unusedIndexCount >= indices) return;
    mesh.optimize();
    if (mesh.unusedVertexCount >= vertices && mesh.unusedIndexCount >= indices) return;
    const [usedVertices, usedIndices] = [mesh.geometry.getAttribute("position").count, mesh.geometry.index!.count];
    mesh.setGeometrySize(Math.ceil((usedVertices + vertices) * GROWTH), Math.ceil((usedIndices + indices) * GROWTH));
  }
}
