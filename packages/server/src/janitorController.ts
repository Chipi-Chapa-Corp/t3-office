import {
  buildOfficeNavGrid,
  findNearestWalkablePoint,
  findOfficePath,
  hasClearLineOfSight,
  type GraffitiStroke,
  type JanitorRoom,
  type JanitorState,
  type OfficeLayout,
  type OfficeNavGrid,
  type OfficeRoom,
  type PlacedFurniture,
  type Point2D,
  type Rect,
} from "@t3-office/protocol";

const WORLD_SCALE = 0.04;
const WALK_SPEED = 148;
const SCRUB_STEP_MS = 260;
const INSPECT_PAUSE_MS = 550;
const GRAB_PAUSE_MS = 550;
const WAKE_PAUSE_MS = 600;
const URGENT_WAKE_PAUSE_MS = 220;

interface PatrolArea {
  readonly id: string;
  readonly title: string;
  readonly rect: Rect;
  readonly doorRect: Rect | null;
  readonly inspectPoint: Point2D;
}

export interface JanitorControllerOptions {
  readonly sleepDurationMs?: number;
  readonly getLayout: () => OfficeLayout;
  readonly getFurniture?: () => readonly PlacedFurniture[];
  readonly getGraffitiStrokes: () => readonly GraffitiStroke[];
  readonly eraseGraffitiAt: (x: number, y: number, radiusLayout: number) => number;
  readonly onStateChange: (state: JanitorState) => void;
}

function pointInRect(x: number, y: number, r: Rect, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

function bedCenter(jr: JanitorRoom): Point2D {
  return {
    x: Math.round(jr.bedRect.x + jr.bedRect.w / 2),
    y: Math.round(jr.bedRect.y + jr.bedRect.h / 2),
  };
}

function bedSideStandPoint(jr: JanitorRoom): Point2D {
  return {
    x: Math.round(jr.bedRect.x + jr.bedRect.w / 2),
    y: Math.round(jr.bedRect.y + jr.bedRect.h + 22),
  };
}

function mopApproachPoint(jr: JanitorRoom): Point2D {
  return {
    x: jr.mopSpot.x - 18,
    y: jr.mopSpot.y - 10,
  };
}

function listAllAreas(layout: OfficeLayout): PatrolArea[] {
  const areas: PatrolArea[] = [];
  if (layout.janitorRoom) {
    const jr = layout.janitorRoom;
    areas.push({
      id: jr.id,
      title: jr.label,
      rect: jr.rect,
      doorRect: jr.doorRect,
      inspectPoint: {
        x: Math.round(jr.rect.x + jr.rect.w * 0.55),
        y: Math.round(jr.rect.y + jr.rect.h * 0.65),
      },
    });
  }
  for (const room of layout.rooms as readonly OfficeRoom[]) {
    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    areas.push({
      id: room.id,
      title: room.title,
      rect: room.rect,
      doorRect: room.doorRect,
      inspectPoint: {
        x: Math.round(room.rect.x + room.rect.w / 2),
        y: Math.round(
          doorOnBottom
            ? room.rect.y + room.rect.h * 0.68
            : room.rect.y + room.rect.h * 0.32,
        ),
      },
    });
  }
  areas.push({
    id: "hallway",
    title: "Hallway",
    rect: layout.hallwayRect,
    doorRect: null,
    inspectPoint: {
      x: Math.round(layout.hallwayRect.x + layout.hallwayRect.w / 2),
      y: Math.round(layout.hallwayRect.y + layout.hallwayRect.h / 2),
    },
  });
  return areas;
}

function findCurrentArea(pos: Point2D, layout: OfficeLayout): PatrolArea | null {
  const areas = listAllAreas(layout);
  for (const area of areas) {
    if (area.id !== "hallway" && pointInRect(pos.x, pos.y, area.rect, 4)) {
      return area;
    }
  }
  const hallway = areas.find((a) => a.id === "hallway") ?? null;
  if (hallway && pointInRect(pos.x, pos.y, hallway.rect, 8)) {
    return hallway;
  }
  return null;
}

function findNextGraffitiInRect(
  strokes: readonly GraffitiStroke[],
  rect: Rect,
  from: Point2D,
): Point2D | null {
  let best: Point2D | null = null;
  let bestDistSq = Infinity;
  for (const stroke of strokes) {
    for (const pt of stroke.points) {
      const lx = pt.x / WORLD_SCALE;
      const ly = pt.z / WORLD_SCALE;
      if (!pointInRect(lx, ly, rect, 4)) continue;
      const dx = lx - from.x;
      const dy = ly - from.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = { x: Math.round(lx), y: Math.round(ly) };
      }
    }
  }
  return best;
}

