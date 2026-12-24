import type { OfficeLayout, T3ThreadSummary } from "@t3-office/protocol";
import { buildOfficeLayout } from "../../../../../server/src/layout.ts";

export function createMap(roomCount: number, subagentsPerRoom: number): OfficeLayout {
  const threads = Array.from(
    { length: roomCount },
    (_, room): T3ThreadSummary => ({
      id: `t-${room}`,
      hostId: "host",
      projectId: "project",
      projectName: "project",
      title: `Room ${room}`,
      status: "running",
      updatedAt: "2026-12-23T18:00:00Z",
      model: "model",
      provider: "claude",
      branch: null,
      lastActivity: null,
      subagents: Array.from({ length: (room * subagentsPerRoom) % 8 }, (_, sub) => ({
        id: `s-${room}-${sub}`,
        parentThreadId: `t-${room}`,
        childThreadId: null,
        title: "Subagent",
        role: "Worker",
        status: "running",
        provider: "claude",
        writable: true,
        lastActivity: null,
      })),
    }),
  );
  return buildOfficeLayout(threads);
}
