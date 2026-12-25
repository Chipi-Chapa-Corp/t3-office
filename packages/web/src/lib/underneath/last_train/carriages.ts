export const CARRIAGES = ["model", "kitchen", "long", "rain", "ceiling", "field", "bench"] as const;
export type Carriage = (typeof CARRIAGES)[number];
export type Train = readonly Carriage[];

export interface Weather {
  readonly isWet: boolean;
  readonly isUpsideDown: boolean;
  readonly isEndless: boolean;
  readonly isAsleep: boolean;
}

const BLOWS: Readonly<Partial<Record<Carriage, keyof Weather>>> = { rain: "isWet", ceiling: "isUpsideDown", long: "isEndless", kitchen: "isAsleep" };
const CALM: Weather = { isWet: false, isUpsideDown: false, isEndless: false, isAsleep: false };

export function weatherIn(train: Train, carriage: Carriage): Weather {
  const winds = [carriage, train[train.indexOf(carriage) - 1]].flatMap((from) => (from ? (BLOWS[from] ?? []) : []));
  return winds.reduce((weather, wind) => ({ ...weather, [wind]: true }), CALM);
}

export function couple(train: Train, carriage: Carriage, place: number): Train {
  const rest = train.filter((other) => other !== carriage);
  return [...rest.slice(0, place), carriage, ...rest.slice(place)];
}

export const LENGTH = { usual: 13, endless: 65, gangway: 1.4, cab: 5 } as const;

export interface Berth {
  readonly carriage: Carriage;
  readonly from: number;
  readonly to: number;
  readonly weather: Weather;
}

export function berthsOf(train: Train): Berth[] {
  let front = 0;
  return train.map((carriage) => {
    const weather = weatherIn(train, carriage);
    const to = front - LENGTH.gangway;
    const from = to - (weather.isEndless ? LENGTH.endless : LENGTH.usual);
    front = from;
    return { carriage, from, to, weather };
  });
}

export const berthAt = (berths: readonly Berth[], across: number): Berth | null => berths.find(({ from, to }) => across >= from - LENGTH.gangway / 2 && across < to + LENGTH.gangway / 2) ?? null;

export function carryOver(before: readonly Berth[], after: readonly Berth[], across: number): number {
  const old = berthAt(before, across);
  if (!old) return 0;
  const berth = after.find(({ carriage }) => carriage === old.carriage)!;
  const isNearFront = old.to - across < across - old.from;
  const fromFront = Math.min(old.to - across, berth.to - berth.from);
  const fromRear = Math.min(across - old.from, berth.to - berth.from);
  return (isNearFront ? berth.to - fromFront : berth.from + fromRear) - across;
}
