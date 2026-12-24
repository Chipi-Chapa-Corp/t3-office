import { Claw, CLAW_EVENTS, PRIZE_SPOTS, TOWN_SEAT } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { placeHome } from "../things/homes.ts";
import { stockOn } from "../things/stock.ts";
import type { ThingHome } from "../things/thing.ts";
import { type Fixture, KitBatch } from "../world/kitBatch.ts";
import type { Kit } from "../world/kitMesh.ts";
import { type Placement, toWorldSpot } from "../world/plan.ts";
import type { ArcadeStore } from "./arcadeStore.ts";
import { clawOf } from "./clawSound.ts";
import type { Visitor } from "./machines.ts";

const SEEN_WITHIN = 11;
const RAIL = 1.56;
const CABLE = { short: 0.16, long: 0.6 } as const;
const HANGS = 0.19;
const FALL_PER_TICK = 0.03;
const CENTIMETRE = 0.01;
const lengthAt = (depth: number) => CABLE.short + (CABLE.long - CABLE.short) * depth;
const PARTS = ["claw_carriage", "claw_cable", "claw_open"] as const;

interface Station {
  readonly id: string;
  readonly placement: Placement;
  readonly toys: readonly ThingHome[];
  readonly aloft: Map<number, { readonly x: number; readonly z: number; y: number }>;
  isMoving: boolean;
}

export class ClawMachines implements Fixture {
  readonly #batch: KitBatch;
  readonly #stations: readonly Station[];
  readonly #showHome: (toy: string, isShown: boolean) => void;

  constructor(kit: Kit, placements: readonly Placement[], place: string, showHome: (toy: string, isShown: boolean) => void) {
    this.#showHome = showHome;
    const machines = placements.filter(({ asset }) => asset === "claw_machine");
    const toys = stockOn(machines, place);
    this.#stations = machines.map((placement, i) => ({
      id: `${TOWN_SEAT}${place}claw_machine-${i + 1}-1`,
      placement,
      toys: toys.slice(i * PRIZE_SPOTS.length, (i + 1) * PRIZE_SPOTS.length),
      aloft: new Map(),
      isMoving: true,
    }));
    const partsOf = ({ placement, toys: inside }: Station): Placement[] => [
      ...PARTS.map((asset) => ({ ...placement, asset, isShadowless: true })),
      ...inside.map((toy) => ({ ...placeHome(toy), isShadowless: true })),
    ];
    this.#batch = new KitBatch(kit, this.#stations.flatMap(partsOf), "shop");
    for (const station of this.#stations) this.#rest(station);
  }

  get root(): KitBatch["root"] {
    return this.#batch.root;
  }

  prizesIn(seat: string, isAway: (id: string) => boolean): number {
    const toys = this.#stations.flatMap((station) => (station.id === seat ? station.toys : []));
    return toys.reduce((prizes, { id }, i) => (isAway(id) ? prizes : prizes | (1 << i)), 0);
  }

  run(store: ArcadeStore, playerAt: (machine: string) => string | null, { x, z }: Visitor, dt: number, sounds: OfficeSoundEngine): string | null {
    let prize: string | null = null;
    for (const [i, station] of this.#stations.entries()) {
      const distance = Math.hypot(station.placement.x - x, station.placement.z - z);
      const player = playerAt(station.id);
      const live = player && distance < SEEN_WITHIN ? store.runAt(station.id, player) : null;
      if (!live || !(live.run.game instanceof Claw)) {
        if (station.isMoving) this.#rest(station);
        continue;
      }
      const claw = live.run.game;
      const events = live.live(dt);
      station.isMoving = true;
      this.#hang(i, claw);
      this.#carry(i, claw);
      if (events) sounds.at(station.placement, SEEN_WITHIN).play(clawOf(events));
      if (live.isOwn && events & CLAW_EVENTS.won) prize = station.toys[claw.won!]!.id;
    }
    return prize;
  }

  dispose(): void {
    this.#batch.dispose();
  }

  #slot(station: number): number {
    return station * (PARTS.length + PRIZE_SPOTS.length);
  }

  #hang(station: number, { carriage, x, z, depth, isShut }: Claw): void {
    const first = this.#slot(station);
    const { placement } = this.#stations[station]!;
    const at = (side: number, ahead: number, up: number) => ({ ...placement, ...toWorldSpot(placement, side * CENTIMETRE, ahead * CENTIMETRE), y: placement.y + up });
    const length = lengthAt(depth);
    this.#batch.move(first, { ...at(carriage.x, carriage.z, RAIL), asset: PARTS[0] });
    this.#batch.move(first + 1, { ...at((carriage.x + x) / 2, (carriage.z + z) / 2, RAIL - length), asset: PARTS[1], scale: [1, length, 1] });
    this.#batch.move(first + 2, { ...at(x, z, RAIL - length), asset: PARTS[2] });
    this.#batch.reshape(first + 2, isShut ? "claw_shut" : "claw_open");
  }

  #carry(index: number, { held, won, x, z, depth }: Claw): void {
    const { placement, toys, aloft } = this.#stations[index]!;
    const first = this.#slot(index) + PARTS.length;
    for (const [i, toy] of toys.entries()) {
      if (i === held) {
        const height = placement.y + RAIL - lengthAt(depth) - HANGS;
        aloft.set(i, { ...toWorldSpot(placement, x * CENTIMETRE, z * CENTIMETRE), y: Math.max(toy.y, height) });
      }
      const spot = aloft.get(i);
      if (!spot) continue;
      if (i !== held) spot.y -= FALL_PER_TICK;
      const isDown = i === won || spot.y < toy.y;
      if (isDown) aloft.delete(i);
      else this.#batch.move(first + i, { ...placeHome(toy), ...spot });
      this.#batch.setVisible(first + i, !isDown);
      this.#showHome(toy.id, isDown && i !== won);
    }
  }

  #rest(station: Station): void {
    const index = this.#stations.indexOf(station);
    this.#hang(index, new Claw(0));
    for (const [i, { id }] of station.toys.entries()) {
      this.#batch.setVisible(this.#slot(index) + PARTS.length + i, false);
      this.#showHome(id, true);
    }
    station.aloft.clear();
    station.isMoving = false;
  }
}
