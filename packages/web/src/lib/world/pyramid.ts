import * as THREE from "three";

export function pyramid(): THREE.BufferGeometry {
  const rim = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const;
  const corners = rim.flatMap(([ax, ay], i) => {
    const [bx, by] = rim[(i + 1) % rim.length]!;
    return [0, 0, 0, ax, ay, 1, bx, by, 1, 0, 0, 0, bx, by, 1, ax, ay, 1];
  });
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
}
