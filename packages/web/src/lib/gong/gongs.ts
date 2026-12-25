import { type PlacedFurniture, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { Offering } from "../offers/offer.ts";
import type { ArmPose } from "../people/armPose.ts";
import { closeFistAt, fistOf, turnInFist } from "../people/fist.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import { BEATER, buildBeater, GONG, PARTS } from "./gongModel.ts";
import { paintPlaque } from "./gongPaint.ts";
import { GONG_SOUND, STRIKE_REACH } from "./gongSound.ts";
import type { GongStore } from "./gongStore.ts";
import { HIT_AFTER, STROKE_SECONDS, strokeAt, SWING_SECONDS, swingAt } from "./swing.ts";

const PUSH = { person: 0.13, release: 0.2 } as const;
const REACH = { across: 0.6, nearest: 0.35, furthest: 1.1 } as const;
const HINT_HEIGHT = 1.72;
const OFF_CENTRE = 0.08;
const ARM: Omit<ArmPose, "at"> = { on: "spine", elbowOut: 0.55, palm: null, fold: 0, thumb: 0 };
const HELD_LOW = new THREE.Vector3(0, 0.3, -1).normalize();
const RAISED = [0.75, 0.75, 0.15] as const;
const DRAWN_BACK = [0.24, 0.12, 0.3] as const;
const POPS = [-0.62, 0.62] as const;

interface Hung {
  readonly item: PlacedFurniture;
  readonly mesh: THREE.Object3D;
  readonly disc: THREE.Object3D;
  readonly beater: THREE.Object3D;
  readonly plaque: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
}

interface Blow {
  readonly by: string | null;
  readonly push: number;
  side: number;
  age: number;
  hasSounded: boolean;
}

type Pop = (mouth: THREE.Vector3, ahead: THREE.Vector3) => void;

const up = new THREE.Vector3(0, 1, 0);
const [local, contact, shoulder, hold, wanted, held, fist] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

export class Gongs {
  readonly root = new THREE.Group();
  readonly #store: GongStore;
  readonly #sounds: () => OfficeSoundEngine;
  readonly #pop: Pop;
  readonly #hung = new Map<string, Hung>();
  readonly #blows = new Map<string, Blow>();
  readonly #inHand = new Map<string, THREE.Group>();
  #news: { readonly release: string; readonly texture: THREE.CanvasTexture } | null = null;

  constructor(store: GongStore, sounds: () => OfficeSoundEngine, pop: Pop) {
    this.#store = store;
    this.#sounds = sounds;
    this.#pop = pop;
  }

  hang(furniture: readonly PlacedFurniture[], meshes: ReadonlyMap<string, THREE.Object3D>): void {
    this.#hung.clear();
    for (const item of furniture) {
      if (item.kind !== "gong") continue;
      const mesh = meshes.get(item.id)!;
      const part = (name: string) => mesh.getObjectByName(name)!;
      this.#hung.set(item.id, { item, mesh, disc: part(PARTS.disc), beater: part(PARTS.beater), plaque: part(PARTS.plaque) as Hung["plaque"] });
    }
    for (const id of this.#blows.keys()) if (!this.#hung.has(id)) this.#blows.delete(id);
  }

  near(x: number, z: number): PlacedFurniture | null {
    for (const { item, mesh } of this.#hung.values()) {
      const { x: across, z: away } = mesh.worldToLocal(local.set(x, mesh.position.y, z));
      if (Math.abs(across) < REACH.across && Math.abs(away) > REACH.nearest && Math.abs(away) < REACH.furthest) return item;
    }
    return null;
  }

  strike(id: string, by: string | null): void {
    this.#blows.set(id, { by, push: by ? PUSH.person : PUSH.release, side: 1, age: by ? 0 : HIT_AFTER, hasSounded: false });
  }

  live(dt: number): boolean {
    if (this.#store.takeNews()) this.#celebrate();
    for (const { plaque } of this.#hung.values()) this.#engrave(plaque.material);
    for (const [id, blow] of this.#blows) {
      const { item, disc, beater, mesh } = this.#hung.get(id)!;
      blow.age += dt;
      const sinceHit = blow.age - HIT_AFTER;
      if (sinceHit >= 0 && !blow.hasSounded) {
        blow.hasSounded = true;
        if (blow.by) this.#sounds().at({ x: item.x * WORLD_SCALE, z: item.y * WORLD_SCALE }, STRIKE_REACH).play(GONG_SOUND);
      }
      const isOver = sinceHit > SWING_SECONDS;
      const { tilt, shiver } = swingAt(isOver ? 0 : sinceHit, blow.push * blow.side);
      disc.rotation.set(tilt, shiver, 0);
      beater.visible = !blow.by || blow.age > STROKE_SECONDS || !this.#inHand.has(blow.by);
      mesh.updateMatrixWorld(true);
      if (isOver) this.#blows.delete(id);
    }
    return this.#blows.size > 0;
  }

  pose(avatarId: string, body: BearerBody): void {
    const id = [...this.#blows].find(([, { by, age }]) => by === avatarId && age < STROKE_SECONDS)?.[0];
    if (id === undefined) return this.#hangUp(avatarId);
    const { mesh } = this.#hung.get(id)!;
    const blow = this.#blows.get(id)!;
    const { x, z } = mesh.worldToLocal(body.gait.spine.getWorldPosition(local));
    if (Math.hypot(x, z) > REACH.furthest + REACH.across) return this.#hangUp(avatarId);
    blow.side = z < 0 ? -1 : 1;
    const { grasp, swung } = strokeAt(blow.age);
    const { side } = blow;
    const fromStriker = ([right, high, back]: readonly [number, number, number], into: THREE.Vector3) => into.set(right * side, high, back * side).applyQuaternion(mesh.quaternion);
    mesh.localToWorld(contact.set(THREE.MathUtils.clamp(x, -OFF_CENTRE, OFF_CENTRE), GONG.middle, GONG.face * side));
    body.arms[0].shoulder.getWorldPosition(shoulder);
    hold.copy(shoulder).sub(contact).setLength(BEATER.head - BEATER.grip).add(contact);
    closeFistAt(body, hold.addScaledVector(fromStriker(DRAWN_BACK, held), 1 - swung), ARM, grasp);
    fistOf(body, fist);
    fromStriker(RAISED, wanted).normalize().lerp(held.copy(contact).sub(fist).normalize(), swung).normalize();
    turnInFist(body, HELD_LOW, wanted, grasp, held);
    const beater = this.#inHand.get(avatarId) ?? this.#takeUp(avatarId);
    beater.position.copy(fist).addScaledVector(held, -BEATER.grip);
    beater.quaternion.setFromUnitVectors(up, held);
    beater.updateMatrixWorld(true);
  }

  leave(isPresent: (avatarId: string) => boolean): void {
    for (const avatarId of this.#inHand.keys()) if (!isPresent(avatarId)) this.#hangUp(avatarId);
  }

  dispose(): void {
    for (const avatarId of [...this.#inHand.keys()]) this.#hangUp(avatarId);
    this.#news?.texture.dispose();
  }

  #celebrate(): void {
    for (const [id, { mesh }] of this.#hung) {
      this.strike(id, null);
      for (const side of POPS) this.#pop(mesh.localToWorld(new THREE.Vector3(side, 1.2, 0.35)), new THREE.Vector3(side * 0.35, 1, 0.3).transformDirection(mesh.matrixWorld));
    }
  }

  #engrave(material: THREE.MeshStandardMaterial): void {
    const { latest } = this.#store;
    if (!latest) return;
    if (this.#news?.release !== latest.id) {
      this.#news?.texture.dispose();
      this.#news = { release: latest.id, texture: paintPlaque(latest) };
    }
    material.map = this.#news.texture;
  }

  #takeUp(avatarId: string): THREE.Group {
    const beater = buildBeater();
    this.#inHand.set(avatarId, beater);
    this.root.add(beater);
    return beater;
  }

  #hangUp(avatarId: string): void {
    const beater = this.#inHand.get(avatarId);
    if (!beater) return;
    this.root.remove(beater);
    beater.traverse((part) => part instanceof THREE.Mesh && (part.material as THREE.Material).dispose());
    this.#inHand.delete(avatarId);
  }
}

export const offerGong: Offering = ({ self, at, gongs, props }) => {
  const gong = self.sittingOnId ? null : gongs.near(...at);
  if (!gong) return null;
  return {
    label: { at: [gong.x * WORLD_SCALE, HINT_HEIGHT, gong.y * WORLD_SCALE], keys: [["E", "Strike the gong"]] },
    press: () => {
      self.angle = Math.atan2(gong.x - self.x, gong.y - self.y);
      props.onInteractFurniture(gong.id);
    },
  };
};
