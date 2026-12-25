import * as THREE from "three";

const LENGTH = 0.145;
const RADIUS = 0.0125;
const CAP = 0.045;
const NIB = 0.014;
const INK = "#101115";

const along = new THREE.Vector3(0, 1, 0);

export class Marker {
  readonly root = new THREE.Group();
  readonly #barrel = new THREE.MeshStandardMaterial({ color: "#f4f2ec", roughness: 0.4 });
  readonly #colour = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.45 });

  constructor() {
    const part = (radiusTop: number, radiusBottom: number, height: number, from: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 14), material);
      mesh.position.y = from + height / 2;
      this.root.add(mesh);
    };
    part(0.0065, 0.0035, NIB, 0, this.#colour);
    part(RADIUS, 0.0075, 0.012, NIB, this.#barrel);
    part(RADIUS, RADIUS, LENGTH - CAP, NIB + 0.012, this.#barrel);
    part(RADIUS * 1.12, RADIUS * 1.12, CAP, NIB + 0.012 + LENGTH - CAP, this.#colour);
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
