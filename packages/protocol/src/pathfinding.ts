import { type OfficeLayout, type PlacedFurniture, type Rect } from "./office.ts";
import { getWalkableRects } from "./walkable.ts";
import { BODY_SLAB, buildDeskChairReach, buildOfficeColliders, distanceToCollider, type Collider } from "./solids.ts";

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface NavGridOptions {
  readonly cellSize?: number;
  readonly agentRadius?: number;
  readonly includeExterior?: boolean;
  readonly outdoorColliders?: readonly Collider[];
}

export const WALKS_LIKE_A_PLAYER = { cellSize: 7, agentRadius: 9 } as const satisfies NavGridOptions;

export interface OfficeNavGrid {
  readonly cellSize: number;
  readonly minX: number;
  readonly minY: number;
  readonly cols: number;
  readonly rows: number;
  readonly cells: Uint8Array;
}

const DEFAULT_CELL_SIZE = 14;
const DEFAULT_AGENT_RADIUS = 11;
const WALKABLE_FREE = 1;
const WALKABLE_TIGHT = 2;

function collectWalkableRects(layout: OfficeLayout, includeExterior: boolean): Rect[] {
  const h = layout.hallwayRect;
  const rects: Rect[] = [h];
  const roomShells: Array<{ rect: Rect; doorRect: Rect }> = [...layout.rooms];
  if (layout.janitorRoom) {
    roomShells.push({ rect: layout.janitorRoom.rect, doorRect: layout.janitorRoom.doorRect });
  }
  for (const room of roomShells) {
    rects.push(room.rect);
    const d = room.doorRect;
    const minY = Math.min(d.y - 24, h.y);
    const maxY = Math.max(d.y + d.h + 24, h.y + h.h);
    rects.push({ x: d.x, y: minY, w: d.w, h: maxY - minY });
  }
  const nd = layout.newRoomDoor.rect;
  const bridgeLeft = Math.min(h.x + h.w, nd.x);
  rects.push({
    x: bridgeLeft,
    y: Math.min(nd.y, h.y),
    w: nd.x + nd.w - bridgeLeft,
    h: Math.max(nd.y + nd.h, h.y + h.h) - Math.min(nd.y, h.y),
  });
  if (includeExterior) {
    rects.push(...getWalkableRects(layout));
  }
  return rects;
}

