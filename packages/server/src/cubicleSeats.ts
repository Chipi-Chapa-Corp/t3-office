import type { T3SubagentNode } from "@t3-office/protocol";

export function seatSubagents(
  previousSeats: readonly string[],
  subagents: readonly T3SubagentNode[],
): string[] {
  const seats = [...previousSeats];
  const present = new Set(subagents.map(({ id }) => id));
  for (const { id } of subagents) {
    if (seats.includes(id)) continue;
    const vacated = seats.findIndex((sitter) => !present.has(sitter));
    seats[vacated === -1 ? seats.length : vacated] = id;
  }
  return seats;
}
