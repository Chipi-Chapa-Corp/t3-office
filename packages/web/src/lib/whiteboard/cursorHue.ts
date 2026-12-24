import * as THREE from "three";

const HUES = 37;
const FIRST_LETTER = 0x100;

function hueOf(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash << 5) - hash + id.charCodeAt(i);
  return Math.abs(hash) % HUES;
}

export function idWithHue(id: string, colour: string): string {
  const { h } = new THREE.Color(colour).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  const wanted = Math.round(h * 36);
  const ids = Array.from({ length: HUES * 2 }, (_, i) => id + String.fromCharCode(FIRST_LETTER + i));
  return ids.find((candidate) => hueOf(candidate) === wanted)!;
}
