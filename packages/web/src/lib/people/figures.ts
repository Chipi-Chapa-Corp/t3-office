import * as THREE from "three";
import { decodeLook } from "@t3-office/protocol";
import { onRelease } from "../releases.ts";
import type { PackedFigure } from "./form.ts";
import { VAKHTER_LOOK } from "./uniforms.ts";

const REMEMBERED = 48;

const NOBODY: PackedFigure = {
  position: new Int16Array(0),
  normal: new Int8Array(0),
  tone: new Uint8Array(0),
  skin: new Uint8Array(0),
  cloth: new Int16Array(0),
  index: new Uint16Array(0),
};

const orders = new Map<string, Promise<THREE.BufferGeometry>>();
const waiting = new Map<string, (figure: PackedFigure) => void>();
let worker: Worker | null = null;

onRelease(() => {
  worker?.terminate();
  worker = null;
  orders.clear();
  waiting.clear();
});

export function unpackFigure({ position, normal, tone, skin, cloth, index }: PackedFigure): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
  geometry.setAttribute("skin", new THREE.BufferAttribute(skin, 4));
  geometry.setAttribute("cloth", new THREE.BufferAttribute(cloth, 2, true));
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}

export function emptyFigure(): THREE.BufferGeometry {
  return unpackFigure(NOBODY);
}

function hire(): Worker {
  const hired = new Worker(new URL("./sew.worker.ts", import.meta.url), { type: "module", name: "tailor" });
  hired.onmessage = ({ data }: MessageEvent<{ readonly order: string; readonly figure: PackedFigure }>) => {
    waiting.get(data.order)!(data.figure);
    waiting.delete(data.order);
  };
  return hired;
}

export function orderFigure(lookCode: string, hasHat = false, isShoeless = false): Promise<THREE.BufferGeometry> {
  const order = `${lookCode}${hasHat ? " hat" : ""}${isShoeless ? " socks" : ""}`;
  const known = orders.get(order);
  orders.delete(order);
  const figure =
    known ??
    new Promise<PackedFigure>((resolve) => {
      waiting.set(order, resolve);
      worker ??= hire();
      worker.postMessage({ order, look: decodeLook(lookCode), hasHat, isShoeless, isOnDuty: lookCode === VAKHTER_LOOK });
    }).then(unpackFigure);
  orders.set(order, figure);
  if (orders.size > REMEMBERED) orders.delete(orders.keys().next().value!);
  return figure;
}
