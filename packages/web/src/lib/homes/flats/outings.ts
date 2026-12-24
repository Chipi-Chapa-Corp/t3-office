export type Hours = readonly [from: number, to: number];

export const OUT: { readonly tram_driver: Hours; readonly synth_builder: Hours } = { tram_driver: [5.2, 7.5], synth_builder: [19, 20] };

export function isWithin(hour: number, [from, to]: Hours): boolean {
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}
