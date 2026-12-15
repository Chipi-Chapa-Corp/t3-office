import type {
  GraffitiStroke,
  JanitorRoom,
  JanitorState,
  OfficeLayout,
  OfficeRoom,
  Rect,
} from "@t3-office/protocol";

const WORLD_SCALE = 0.04;
const WALK_SPEED = 148;
const SCRUB_STEP_MS = 260;
const INSPECT_PAUSE_MS = 550;
const GRAB_PAUSE_MS = 550;
const WAKE_PAUSE_MS = 600;

interface Point2D {
  readonly x: number;
  readonly y: number;
}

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

function doorApproachPoints(
  roomRect: Rect,
  doorRect: Rect,
  hallwayRect: Rect,
): { readonly inside: Point2D; readonly hall: Point2D } {
  const doorCX = Math.round(doorRect.x + doorRect.w / 2);
  const doorOnBottom = doorRect.y > roomRect.y + roomRect.h / 2;
  const insideY = doorOnBottom ? roomRect.y + roomRect.h - 32 : roomRect.y + 32;
  const hallY = Math.round(hallwayRect.y + hallwayRect.h / 2);
  return {
    inside: { x: doorCX, y: insideY },
    hall: { x: doorCX, y: hallY },
  };
}

function buildRoute(
  from: Point2D,
  to: Point2D,
  layout: OfficeLayout,
): Point2D[] {
  const jr = layout.janitorRoom;
  const allRooms: Array<{ rect: Rect; doorRect: Rect }> = [...layout.rooms];
  if (jr) {
    allRooms.push({ rect: jr.rect, doorRect: jr.doorRect });
  }
  const fromRoom = allRooms.find((r) => pointInRect(from.x, from.y, r.rect, 6)) ?? null;
  const toRoom = allRooms.find((r) => pointInRect(to.x, to.y, r.rect, 6)) ?? null;

  if (fromRoom && toRoom && fromRoom === toRoom) {
    return [to];
  }

  const pts: Point2D[] = [];
  if (fromRoom) {
    const exit = doorApproachPoints(fromRoom.rect, fromRoom.doorRect, layout.hallwayRect);
    pts.push(exit.inside, exit.hall);
  }
  if (toRoom) {
    const enter = doorApproachPoints(toRoom.rect, toRoom.doorRect, layout.hallwayRect);
    if (pts.length === 0) {
      pts.push({ x: from.x, y: Math.round(layout.hallwayRect.y + layout.hallwayRect.h / 2) });
    }
    pts.push(enter.hall, enter.inside);
  }
  pts.push(to);
  return pts;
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

export class JanitorController {
  readonly #sleepDurationMs: number;
  readonly #getLayout: () => OfficeLayout;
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

  constructor(options: JanitorControllerOptions) {
    this.#sleepDurationMs = options.sleepDurationMs ?? 10_000;
    this.#getLayout = options.getLayout;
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

  tick(dtMs: number): void {
    const layout = this.#getLayout();
    const jr = layout.janitorRoom;
    if (!jr) return;

    if (this.#state.phase === "sleeping") {
      const bed = bedCenter(jr);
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
      if (this.#phaseTimerMs <= 0) {
        const stand = bedSideStandPoint(jr);
        this.#state = {
          ...this.#state,
          x: stand.x,
          y: stand.y,
          angle: 0,
          phase: "waking",
          sleepRemainingMs: 0,
        };
        this.#phaseTimerMs = WAKE_PAUSE_MS;
        this.#waypoints = [];
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "waking") {
      this.#phaseTimerMs -= dtMs;
      if (this.#phaseTimerMs <= 0) {
        this.#state = { ...this.#state, phase: "grabbing_mop" };
        this.#waypoints = buildRoute(
          { x: this.#state.x, y: this.#state.y },
          { x: jr.mopSpot.x - 16, y: jr.mopSpot.y - 10 },
          layout,
        );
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
          this.#patrolQueue = this.#buildPatrolAreas(layout);
          this.#activeArea = null;
          this.#state = {
            ...this.#state,
            holdingMop: true,
            phase: "patrolling",
          };
          this.#advancePatrolArea(layout);
        }
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "patrolling") {
      const arrived = this.#stepWalk(dtMs);
      if (!arrived) {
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
        this.#startReturnMop(layout, jr);
        this.#emitIfChanged(true);
        return;
      }
      const targetGraffiti = findNextGraffitiInRect(
        this.#getGraffitiStrokes(),
        area.rect,
        { x: this.#state.x, y: this.#state.y },
      );
      if (targetGraffiti) {
        this.#enterScrubTarget(layout, targetGraffiti);
        this.#emitIfChanged(true);
        return;
      }
      this.#phaseTimerMs -= dtMs;
      if (this.#phaseTimerMs <= 0) {
        this.#advancePatrolArea(layout);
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
        const area = this.#activeArea;
        const nextGraffiti = area
          ? findNextGraffitiInRect(this.#getGraffitiStrokes(), area.rect, {
              x: this.#state.x,
              y: this.#state.y,
            })
          : null;
        if (nextGraffiti) {
          this.#enterScrubTarget(layout, nextGraffiti);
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
      const arrived = this.#stepWalk(dtMs);
      if (arrived) {
        this.#phaseTimerMs -= dtMs;
        this.#state = {
          ...this.#state,
          angle: Math.atan2(jr.mopSpot.x - this.#state.x, jr.mopSpot.y - this.#state.y),
        };
        if (this.#phaseTimerMs <= 0) {
          const stand = bedSideStandPoint(jr);
          this.#state = {
            ...this.#state,
            holdingMop: false,
            phase: "returning_bed",
            scrubTargetX: null,
            scrubTargetY: null,
            targetRoomTitle: null,
          };
          this.#waypoints = buildRoute(
            { x: this.#state.x, y: this.#state.y },
            stand,
            layout,
          );
        }
      }
      this.#emitIfChanged(false);
      return;
    }

    if (this.#state.phase === "returning_bed") {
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

  #buildPatrolAreas(layout: OfficeLayout): PatrolArea[] {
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
              ? room.rect.y + room.rect.h * 0.62
              : room.rect.y + room.rect.h * 0.38,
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

  #advancePatrolArea(layout: OfficeLayout): void {
    const next = this.#patrolQueue.shift() ?? null;
    if (!next) {
      if (layout.janitorRoom) {
        this.#startReturnMop(layout, layout.janitorRoom);
      }
      return;
    }
    this.#activeArea = next;
    this.#phaseTimerMs = INSPECT_PAUSE_MS;
    const graffiti = findNextGraffitiInRect(this.#getGraffitiStrokes(), next.rect, {
      x: this.#state.x,
      y: this.#state.y,
    });
    this.#state = {
      ...this.#state,
      phase: "patrolling",
      scrubTargetX: null,
      scrubTargetY: null,
      targetRoomTitle: next.title,
    };
    if (graffiti) {
      this.#enterScrubTarget(layout, graffiti);
    } else {
      this.#waypoints = buildRoute(
        { x: this.#state.x, y: this.#state.y },
        next.inspectPoint,
        layout,
      );
    }
  }

  #enterScrubTarget(layout: OfficeLayout, graffitiPt: Point2D): void {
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
    const standPt: Point2D = {
      x: Math.round(graffitiPt.x + (dx / dist) * standDist),
      y: Math.round(graffitiPt.y + (dy / dist) * standDist),
    };
    this.#waypoints = buildRoute({ x: this.#state.x, y: this.#state.y }, standPt, layout);
    this.#pendingScrubTarget = graffitiPt;
    this.#state = {
      ...this.#state,
      phase: "patrolling",
      scrubTargetX: null,
      scrubTargetY: null,
    };
  }

  #startReturnMop(layout: OfficeLayout, jr: JanitorRoom): void {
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
    this.#waypoints = buildRoute(
      { x: this.#state.x, y: this.#state.y },
      { x: jr.mopSpot.x - 16, y: jr.mopSpot.y - 10 },
      layout,
    );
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