export function buildOfficeNavGrid(
  layout: OfficeLayout,
  furniture: readonly PlacedFurniture[] = [],
  options: NavGridOptions = {},
): OfficeNavGrid {
  const cellSize = options.cellSize ?? DEFAULT_CELL_SIZE;
  const agentRadius = options.agentRadius ?? DEFAULT_AGENT_RADIUS;
  const includeExterior = options.includeExterior ?? false;

  const walkableRects = collectWalkableRects(layout, includeExterior);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of walkableRects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.w > maxX) maxX = r.x + r.w;
    if (r.y + r.h > maxY) maxY = r.y + r.h;
  }
  minX = Math.floor((minX - cellSize) / cellSize) * cellSize;
  minY = Math.floor((minY - cellSize) / cellSize) * cellSize;
  maxX = Math.ceil((maxX + cellSize) / cellSize) * cellSize;
  maxY = Math.ceil((maxY + cellSize) / cellSize) * cellSize;

  const cols = Math.max(1, Math.ceil((maxX - minX) / cellSize));
  const rows = Math.max(1, Math.ceil((maxY - minY) / cellSize));
  const cells = new Uint8Array(cols * rows);

  for (const r of walkableRects) {
    const c0 = Math.max(0, Math.floor((r.x - minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.floor((r.x + r.w - minX) / cellSize));
    const r0 = Math.max(0, Math.floor((r.y - minY) / cellSize));
    const r1 = Math.min(rows - 1, Math.floor((r.y + r.h - minY) / cellSize));
    for (let gy = r0; gy <= r1; gy += 1) {
      const cy = minY + (gy + 0.5) * cellSize;
      if (cy < r.y || cy > r.y + r.h) continue;
      const rowOff = gy * cols;
      for (let gx = c0; gx <= c1; gx += 1) {
        const cx = minX + (gx + 0.5) * cellSize;
        if (cx >= r.x && cx <= r.x + r.w) {
          cells[rowOff + gx] = WALKABLE_FREE;
        }
      }
    }
  }

  const colliders = [
    ...buildOfficeColliders(layout, furniture),
    ...buildDeskChairReach(layout),
    ...(options.outdoorColliders ?? []).filter(({ bottom }) => bottom < BODY_SLAB.to),
  ];
  for (const collider of colliders) {
    const reachX = collider.reachX + agentRadius;
    const reachY = collider.reachY + agentRadius;
    const c0 = Math.max(0, Math.floor((collider.x - reachX - minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.floor((collider.x + reachX - minX) / cellSize));
    const r0 = Math.max(0, Math.floor((collider.y - reachY - minY) / cellSize));
    const r1 = Math.min(rows - 1, Math.floor((collider.y + reachY - minY) / cellSize));
    for (let gy = r0; gy <= r1; gy += 1) {
      const cy = minY + (gy + 0.5) * cellSize;
      for (let gx = c0; gx <= c1; gx += 1) {
        const cx = minX + (gx + 0.5) * cellSize;
        if (distanceToCollider(collider, cx, cy) < agentRadius) cells[gy * cols + gx] = 0;
      }
    }
  }

  for (let gy = 1; gy < rows - 1; gy += 1) {
    const rowOff = gy * cols;
    for (let gx = 1; gx < cols - 1; gx += 1) {
      const idx = rowOff + gx;
      if (cells[idx] !== WALKABLE_FREE) continue;
      if (
        cells[idx - 1] === 0 ||
        cells[idx + 1] === 0 ||
        cells[idx - cols] === 0 ||
        cells[idx + cols] === 0
      ) {
        cells[idx] = WALKABLE_TIGHT;
      }
    }
  }

  return { cellSize, minX, minY, cols, rows, cells };
}

function toGridX(grid: OfficeNavGrid, x: number): number {
  return Math.max(0, Math.min(grid.cols - 1, Math.floor((x - grid.minX) / grid.cellSize)));
}

function toGridY(grid: OfficeNavGrid, y: number): number {
  return Math.max(0, Math.min(grid.rows - 1, Math.floor((y - grid.minY) / grid.cellSize)));
}

function cellCenterX(grid: OfficeNavGrid, gx: number): number {
  return grid.minX + (gx + 0.5) * grid.cellSize;
}

function cellCenterY(grid: OfficeNavGrid, gy: number): number {
  return grid.minY + (gy + 0.5) * grid.cellSize;
}

export function isNavPointWalkable(grid: OfficeNavGrid, x: number, y: number): boolean {
  const gx = Math.floor((x - grid.minX) / grid.cellSize);
  const gy = Math.floor((y - grid.minY) / grid.cellSize);
  if (gx < 0 || gy < 0 || gx >= grid.cols || gy >= grid.rows) return false;
  return grid.cells[gy * grid.cols + gx]! > 0;
}

function snapToWalkableCell(
  grid: OfficeNavGrid,
  x: number,
  y: number,
  maxRadius = 18,
): { readonly gx: number; readonly gy: number } | null {
  const sx = toGridX(grid, x);
  const sy = toGridY(grid, y);
  if (grid.cells[sy * grid.cols + sx]! > 0) {
    return { gx: sx, gy: sy };
  }
  let bestGx = -1;
  let bestGy = -1;
  let bestDistSq = Infinity;
  for (let rad = 1; rad <= maxRadius; rad += 1) {
    const x0 = Math.max(0, sx - rad);
    const x1 = Math.min(grid.cols - 1, sx + rad);
    const y0 = Math.max(0, sy - rad);
    const y1 = Math.min(grid.rows - 1, sy + rad);
    for (let gy = y0; gy <= y1; gy += 1) {
      for (let gx = x0; gx <= x1; gx += 1) {
        if (gx !== x0 && gx !== x1 && gy !== y0 && gy !== y1) continue;
        const val = grid.cells[gy * grid.cols + gx]!;
        if (val === 0) continue;
        const dx = cellCenterX(grid, gx) - x;
        const dy = cellCenterY(grid, gy) - y;
        const dSq = dx * dx + dy * dy + (val === WALKABLE_TIGHT ? 16 : 0);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestGx = gx;
          bestGy = gy;
        }
      }
    }
    if (bestGx >= 0) {
      return { gx: bestGx, gy: bestGy };
    }
  }
  return null;
}

export function findNearestWalkablePoint(
  grid: OfficeNavGrid,
  x: number,
  y: number,
  maxSearchCells = 18,
): Point2D {
  if (isNavPointWalkable(grid, x, y)) {
    return { x, y };
  }
  const cell = snapToWalkableCell(grid, x, y, maxSearchCells);
  if (!cell) return { x, y };
  return {
    x: Math.round(cellCenterX(grid, cell.gx)),
    y: Math.round(cellCenterY(grid, cell.gy)),
  };
}

export function hasClearLineOfSight(
  grid: OfficeNavGrid,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  clearance = 0,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return isNavPointWalkable(grid, bx, by);
  const sideX = (-dy / dist) * clearance;
  const sideY = (dx / dist) * clearance;
  const step = Math.max(3, grid.cellSize * 0.35);
  const steps = Math.ceil(dist / step);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const px = ax + dx * t;
    const py = ay + dy * t;
    if (
      !isNavPointWalkable(grid, px, py) ||
      !isNavPointWalkable(grid, px + sideX, py + sideY) ||
      !isNavPointWalkable(grid, px - sideX, py - sideY)
    ) {
      return false;
    }
  }
  return true;
}

const NEIGHBORS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

class MinHeap {
  readonly #nodes: number[] = [];
  readonly #scores: number[] = [];

  get size(): number {
    return this.#nodes.length;
  }

  push(node: number, score: number): void {
    let i = this.#nodes.length;
    this.#nodes.push(node);
    this.#scores.push(score);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.#scores[p]! <= score) break;
      this.#nodes[i] = this.#nodes[p]!;
      this.#scores[i] = this.#scores[p]!;
      i = p;
    }
    this.#nodes[i] = node;
    this.#scores[i] = score;
  }

  pop(): number {
    const top = this.#nodes[0]!;
    const lastNode = this.#nodes.pop()!;
    const lastScore = this.#scores.pop()!;
    const len = this.#nodes.length;
    if (len > 0) {
      let i = 0;
      while (true) {
        const l = (i << 1) + 1;
        const r = l + 1;
        let smallest = i;
        let smallestScore = lastScore;
        if (l < len && this.#scores[l]! < smallestScore) {
          smallest = l;
          smallestScore = this.#scores[l]!;
        }
        if (r < len && this.#scores[r]! < smallestScore) {
          smallest = r;
          smallestScore = this.#scores[r]!;
        }
        if (smallest === i) break;
        this.#nodes[i] = this.#nodes[smallest]!;
        this.#scores[i] = smallestScore;
        i = smallest;
      }
      this.#nodes[i] = lastNode;
      this.#scores[i] = lastScore;
    }
    return top;
  }
}

