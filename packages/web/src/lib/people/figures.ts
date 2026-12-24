import * as THREE from "three";
import type { PackedFigure } from "./form.ts";

const REMEMBERED = 48;

const orders = new Map<string, Promise<THREE.BufferGeometry>>();
const waiting = new Map<string, (figure: PackedFigure) => void>();
let worker: Worker | null = null;

export function unpackFigure({ position, normal, tone, skin, cloth, index }: PackedFigure): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
  geometry.setAttribute("skin", new THREE.BufferAttribute(skin, 4));
  geometry.setAttribute("cloth", new THREE.BufferAttribute(cloth, 2, true));
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}

function hire(): Worker {
  const hired = new Worker(new URL("./sew.worker.ts", import.meta.url), { type: "module", name: "tailor" });
  hired.onmessage = ({ data }: MessageEvent<{ readonly lookCode: string; readonly figure: PackedFigure }>) => {
    waiting.get(data.lookCode)!(data.figure);
    waiting.delete(data.lookCode);
  };
  return hired;
}

export function orderFigure(lookCode: string): Promise<THREE.BufferGeometry> {
  const known = orders.get(lookCode);
  orders.delete(lookCode);
  const order =
    known ??
    new Promise<PackedFigure>((resolve) => {
      waiting.set(lookCode, resolve);
      worker ??= hire();
      worker.postMessage(lookCode);
    }).then(unpackFigure);
  orders.set(lookCode, order);
  if (orders.size > REMEMBERED) orders.delete(orders.keys().next().value!);
  return order;
}
