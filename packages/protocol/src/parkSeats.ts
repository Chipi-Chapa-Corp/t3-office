const PARK_SEAT = "seat:";

export function parkSeatId(name: string): string {
  return PARK_SEAT + name;
}

export function isParkSeat(id: string): boolean {
  return id.startsWith(PARK_SEAT);
}
