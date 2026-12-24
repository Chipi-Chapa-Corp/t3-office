export const TERMINAL_THREAD_STATUSES = new Set([
    "idle",
    "completed",
    "failed",
    "interrupted",
    "cancelled",
    "rolled_back",
]);
const READ_EVERY_MS = 1_000;
const TURN_LASTS_MS = 180_000;
export function readLatest(adapter, threadId) {
    return adapter.readThreadLatest ? adapter.readThreadLatest(threadId) : adapter.readThread(threadId);
}
export function newAssistantMessages(messages, knownIds) {
    return messages.filter(({ id, role, text }) => role === "assistant" && text.trim().length > 0 && !knownIds.has(id));
}
export async function isThreadBusy(adapter, threadId) {
    const { threadStatus } = await readLatest(adapter, threadId);
    return threadStatus !== null && threadStatus !== "waiting" && !TERMINAL_THREAD_STATUSES.has(threadStatus);
}
export async function askThread(adapter, threadId, text, signal) {
    const known = new Set((await readLatest(adapter, threadId)).messages.map(({ id }) => id));
    signal.throwIfAborted();
    await adapter.sendMessage(threadId, text, "auto");
    for (const deadline = Date.now() + TURN_LASTS_MS; Date.now() < deadline;) {
        await new Promise((resolve) => setTimeout(resolve, READ_EVERY_MS));
        signal.throwIfAborted();
        const { messages, threadStatus } = await readLatest(adapter, threadId);
        const answer = newAssistantMessages(messages, known).at(-1);
        const isOver = threadStatus === null ? answer?.status === "completed" : TERMINAL_THREAD_STATUSES.has(threadStatus);
        if (answer && isOver)
            return answer.text;
    }
    throw new Error("The robot did not answer in time.");
}
