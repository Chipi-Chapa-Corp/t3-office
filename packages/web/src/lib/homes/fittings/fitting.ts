import type { Furnishing, LiveRoom, Moment, Resident, Running, Venue } from "../../venues/venue.ts";
import { inQuad, type Quad } from "../../world/plan.ts";

export interface Fitting extends Omit<Furnishing, "keeper"> {
  run(live: LiveRoom): (moment: Moment) => void;
}

export interface Household {
  readonly fittings: Readonly<Record<string, Fitting>>;
  readonly resident: Resident;
  readonly rooms: readonly Quad[];
}

export const STILL: Fitting = { pieces: [], moving: {}, panes: [], seats: {}, keys: {}, lights: [], run: () => () => undefined };

function prefixed<T>(key: string, record: Readonly<Record<string, T>>): [string, T][] {
  return Object.entries(record).map(([name, value]) => [`${key}_${name}`, value]);
}

function narrowTo(live: LiveRoom, key: string, firstLight: number): LiveRoom {
  const own = (name: string) => `${key}_${name}`;
  return {
    ...live,
    notes: { read: (name) => live.notes.read(own(name)), write: (name, note) => live.notes.write(own(name), note) },
    move: (name, piece) => live.move(own(name), piece),
    pose: (name, place) => live.pose(own(name), place),
    signal: (name, color, state) => live.signal(own(name), color, state),
    show: (name, isShown) => live.show(own(name), isShown),
    shine: (light, strength) => live.shine(firstLight + light, strength),
  };
}

export function moveIn({ fittings, resident, rooms }: Household): Venue {
  const own = Object.entries(fittings);
  const all = own.map(([, fitting]) => fitting);
  return {
    resident,
    furnish: () => ({
      pieces: all.flatMap(({ pieces }) => pieces),
      moving: Object.fromEntries(own.flatMap(([key, { moving }]) => prefixed(key, moving))),
      panes: all.flatMap(({ panes }) => panes),
      seats: Object.assign({}, ...all.map(({ seats }) => seats)),
      keys: Object.assign({}, ...all.map(({ keys }) => keys)),
      keeper: null,
      lights: all.flatMap(({ lights }) => lights).map((light) => ({ ...light, within: rooms.find((room) => inQuad(room, light.at[0], light.at[2])) })),
    }),
    run(live): Running {
      let firstLight = 0;
      const steps = own.map(([key, { lights, run }]) => {
        const step = run(narrowTo(live, key, firstLight));
        firstLight += lights.length;
        return step;
      });
      return { step: (moment) => steps.forEach((step) => step(moment)) };
    },
  };
}
