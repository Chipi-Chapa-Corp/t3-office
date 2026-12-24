import { type Ink, INKS } from "@t3-office/protocol";
import * as THREE from "three";

const LENGTH = 0.145;
const RADIUS = 0.0125;
const CAP = 0.045;
const NIB = 0.014;
const ERASER = { across: 0.13, thick: 0.045, high: 0.05 } as const;

const along = new THREE.Vector3(0, 1, 0);

export class Marker {
  readonly root = new THREE.Group();
  readonly #barrel = new THREE.MeshStandardMaterial({ color: "#f4f2ec", roughness: 0.4 });
  readonly #colour = new THREE.MeshStandardMaterial({ roughness: 0.45 });
  readonly #pen = new THREE.Group();
  readonly #eraser: THREE.Mesh;

  constructor() {
    const part = (radiusTop: number, radiusBottom: number, height: number, from: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 14), material);
      mesh.position.y = from + height / 2;
      this.#pen.add(mesh);
    };
    part(0.0065, 0.0035, NIB, 0, this.#colour);
    part(RADIUS, 0.0075, 0.012, NIB, this.#barrel);
    part(RADIUS, RADIUS, LENGTH - CAP, NIB + 0.012, this.#barrel);
    part(RADIUS * 1.12, RADIUS * 1.12, CAP, NIB + 0.012 + LENGTH - CAP, this.#colour);
    this.#eraser = new THREE.Mesh(new THREE.BoxGeometry(ERASER.across, ERASER.thick, ERASER.high), this.#colour);
    this.#eraser.position.y = ERASER.thick / 2;
    this.root.add(this.#pen, this.#eraser);
  }

  take(ink: Ink | "eraser"): void {
    this.#pen.visible = ink !== "eraser";
    this.#eraser.visible = ink === "eraser";
    this.#colour.color.set(ink === "eraser" ? "#6b4630" : INKS[ink]);
  }

  place(tip: THREE.Vector3, towards: THREE.Vector3): void {
    this.root.position.copy(tip);
    this.root.quaternion.setFromUnitVectors(along, towards);
    this.root.updateMatrixWorld();
  }

  dispose(): void {
    this.root.traverse((object) => object instanceof THREE.Mesh && (object.geometry as THREE.BufferGeometry).dispose());
    this.#barrel.dispose();
    this.#colour.dispose();
  }
}
