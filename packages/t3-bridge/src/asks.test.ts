import { describe, expect, it } from "vitest";
import { answerAsk, listAsks } from "./asks.ts";

const OPTIONS = [{ label: "On disk", description: "Survives a restart", value: "disk" }];

function createT3() {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const callTool = async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    if (name === "t3_thread_read") {
      return {
        thread: { status: "running", pendingRequestCount: 2 },
        items: [
          { itemId: "old", type: "approval_request", status: "completed", text: "rm old" },
          { itemId: "new", type: "approval_request", status: "waiting", text: "pnpm install" },
          { itemId: "run", type: "command", status: "running", text: null },
        ],
      };
    }
    if (args.action === "list") return { requestIds: ["r1"] };
    if (args.action === "read") {
      return { requestId: "r1", questions: [{ id: "q", header: "Cache", question: "Where?", options: OPTIONS }] };
    }
    return { sequence: 1 };
  };
  return { calls, callTool };
}

describe("what a thread asks", () => {
  it("lists open questions with their choices and approvals that still wait", async () => {
    expect(await listAsks(createT3().callTool, "thread")).toEqual([
      {
        kind: "question",
        id: "r1",
        questions: [
          { id: "q", header: "Cache", question: "Where?", options: OPTIONS, multiSelect: false, allowCustomAnswer: true },
        ],
      },
      { kind: "approval", id: "new", prompt: "pnpm install" },
    ]);
  });

  it("answers by question id", async () => {
    const { calls, callTool } = createT3();
    await answerAsk(callTool, "thread", "r1", { q: "disk" });
    expect(calls).toEqual([
      { name: "t3_pending_request", args: { action: "respond", threadId: "thread", requestId: "r1", answers: { q: "disk" } } },
    ]);
  });
});
