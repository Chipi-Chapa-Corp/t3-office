import { LANE, PIN_SPOTS } from "@t3-office/protocol/bowling";
import * as THREE from "three";
import type { Fixture } from "../../world/kitBatch.ts";
import { FOUL_LINE, LANES } from "./hall.ts";

const PIXELS = { width: 96, height: 768 } as const;
const PROUD = 0.004;
const FROM = 3.5;

function paint(): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement("canvas"), PIXELS);
  const pen = canvas.getContext("2d")!;
  const { width, height } = PIXELS;
  const reach = LANE.deckEnd - FROM;
  const rowOf = (along: number) => ((LANE.deckEnd - along) / reach) * height;
  const glow = pen.createLinearGradient(0, 0, 0, height);
  glow.addColorStop(0, "rgba(255, 214, 160, 0.34)");
  glow.addColorStop(0.16, "rgba(255, 178, 120, 0.3)");
  glow.addColorStop(0.38, "rgba(236, 132, 118, 0.16)");
  glow.addColorStop(1, "rgba(120, 120, 190, 0)");
  pen.fillStyle = glow;
  pen.fillRect(0, 0, width, height);
  for (const [across, along] of PIN_SPOTS) {
    const x = (0.5 - across / (LANE.halfWidth * 2)) * width;
    const streak = pen.createLinearGradient(0, rowOf(along), 0, rowOf(along - 1.5));
    streak.addColorStop(0, "rgba(255, 250, 236, 0.17)");
    streak.addColorStop(1, "rgba(255, 250, 236, 0)");
    pen.fillStyle = streak;
    for (const wide of [9, 6, 3]) pen.fillRect(x - wide / 2, rowOf(along), wide, rowOf(along - 1.5) - rowOf(along));
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function polishLanes(): Fixture {
  const root = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ map: paint(), transparent: true, depthWrite: false });
  const geometry = new THREE.PlaneGeometry(LANE.halfWidth * 2, LANE.deckEnd - FROM).rotateX(-Math.PI / 2);
  for (const across of LANES) {
    const sheen = new THREE.Mesh(geometry, material);
    sheen.position.set(across, PROUD, FOUL_LINE - (LANE.deckEnd + FROM) / 2);
    root.add(sheen);
  }
  return {
    root,
    dispose() {
      geometry.dispose();
      material.map!.dispose();
      material.dispose();
    },
  };
}
