import * as THREE from "three";

type Corner = readonly [x: number, y: number, z: number, opacity: number];

function fading(corners: readonly Corner[]): THREE.BufferGeometry {
  return new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(corners.flatMap(([x, y, z]) => [x, y, z]), 3))
    .setAttribute("aOpacity", new THREE.Float32BufferAttribute(corners.map(([, , , opacity]) => opacity), 1));
}

function woven(rows: number, columns: number, at: (row: number, column: number) => Corner): THREE.BufferGeometry {
  return fading(Array.from({ length: rows * columns }, (_, i) => {
    const [row, column] = [Math.floor(i / columns), i % columns];
    const [a, b, c, d] = [at(row, column), at(row + 1, column), at(row + 1, column + 1), at(row, column + 1)];
    return row === 0 ? [a, b, c] : [a, b, c, a, c, d];
  }).flat());
}

export function softDisc(sides: number, rings: number): THREE.BufferGeometry {
  return woven(rings, sides, (ring, side) => {
    const [radius, turn] = [ring / rings, (-side / sides) * Math.PI * 2];
    return [Math.cos(turn) * radius, 0, Math.sin(turn) * radius, (1 - radius * radius) ** 2];
  });
}

export function softBeam(rows: number, columns: number): THREE.BufferGeometry {
  return woven(rows, columns, (row, column) => {
    const [along, aside] = [row / rows, (column / columns) * 2 - 1];
    return [aside * along, 0, along, (1 - aside * aside) ** 2 * (1 - along) ** 1.4];
  });
}
