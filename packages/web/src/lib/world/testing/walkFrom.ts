import { type OfficeNavGrid, WORLD_SCALE } from "@t3-office/protocol";

export function walkFrom(grid: OfficeNavGrid, x: number, z: number): (x: number, z: number, reach: number) => boolean {
  const cellAt = (value: number, from: number) => Math.floor((value / WORLD_SCALE - from) / grid.cellSize);
  const reached = new Set<number>();
  const queue = [cellAt(z, grid.minY) * grid.cols + cellAt(x, grid.minX)];
  for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
    if (reached.has(cell) || !grid.cells[cell]) continue;
    reached.add(cell);
    queue.push(cell - 1, cell + 1, cell - grid.cols, cell + grid.cols);
  }
  return (px, pz, reach) => {
    const [col, row] = [cellAt(px, grid.minX), cellAt(pz, grid.minY)];
    const span = Math.ceil(reach / WORLD_SCALE / grid.cellSize);
    for (let i = -span; i <= span; i += 1) for (let j = -span; j <= span; j += 1) if (reached.has((row + i) * grid.cols + col + j)) return true;
    return false;
  };
}
