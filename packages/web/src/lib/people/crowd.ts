import * as THREE from "three";
import { type Look, decodeLook } from "@t3-office/protocol";
import { type Body, shapeBody } from "./anatomy.ts";
import type { Neighbour } from "./attention.ts";
import { Expression } from "./expression.ts";
import { ACCENT_START, ROW_TEXELS, createFigureMaterials } from "./figureMaterial.ts";
import { emptyFigure } from "./figures.ts";
import { type Skeleton, createSkeleton, writeBones } from "./skeleton.ts";

const FIRST_SEATS = 8;
const FIRST_VERTICES = 36_000;
const FIRST_INDICES = 160_000;
const GROWTH = 1.5;

type Order = (lookCode: string, hasHat: boolean, isShoeless: boolean) => Promise<THREE.BufferGeometry>;

export interface Person extends Neighbour {
  readonly expression: Expression;
  voice: number;
  isWaving: boolean;
  partner: Neighbour | null;
  isMeetingHands: boolean;
  isAsleep: boolean;
  wetness: number;
  wear(lookCode: string, hasHat?: boolean, isShoeless?: boolean): void;
  leave(): void;
}

export interface Guest {
  isSeen(): boolean;
  write(target: Float32Array, start: number): void;
}

interface Member {
  readonly person: Person;
  rest: Body;
  lookCode: string;
  hasHat: boolean;
  isShoeless: boolean;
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
  readonly #guests = new Map<Guest, number>();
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
    const skeleton = createSkeleton(lookCode);
    const wear = (code: string, hasHat: boolean, isShoeless: boolean) => {
      Object.assign(member, { lookCode: code, hasHat, isShoeless });
      void this.#order(code, hasHat, isShoeless).then((geometry) => {
        if (member.lookCode === code && member.hasHat === hasHat && member.isShoeless === isShoeless && this.#members.has(member)) this.#dress(member, decodeLook(code), geometry);
      });
    };
    const person: Person = {
      skeleton,
      expression: new Expression(skeleton, Math.random),
      voice: 0,
      isWaving: false,
      partner: null,
      isMeetingHands: false,
      isAsleep: false,
      wetness: 0,
      wear: (code, hasHat = false, isShoeless = false) => {
        if (code !== member.lookCode || hasHat !== member.hasHat || isShoeless !== member.isShoeless) wear(code, hasHat, isShoeless);
      },
      leave: () => {
        this.#members.delete(member);
        this.#undress(member);
      },
    };
    const member: Member = { person, rest: shapeBody(decodeLook(lookCode)), lookCode, hasHat: false, isShoeless: false, onFit, dressed: null };
    this.#members.add(member);
    wear(lookCode, false, false);
    return person;
  }

  admit(guest: Guest, geometry: THREE.BufferGeometry): void {
    this.#makeRoom(geometry);
    const instance = this.mesh.addInstance(this.mesh.addGeometry(geometry));
    this.#guests.set(guest, instance);
    this.#data.fill(1, instance * ROW_TEXELS * 4, (instance + 1) * ROW_TEXELS * 4);
    this.#onChange();
  }

  update(dt: number): void {
    const { value: texture } = this.#bones;
    const data = this.#data;
    for (const [guest, instance] of this.#guests) {
      const isVisible = guest.isSeen();
      this.mesh.setVisibleAt(instance, isVisible);
      if (!isVisible) continue;
      guest.write(data, instance * ROW_TEXELS * 4);
      texture.needsUpdate = true;
    }
    const company = new Set<Person>();
    for (const { dressed, person } of this.#members) {
      if (!dressed) continue;
      const isVisible = isShown(person.skeleton.root);
      this.mesh.setVisibleAt(dressed.instance, isVisible);
      if (isVisible) company.add(person);
    }
    for (const { dressed, person, rest } of this.#members) {
      if (!dressed || !company.has(person)) continue;
      const { skeleton, expression } = person;
      expression.step(person, company, dt);
      const row = dressed.instance * ROW_TEXELS * 4;
      writeBones(data, row, skeleton, rest);
      for (let texel = ACCENT_START; texel < ROW_TEXELS; texel += 1) data[row + texel * 4 + 3] = 1 - person.wetness;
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

  get #data(): Float32Array {
    return this.#bones.value.image.data as Float32Array;
  }

  #dress(member: Member, look: Look, geometry: THREE.BufferGeometry): void {
    this.#undress(member);
    this.#makeRoom(geometry);
    const id = this.mesh.addGeometry(geometry);
    const instance = this.mesh.addInstance(id);
    member.dressed = { instance, geometry: id };
    member.rest = shapeBody(look);
    member.person.skeleton.fit(look);
    member.person.skeleton.root.updateMatrixWorld(true);
    member.onFit();
    const data = this.#data;
    const start = instance * ROW_TEXELS * 4 + ACCENT_START * 4;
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
      (wider.image.data as Float32Array).set(this.#data);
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
