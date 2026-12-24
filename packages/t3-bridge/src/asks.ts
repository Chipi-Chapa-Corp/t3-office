import { type Ask, type AskAnswers, QuestionAskSchema } from "@t3-office/protocol";
import { z } from "zod";

type CallTool = (name: string, args: Record<string, unknown>) => Promise<unknown>;

const PendingSchema = z.object({ requestIds: z.array(z.string()) });
const ActivitySchema = z.object({
  items: z.array(z.object({ itemId: z.string(), type: z.string(), status: z.string(), text: z.string().nullish() })),
});

export async function listAsks(callTool: CallTool, threadId: string): Promise<Ask[]> {
  const [pending, activity] = await Promise.all([
    callTool("t3_pending_request", { action: "list", threadId }),
    callTool("t3_thread_read", { threadId, view: "activity", limit: 40, maxCharsPerItem: 600 }),
  ]);
  const questions = await Promise.all(
    PendingSchema.parse(pending).requestIds.map(async (requestId) => {
      const { questions } = z.object({ questions: z.unknown() }).parse(
        await callTool("t3_pending_request", { action: "read", threadId, requestId }),
      );
      return QuestionAskSchema.parse({ kind: "question", id: requestId, questions });
    }),
  );
  const approvals = ActivitySchema.parse(activity).items
    .filter(({ type, status }) => type === "approval_request" && status === "waiting")
    .map(({ itemId, text }) => ({ kind: "approval" as const, id: itemId, prompt: text ?? "" }));
  return [...questions, ...approvals];
}

export async function answerAsk(callTool: CallTool, threadId: string, requestId: string, answers: AskAnswers): Promise<void> {
  await callTool("t3_pending_request", { action: "respond", threadId, requestId, answers });
}