function computeFurnitureSignature(furniture: readonly PlacedFurniture[]): string {
  if (furniture.length === 0) return "";
  let sig = `${furniture.length}`;
  for (let i = 0; i < furniture.length; i += 1) {
    const f = furniture[i]!;
    sig += `|${f.id}:${Math.round(f.x)}:${Math.round(f.y)}:${Math.round(f.rotation * 100)}`;
  }
  return sig;
}

function sortAreasByNearestNeighbor(areas: PatrolArea[], start: Point2D): PatrolArea[] {
  const remaining = [...areas];
  const ordered: PatrolArea[] = [];
  let cur = start;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const p = remaining[i]!.inspectPoint;
      const dSq = (p.x - cur.x) ** 2 + (p.y - cur.y) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0]!;
    ordered.push(chosen);
    cur = chosen.inspectPoint;
  }
  return ordered;
}

export class JanitorController {
  readonly #sleepDurationMs: number;
  readonly #getLayout: () => OfficeLayout;
  readonly #getFurniture: () => readonly PlacedFurniture[];
  readonly #getGraffitiStrokes: () => readonly GraffitiStroke[];
  readonly #eraseGraffitiAt: (x: number, y: number, radiusLayout: number) => number;
  readonly #onStateChange: (state: JanitorState) => void;

  #state: JanitorState;
  #waypoints: Point2D[] = [];
  #patrolQueue: PatrolArea[] = [];
  #activeArea: PatrolArea | null = null;
  #pendingScrubTarget: Point2D | null = null;
  #phaseTimerMs = 0;
  #scrubCooldownMs = 0;
  #timer: ReturnType<typeof setInterval> | null = null;
  #lastTickAt = 0;
  #lastBroadcastKey = "";
  #cachedLayout: OfficeLayout | null = null;
  #cachedFurnitureSig = "";
  #cachedNavGrid: OfficeNavGrid | null = null;

