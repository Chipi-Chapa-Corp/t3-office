import type { T3Message, T3ThreadStatus } from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";

export const TERMINAL_THREAD_STATUSES: ReadonlySet<T3ThreadStatus> = new Set<T3ThreadStatus>([
  "idle",
  "completed",
  "failed",
  "interrupted",
  "cancelled",
  "rolled_back",
]);
const READ_EVERY_MS = 1_000;
const TURN_LASTS_MS = 180_000;

export interface ThreadSnapshot {
  readonly messages: readonly T3Message[];
  readonly threadStatus: T3ThreadStatus | null;
}

type ReadableThread = Pick<T3HostAdapter, "readThread" | "readThreadLatest" | "sendMessage">;

export function readLatest(adapter: ReadableThread, threadId: string): Promise<ThreadSnapshot> {
  return adapter.readThreadLatest ? adapter.readThreadLatest(threadId) : adapter.readThread(threadId);
}

export function newAssistantMessages(messages: readonly T3Message[], knownIds: ReadonlySet<string>): readonly T3Message[] {
  return messages.filter(({ id, role, text }) => role === "assistant" && text.trim().length > 0 && !knownIds.has(id));
}

export async function isThreadBusy(adapter: ReadableThread, threadId: string): Promise<boolean> {
  const { threadStatus } = await readLatest(adapter, threadId);
  return threadStatus !== null && threadStatus !== "waiting" && !TERMINAL_THREAD_STATUSES.has(threadStatus);
}

export async function askThread(adapter: ReadableThread, threadId: string, text: string, signal: AbortSignal): Promise<string> {
  const known = new Set((await readLatest(adapter, threadId)).messages.map(({ id }) => id));
  signal.throwIfAborted();
  await adapter.sendMessage(threadId, text, "auto");
  for (const deadline = Date.now() + TURN_LASTS_MS; Date.now() < deadline; ) {
    await new Promise((resolve) => setTimeout(resolve, READ_EVERY_MS));
    signal.throwIfAborted();
    const { messages, threadStatus } = await readLatest(adapter, threadId);
    const answer = newAssistantMessages(messages, known).at(-1);
    const isOver = threadStatus === null ? answer?.status === "completed" : TERMINAL_THREAD_STATUSES.has(threadStatus);
    if (answer && isOver) return answer.text;
  }
  throw new Error("The robot did not answer in time.");
}
