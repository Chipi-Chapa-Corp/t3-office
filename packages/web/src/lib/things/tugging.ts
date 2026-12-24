import { WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { ROPE_LENGTH } from "./kinds/tugRope.ts";
import type { Rope, ThingStage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

const TAUT = 0.35;
const SLIPS = 0.5;
const HEAVE = { fades: 3.2, share: 0.42, speed: 1.5 } as const;
const LEAST_SHARE = 0.1;
const WON = 1.5;
const SLACK_AGAIN = 0.6;

interface Spot {
  readonly x: number;
  readonly y: number;
}

export interface Pull {
  readonly toward: number;
  readonly strain: number;
  readonly heave: number;
}

interface Contest {
  readonly middle: THREE.Vector3;
  readonly axis: THREE.Vector3;
  isWon: boolean;
}

const middle = new THREE.Vector3();

export function haul(own: THREE.Vector3, other: THREE.Vector3, ownHeave: number, otherHeave: number, dt: number): THREE.Vector3 {
  const away = other.clone().sub(own).setY(0);
  const length = away.length();
  const share = THREE.MathUtils.clamp(0.5 + HEAVE.share * (otherHeave - ownHeave), LEAST_SHARE, 1);
  const tugged = length > ROPE_LENGTH - TAUT ? Math.max(0, otherHeave - ownHeave) * HEAVE.speed * dt : 0;
  return away.setLength(Math.max(0, length - ROPE_LENGTH) * share + tugged);
}

export class Tugging {
  readonly #store: ThingStore;
  readonly #stage: Pick<ThingStage, "ropes">;
  readonly #company: () => Iterable<readonly [id: string, at: THREE.Vector3]>;
  readonly #contests = new Map<string, Contest>();
  #pulls: ReadonlyMap<string, Pull> = new Map();

  constructor(store: ThingStore, stage: Pick<ThingStage, "ropes">, company: () => Iterable<readonly [id: string, at: THREE.Vector3]>) {
    this.#store = store;
    this.#stage = stage;
    this.#company = company;
  }

  pullOn(avatarId: string): Pull | null {
    return this.#pulls.get(avatarId) ?? null;
  }

  pullIn(spot: Spot, selfId: string | null, dt: number): Spot {
    const ends = this.#ropes().find(({ held }) => held.some(({ by }) => by === selfId))?.held;
    if (!ends || ends.some(({ by }) => by === null)) return spot;
    const [own, other] = ends[0].by === selfId ? ends : [ends[1], ends[0]];
    const moved = haul(new THREE.Vector3(spot.x * WORLD_SCALE, 0, spot.y * WORLD_SCALE), other.at, own.heave, other.heave, dt);
    return { x: spot.x + moved.x / WORLD_SCALE, y: spot.y + moved.z / WORLD_SCALE };
  }

  slipsFrom(selfId: string): boolean {
    return this.#ropes().some(({ held: [a, b] }) => (a.by === null) !== (b.by === null) && (a.by ?? b.by) === selfId && this.#gap(a.at, b.at) > ROPE_LENGTH + SLIPS);
  }

  live(win: (at: THREE.Vector3) => void): void {
    const pulls = new Map<string, Pull>();
    for (const { id, held: [a, b] } of this.#ropes()) {
      const gap = this.#gap(a.at, b.at);
      if (a.by === null || b.by === null || gap < SLACK_AGAIN * ROPE_LENGTH) {
        this.#contests.delete(id);
        continue;
      }
      const strain = THREE.MathUtils.smoothstep(gap, ROPE_LENGTH - TAUT, ROPE_LENGTH - 0.03);
      pulls.set(a.by, { toward: Math.atan2(b.at.x - a.at.x, b.at.z - a.at.z), strain, heave: a.heave });
      pulls.set(b.by, { toward: Math.atan2(a.at.x - b.at.x, a.at.z - b.at.z), strain, heave: b.heave });
      middle.copy(a.at).add(b.at).multiplyScalar(0.5);
      const contest = this.#contests.get(id);
      if (!contest) {
        if (strain > 0) this.#contests.set(id, { middle: middle.clone(), axis: b.at.clone().sub(a.at).setY(0).normalize(), isWon: false });
        continue;
      }
      const lead = middle.sub(contest.middle).dot(contest.axis);
      if (contest.isWon || Math.abs(lead) < WON) continue;
      contest.isWon = true;
      win(lead > 0 ? b.at : a.at);
    }
    this.#pulls = pulls;
  }

  #gap(a: THREE.Vector3, b: THREE.Vector3): number {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }

  #ropes() {
    const people = new Map(this.#company());
    const endOf = (id: string, matrix: THREE.Matrix4) => {
      const place = this.#store.get(id)?.place;
      const by = place?.type === "held" ? place.by : null;
      const signal = this.#store.lastSignal(id);
      return { by, at: (by !== null && people.get(by)) || new THREE.Vector3().setFromMatrixPosition(matrix), heave: signal ? Math.exp(-signal.seconds * HEAVE.fades) : 0 };
    };
    return this.#stage.ropes.map(({ ids, ends }: Rope) => ({ id: ids[0], held: [endOf(ids[0], ends[0]), endOf(ids[1], ends[1])] as const }));
  }
}
