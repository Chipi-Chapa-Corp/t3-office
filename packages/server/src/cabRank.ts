import { CAB_SEAT, type CabJob, type CabOrder, type StreetReport } from "@t3-office/protocol";

const SETTLES_MS = 2_000;

interface Given {
  readonly job: CabJob;
  readonly by: string;
  readonly at: number;
}

export interface Passenger {
  readonly id: string;
  readonly sittingOnId: string | null;
}

export class CabRank {
  readonly #given = new Map<number, Given>();
  readonly #passengers: () => readonly Passenger[];
  #last = 0;

  constructor(passengers: () => readonly Passenger[]) {
    this.#passengers = passengers;
  }

  get jobs(): readonly CabJob[] {
    return [...this.#given.values()].map(({ job }) => job);
  }

  take(by: string, order: CabOrder): CabJob | null {
    const given = this.#given.get(order.vehicle);
    const aboard = this.#passengers().filter(({ sittingOnId }) => sittingOnId?.startsWith(`${CAB_SEAT}${order.vehicle}-`));
    const isTheirs = aboard.length === 0 ? !given || given.by === by || Date.now() - given.at > SETTLES_MS : aboard.some(({ id }) => id === by);
    if (!isTheirs) return null;
    this.#last = Math.max(this.#last + 1, Date.now());
    const job = { ...order, number: this.#last, time: Date.now() / 1000 };
    this.#given.set(order.vehicle, { job, by, at: Date.now() });
    return job;
  }

  hear({ time, late }: StreetReport): void {
    for (const [vehicle, { job, at }] of this.#given) {
      const isDriving = late.some(({ isHired, trip }) => isHired && trip === job.number);
      if (!isDriving && time * 1000 - at > SETTLES_MS) this.#given.delete(vehicle);
    }
  }
}