  constructor(options: JanitorControllerOptions) {
    this.#sleepDurationMs = options.sleepDurationMs ?? 10_000;
    this.#getLayout = options.getLayout;
    this.#getFurniture = options.getFurniture ?? (() => []);
    this.#getGraffitiStrokes = options.getGraffitiStrokes;
    this.#eraseGraffitiAt = options.eraseGraffitiAt;
    this.#onStateChange = options.onStateChange;

    const layout = this.#getLayout();
    const start = layout.janitorRoom
      ? bedCenter(layout.janitorRoom)
      : {
          x: Math.round(layout.hallwayRect.x + layout.hallwayRect.w / 2),
          y: Math.round(layout.hallwayRect.y + layout.hallwayRect.h / 2),
        };
    this.#phaseTimerMs = this.#sleepDurationMs;
    this.#state = {
      x: start.x,
      y: start.y,
      angle: Math.PI / 2,
      phase: "sleeping",
      holdingMop: false,
      scrubTargetX: null,
      scrubTargetY: null,
      sleepRemainingMs: this.#sleepDurationMs,
      targetRoomTitle: null,
    };
  }

  getState(): JanitorState {
    return { ...this.#state };
  }

  start(): void {
    if (this.#timer) return;
    this.#lastTickAt = Date.now();
    this.#timer = setInterval(() => {
      const now = Date.now();
      const dtMs = Math.min(250, Math.max(16, now - this.#lastTickAt));
      this.#lastTickAt = now;
      this.tick(dtMs);
    }, 100);
    this.#timer.unref?.();
  }

  stop(): void {
    if (this.#timer) {
      clearInterval(this.#timer);
      this.#timer = null;
    }
  }

  onLayoutChanged(): void {
    this.#cachedNavGrid = null;
    const layout = this.#getLayout();
    const jr = layout.janitorRoom;
    if (!jr) return;
    if (this.#state.phase === "sleeping") {
      const bed = bedCenter(jr);
      this.#state = {
        ...this.#state,
        x: bed.x,
        y: bed.y,
      };
      this.#emitIfChanged(true);
    }
  }

  #getNavGrid(layout: OfficeLayout): OfficeNavGrid {
    const furniture = this.#getFurniture();
    const sig = computeFurnitureSignature(furniture);
    if (
      this.#cachedNavGrid &&
      this.#cachedLayout === layout &&
      this.#cachedFurnitureSig === sig
    ) {
      return this.#cachedNavGrid;
    }
    const grid = buildOfficeNavGrid(layout, furniture);
    this.#cachedLayout = layout;
    this.#cachedFurnitureSig = sig;
    this.#cachedNavGrid = grid;
    this.#replanIfPathBlocked(grid);
    return grid;
  }

  #replanIfPathBlocked(grid: OfficeNavGrid): void {
    if (this.#waypoints.length === 0) return;
    let prev: Point2D = { x: this.#state.x, y: this.#state.y };
    let blocked = false;
    for (let i = 0; i < this.#waypoints.length; i += 1) {
      const wp = this.#waypoints[i]!;
      if (!hasClearLineOfSight(grid, prev.x, prev.y, wp.x, wp.y)) {
        blocked = true;
        break;
      }
      prev = wp;
    }
    if (blocked) {
      const finalGoal = this.#waypoints[this.#waypoints.length - 1]!;
      this.#waypoints = findOfficePath(grid, { x: this.#state.x, y: this.#state.y }, finalGoal);
    }
  }

  #routeTo(grid: OfficeNavGrid, goal: Point2D): void {
    this.#waypoints = findOfficePath(grid, { x: this.#state.x, y: this.#state.y }, goal);
  }

  tick(dtMs: number): void {
    const layout = this.#getLayout();
    const jr = layout.janitorRoom;
    if (!jr) return;

    const navGrid = this.#getNavGrid(layout);
    const strokes = this.#getGraffitiStrokes();

    if (this.#state.phase === "sleeping") {
      const bed = bedCenter(jr);
      const roomGraffiti = findNextGraffitiInRect(strokes, jr.rect, bed);
      this.#phaseTimerMs = Math.max(0, this.#phaseTimerMs - dtMs);
      this.#state = {
        ...this.#state,
        x: bed.x,
        y: bed.y,
        angle: Math.PI / 2,
        holdingMop: false,
        scrubTargetX: null,
        scrubTargetY: null,
        sleepRemainingMs: Math.round(this.#phaseTimerMs),
        targetRoomTitle: null,
      };
      if (roomGraffiti || this.#phaseTimerMs <= 0) {
        const stand = findNearestWalkablePoint(navGrid, bedSideStandPoint(jr).x, bedSideStandPoint(jr).y);
        this.#state = {
          ...this.#state,
          x: stand.x,
          y: stand.y,
          angle: 0,
          phase: "waking",
          sleepRemainingMs: 0,
        };
        this.#phaseTimerMs = roomGraffiti ? URGENT_WAKE_PAUSE_MS : WAKE_PAUSE_MS;
        this.#waypoints = [];
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "waking") {
      this.#phaseTimerMs -= dtMs;
      if (this.#phaseTimerMs <= 0) {
        this.#state = { ...this.#state, phase: "grabbing_mop" };
        this.#routeTo(navGrid, mopApproachPoint(jr));
        this.#phaseTimerMs = GRAB_PAUSE_MS;
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "grabbing_mop") {
      const arrived = this.#stepWalk(dtMs);
      if (arrived) {
        this.#phaseTimerMs -= dtMs;
        this.#state = {
          ...this.#state,
          angle: Math.atan2(jr.mopSpot.x - this.#state.x, jr.mopSpot.y - this.#state.y),
        };
        if (this.#phaseTimerMs <= 0) {
          this.#patrolQueue = this.#buildPatrolAreas(layout, strokes);
          this.#activeArea = null;
          this.#state = {
            ...this.#state,
            holdingMop: true,
            phase: "patrolling",
          };
          this.#advancePatrolArea(layout, navGrid, strokes);
        }
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "patrolling") {
      if (this.#tryOpportunisticDivert(layout, navGrid, strokes)) {
        this.#emitIfChanged(true);
        return;
      }

      const arrived = this.#stepWalk(dtMs);
      if (!arrived) {
        if (this.#tryOpportunisticDivert(layout, navGrid, strokes)) {
          this.#emitIfChanged(true);
          return;
        }
        this.#emitIfChanged(false);
        return;
      }
      if (this.#pendingScrubTarget) {
        const target = this.#pendingScrubTarget;
        this.#pendingScrubTarget = null;
        this.#scrubCooldownMs = 140;
        this.#state = {
          ...this.#state,
          phase: "scrubbing",
          angle: Math.atan2(target.x - this.#state.x, target.y - this.#state.y),
          scrubTargetX: target.x,
          scrubTargetY: target.y,
        };
        this.#emitIfChanged(true);
        return;
      }
      const area = this.#activeArea;
      if (!area) {
        this.#startReturnMop(navGrid, jr);
        this.#emitIfChanged(true);
        return;
      }
      const targetGraffiti = findNextGraffitiInRect(strokes, area.rect, {
        x: this.#state.x,
        y: this.#state.y,
      });
      if (targetGraffiti) {
        this.#enterScrubTarget(navGrid, targetGraffiti);
        this.#emitIfChanged(true);
        return;
      }
      this.#phaseTimerMs -= dtMs;
      if (this.#phaseTimerMs <= 0) {
        this.#advancePatrolArea(layout, navGrid, strokes);
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "scrubbing") {
      const tx = this.#state.scrubTargetX;
      const ty = this.#state.scrubTargetY;
      if (tx === null || ty === null) {
        this.#state = { ...this.#state, phase: "patrolling" };
        this.#emitIfChanged(true);
        return;
      }
      this.#state = {
        ...this.#state,
        angle: Math.atan2(tx - this.#state.x, ty - this.#state.y),
      };
      this.#scrubCooldownMs -= dtMs;
      if (this.#scrubCooldownMs <= 0) {
        this.#scrubCooldownMs = SCRUB_STEP_MS;
        this.#eraseGraffitiAt(tx, ty, 18);
        const updatedStrokes = this.#getGraffitiStrokes();
        const pos = { x: this.#state.x, y: this.#state.y };
        const currentArea = findCurrentArea(pos, layout) ?? this.#activeArea;
        const nextGraffiti = currentArea
          ? findNextGraffitiInRect(updatedStrokes, currentArea.rect, pos)
          : null;
        if (nextGraffiti) {
          if (currentArea && (!this.#activeArea || this.#activeArea.id !== currentArea.id)) {
            this.#activeArea = currentArea;
          }
          this.#enterScrubTarget(navGrid, nextGraffiti);
        } else {
          this.#state = {
            ...this.#state,
            phase: "patrolling",
            scrubTargetX: null,
            scrubTargetY: null,
          };
          this.#phaseTimerMs = 250;
        }
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "returning_mop") {
      const pos = { x: this.#state.x, y: this.#state.y };
      const currentArea = findCurrentArea(pos, layout);
      const localGraffiti = currentArea
        ? findNextGraffitiInRect(strokes, currentArea.rect, pos)
        : null;
      const ownRoomGraffiti = !localGraffiti
        ? findNextGraffitiInRect(strokes, jr.rect, pos)
        : null;

      if (localGraffiti && currentArea) {
        this.#activeArea = currentArea;
        this.#state = {
          ...this.#state,
          phase: "patrolling",
          targetRoomTitle: currentArea.title,
        };
        this.#enterScrubTarget(navGrid, localGraffiti);
        this.#emitIfChanged(true);
        return;
      }
      if (ownRoomGraffiti) {
        const jrArea = listAllAreas(layout).find((a) => a.id === jr.id) ?? null;
        this.#activeArea = jrArea;
        this.#state = {
          ...this.#state,
          phase: "patrolling",
          targetRoomTitle: jr.label,
        };
        this.#enterScrubTarget(navGrid, ownRoomGraffiti);
        this.#emitIfChanged(true);
        return;
      }

      const arrived = this.#stepWalk(dtMs);
      if (arrived) {
        this.#phaseTimerMs -= dtMs;
        this.#state = {
          ...this.#state,
          angle: Math.atan2(jr.mopSpot.x - this.#state.x, jr.mopSpot.y - this.#state.y),
        };
        if (this.#phaseTimerMs <= 0) {
          const stand = findNearestWalkablePoint(
            navGrid,
            bedSideStandPoint(jr).x,
            bedSideStandPoint(jr).y,
          );
          this.#state = {
            ...this.#state,
            holdingMop: false,
            phase: "returning_bed",
            scrubTargetX: null,
            scrubTargetY: null,
            targetRoomTitle: null,
          };
          this.#routeTo(navGrid, stand);
        }
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "returning_bed") {
      const pos = { x: this.#state.x, y: this.#state.y };
      const ownRoomGraffiti = findNextGraffitiInRect(strokes, jr.rect, pos);
      if (ownRoomGraffiti) {
        this.#state = {
          ...this.#state,
          phase: "grabbing_mop",
          targetRoomTitle: jr.label,
        };
        this.#phaseTimerMs = GRAB_PAUSE_MS;
        this.#routeTo(navGrid, mopApproachPoint(jr));
        this.#emitIfChanged(true);
        return;
      }

      const arrived = this.#stepWalk(dtMs);
      if (arrived) {
        const bed = bedCenter(jr);
        this.#phaseTimerMs = this.#sleepDurationMs;
        this.#state = {
          x: bed.x,
          y: bed.y,
          angle: Math.PI / 2,
          phase: "sleeping",
          holdingMop: false,
          scrubTargetX: null,
          scrubTargetY: null,
          sleepRemainingMs: this.#sleepDurationMs,
          targetRoomTitle: null,
        };
      }
      this.#emitIfChanged(false);
    }
  }

  #tryOpportunisticDivert(
    layout: OfficeLayout,
    navGrid: OfficeNavGrid,
    strokes: readonly GraffitiStroke[],
  ): boolean {
    if (strokes.length === 0) return false;
    const pos = { x: this.#state.x, y: this.#state.y };
    const currentArea = findCurrentArea(pos, layout);
    if (!currentArea) return false;

    const localGraffiti = findNextGraffitiInRect(strokes, currentArea.rect, pos);
    if (!localGraffiti) return false;

    const pending = this.#pendingScrubTarget;
    if (pending && pointInRect(pending.x, pending.y, currentArea.rect, 4)) {
      const pendingDist = Math.hypot(pending.x - pos.x, pending.y - pos.y);
      const localDist = Math.hypot(localGraffiti.x - pos.x, localGraffiti.y - pos.y);
      if (localDist + 32 >= pendingDist) {
        return false;
      }
    }

    const prevArea = this.#activeArea;
    if (prevArea && prevArea.id !== currentArea.id) {
      const alreadyQueued = this.#patrolQueue.some((a) => a.id === prevArea.id);
      if (!alreadyQueued) {
        this.#patrolQueue.unshift(prevArea);
      }
    }
    this.#patrolQueue = this.#patrolQueue.filter((a) => a.id !== currentArea.id);
    this.#activeArea = currentArea;
    this.#state = {
      ...this.#state,
      targetRoomTitle: currentArea.title,
    };
    this.#enterScrubTarget(navGrid, localGraffiti);
    return true;
  }

  #buildPatrolAreas(
    layout: OfficeLayout,
    strokes: readonly GraffitiStroke[],
  ): PatrolArea[] {
    const pos = { x: this.#state.x, y: this.#state.y };
    const all = listAllAreas(layout);
    const dirty: PatrolArea[] = [];
    const clean: PatrolArea[] = [];
    for (const area of all) {
      if (findNextGraffitiInRect(strokes, area.rect, pos)) {
        dirty.push(area);
      } else {
        clean.push(area);
      }
    }
    const orderedDirty = sortAreasByNearestNeighbor(dirty, pos);
    const cleanStart =
      orderedDirty.length > 0 ? orderedDirty[orderedDirty.length - 1]!.inspectPoint : pos;
    const orderedClean = sortAreasByNearestNeighbor(clean, cleanStart);
    return [...orderedDirty, ...orderedClean];
  }

  #advancePatrolArea(
    layout: OfficeLayout,
    navGrid: OfficeNavGrid,
    strokes: readonly GraffitiStroke[],
  ): void {
    const pos = { x: this.#state.x, y: this.#state.y };
    const dirtyIdx = this.#patrolQueue.findIndex(
      (a) => findNextGraffitiInRect(strokes, a.rect, pos) !== null,
    );
    let next: PatrolArea | null = null;
    if (dirtyIdx > 0) {
      next = this.#patrolQueue.splice(dirtyIdx, 1)[0] ?? null;
    } else {
      next = this.#patrolQueue.shift() ?? null;
    }

    if (!next) {
      const remainingDirty = listAllAreas(layout).find(
        (a) => findNextGraffitiInRect(strokes, a.rect, pos) !== null,
      );
      if (remainingDirty) {
        next = remainingDirty;
      } else if (layout.janitorRoom) {
        this.#startReturnMop(navGrid, layout.janitorRoom);
        return;
      } else {
        return;
      }
    }

    this.#activeArea = next;
    this.#phaseTimerMs = INSPECT_PAUSE_MS;
    const graffiti = findNextGraffitiInRect(strokes, next.rect, pos);
    this.#state = {
      ...this.#state,
      phase: "patrolling",
      scrubTargetX: null,
      scrubTargetY: null,
      targetRoomTitle: next.title,
    };
    if (graffiti) {
      this.#enterScrubTarget(navGrid, graffiti);
    } else {
      const target = findNearestWalkablePoint(navGrid, next.inspectPoint.x, next.inspectPoint.y);
      this.#routeTo(navGrid, target);
    }
  }

  #enterScrubTarget(navGrid: OfficeNavGrid, graffitiPt: Point2D): void {
    const dx = this.#state.x - graffitiPt.x;
    const dy = this.#state.y - graffitiPt.y;
    const dist = Math.hypot(dx, dy);
    const standDist = 18;
    if (dist <= standDist + 4) {
      this.#waypoints = [];
      this.#pendingScrubTarget = null;
      this.#scrubCooldownMs = 140;
      this.#state = {
        ...this.#state,
        phase: "scrubbing",
        angle: Math.atan2(graffitiPt.x - this.#state.x, graffitiPt.y - this.#state.y),
        scrubTargetX: graffitiPt.x,
        scrubTargetY: graffitiPt.y,
      };
      return;
    }
    const rawStandX = graffitiPt.x + (dx / dist) * standDist;
    const rawStandY = graffitiPt.y + (dy / dist) * standDist;
    const standPt = findNearestWalkablePoint(navGrid, rawStandX, rawStandY);
    this.#routeTo(navGrid, standPt);
    this.#pendingScrubTarget = graffitiPt;
    this.#state = {
      ...this.#state,
      phase: "patrolling",
      scrubTargetX: null,
      scrubTargetY: null,
    };
  }

  #startReturnMop(navGrid: OfficeNavGrid, jr: JanitorRoom): void {
    this.#activeArea = null;
    this.#pendingScrubTarget = null;
    this.#phaseTimerMs = GRAB_PAUSE_MS;
    this.#state = {
      ...this.#state,
      phase: "returning_mop",
      scrubTargetX: null,
      scrubTargetY: null,
      targetRoomTitle: null,
    };
    this.#routeTo(navGrid, mopApproachPoint(jr));
  }

  #stepWalk(dtMs: number): boolean {
    if (this.#waypoints.length === 0) return true;
    let remainingDist = (WALK_SPEED * dtMs) / 1000;
    let x = this.#state.x;
    let y = this.#state.y;
    let angle = this.#state.angle;

    while (this.#waypoints.length > 0 && remainingDist > 0) {
      const wp = this.#waypoints[0]!;
      const dx = wp.x - x;
      const dy = wp.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= remainingDist + 1.5) {
        x = wp.x;
        y = wp.y;
        if (dist > 0.5) {
          angle = Math.atan2(dx, dy);
        }
        remainingDist -= dist;
        this.#waypoints.shift();
      } else {
        x += (dx / dist) * remainingDist;
        y += (dy / dist) * remainingDist;
        angle = Math.atan2(dx, dy);
        remainingDist = 0;
      }
    }

    this.#state = {
      ...this.#state,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      angle: Math.round(angle * 1000) / 1000,
    };
    return this.#waypoints.length === 0;
  }

  #emitIfChanged(force: boolean): void {
    const s = this.#state;
    const sleepBucket = s.phase === "sleeping" ? Math.ceil(s.sleepRemainingMs / 1000) : 0;
    const key = `${Math.round(s.x)}:${Math.round(s.y)}:${s.phase}:${s.holdingMop ? 1 : 0}:${s.scrubTargetX ?? ""}:${s.scrubTargetY ?? ""}:${sleepBucket}`;
    if (!force && key === this.#lastBroadcastKey) return;
    this.#lastBroadcastKey = key;
    this.#onStateChange(this.getState());
  }
}
