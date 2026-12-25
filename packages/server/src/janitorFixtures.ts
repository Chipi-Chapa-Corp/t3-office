import type { GraffitiStroke, T3ThreadSummary } from "@t3-office/protocol";

export function makeStroke(id: string, gx: number, gy: number): GraffitiStroke {
  return {
    id,
    authorId: "u1",
    authorName: "Krico",
    color: "#ef4444",
    radius: 0.08,
    surface: "floor",
    nx: 0,
    ny: 1,
    nz: 0,
    points: [
      { x: gx * 0.04, y: 0.01, z: gy * 0.04 },
      { x: (gx + 4) * 0.04, y: 0.01, z: gy * 0.04 },
    ],
    timestamp: Date.now(),
  };
}

export const roomThread = (id: string, desks: number): T3ThreadSummary => ({
  id, hostId: "h-1", projectId: "p-1", title: id, projectName: "demo", model: null, provider: null, branch: null, updatedAt: "2026-12-24T00:00:00Z", lastActivity: null, status: "idle",
  subagents: Array.from({ length: desks }, (_, i) => ({ id: `${id}-${i}`, parentThreadId: id, childThreadId: null, title: `desk ${i}`, role: "Worker", status: "running", writable: true, provider: null, lastActivity: null })),
});