export function findOfficePath(
  grid: OfficeNavGrid,
  from: Point2D,
  to: Point2D,
  clearance = 0,
): Point2D[] {
  const startCell = snapToWalkableCell(grid, from.x, from.y);
  const goalCell = snapToWalkableCell(grid, to.x, to.y);
  if (!startCell || !goalCell) {
    return [to];
  }

  const startX = isNavPointWalkable(grid, from.x, from.y) ? from.x : cellCenterX(grid, startCell.gx);
  const startY = isNavPointWalkable(grid, from.x, from.y) ? from.y : cellCenterY(grid, startCell.gy);
  const goalWalkable = isNavPointWalkable(grid, to.x, to.y);
  const goalX = goalWalkable ? to.x : cellCenterX(grid, goalCell.gx);
  const goalY = goalWalkable ? to.y : cellCenterY(grid, goalCell.gy);

  if (
    startCell.gx === goalCell.gx &&
    startCell.gy === goalCell.gy
  ) {
    return [{ x: Math.round(goalX), y: Math.round(goalY) }];
  }

  if (hasClearLineOfSight(grid, startX, startY, goalX, goalY, clearance)) {
    return [{ x: Math.round(goalX), y: Math.round(goalY) }];
  }

  const { cols, rows, cells } = grid;
  const total = cols * rows;
  const startIdx = startCell.gy * cols + startCell.gx;
  const goalIdx = goalCell.gy * cols + goalCell.gx;

  const gScore = new Float32Array(total);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);

  gScore[startIdx] = 0;
  const open = new MinHeap();
  const octile = (gx: number, gy: number): number => {
    const dx = Math.abs(gx - goalCell.gx);
    const dy = Math.abs(gy - goalCell.gy);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  };
  open.push(startIdx, octile(startCell.gx, startCell.gy));

  let found = false;
  let bestFallbackIdx = startIdx;
  let bestFallbackH = octile(startCell.gx, startCell.gy);

  while (open.size > 0) {
    const current = open.pop();
    if (closed[current]) continue;
    closed[current] = 1;

    if (current === goalIdx) {
      found = true;
      break;
    }

    const cx = current % cols;
    const cy = (current - cx) / cols;
    const ch = octile(cx, cy);
    if (ch < bestFallbackH) {
      bestFallbackH = ch;
      bestFallbackIdx = current;
    }

    const curG = gScore[current]!;
    for (let i = 0; i < NEIGHBORS.length; i += 1) {
      const [dx, dy, stepCost] = NEIGHBORS[i]!;
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const nIdx = ny * cols + nx;
      const cellVal = cells[nIdx]!;
      if (cellVal === 0 || closed[nIdx]) continue;
      if (dx !== 0 && dy !== 0) {
        if (cells[cy * cols + nx] === 0 || cells[ny * cols + cx] === 0) {
          continue;
        }
      }
      const clearancePenalty = cellVal === WALKABLE_TIGHT ? 1.35 : 1.0;
      const tentativeG = curG + stepCost * clearancePenalty;
      if (tentativeG < gScore[nIdx]!) {
        gScore[nIdx] = tentativeG;
        cameFrom[nIdx] = current;
        open.push(nIdx, tentativeG + octile(nx, ny));
      }
    }
  }

  const endIdx = found ? goalIdx : bestFallbackIdx;
  if (endIdx === startIdx) {
    return [{ x: Math.round(goalX), y: Math.round(goalY) }];
  }

  const rawPoints: Point2D[] = [];
  let cursor = endIdx;
  while (cursor !== -1 && cursor !== startIdx) {
    const gx = cursor % cols;
    const gy = (cursor - gx) / cols;
    rawPoints.push({ x: cellCenterX(grid, gx), y: cellCenterY(grid, gy) });
    cursor = cameFrom[cursor]!;
  }
  rawPoints.reverse();
  if (found && goalWalkable && rawPoints.length > 0) {
    rawPoints[rawPoints.length - 1] = { x: goalX, y: goalY };
  }

  const chain: Point2D[] = [{ x: startX, y: startY }, ...rawPoints];
  const smoothed: Point2D[] = [];
  let anchorIdx = 0;
  while (anchorIdx < chain.length - 1) {
    let farthest = anchorIdx + 1;
    for (let probe = chain.length - 1; probe > anchorIdx + 1; probe -= 1) {
      if (
        hasClearLineOfSight(
          grid,
          chain[anchorIdx]!.x,
          chain[anchorIdx]!.y,
          chain[probe]!.x,
          chain[probe]!.y,
          clearance,
        )
      ) {
        farthest = probe;
        break;
      }
    }
    const pt = chain[farthest]!;
    smoothed.push({ x: Math.round(pt.x), y: Math.round(pt.y) });
    anchorIdx = farthest;
  }

  return smoothed.length > 0 ? smoothed : [{ x: Math.round(goalX), y: Math.round(goalY) }];
}
