export const TOWN_SEAT = "seat:";

export function isTownSeat(id: string): boolean {
  return id.startsWith(TOWN_SEAT);
}
