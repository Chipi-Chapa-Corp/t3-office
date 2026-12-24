import type { T3Message, T3ThreadStatus } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askThread, isThreadBusy } from "./threadTurn.ts";

const message = (id: string, role: "user" | "assistant", text: string) => ({ id, role, text, status: "completed" }) as T3Message;

describe("asking a thread one question", () => {
  let threadStatus: T3ThreadStatus | null;
  let messages: T3Message[];
  let sent: string[];
  const thread = {
    readThread: () => Promise.reject(new Error("not used")),
    readThreadLatest: async () => ({ messages, threadStatus }),
    sendMessage: async (_: string, text: string) => {
      sent.push(text);
      messages = [...messages, message("q", "user", text)];
      threadStatus = "running";
    },
  };
  const ask = (signal = new AbortController().signal) => askThread(thread, "thread", "Ship?", signal);

  beforeEach(() => {
    vi.useFakeTimers();
    threadStatus = "completed";
    messages = [message("old", "assistant", "An old answer")];
    sent = [];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns the last thing said once the turn is over, not remarks on the way or older answers", async () => {
    const answer = ask();
    await vi.advanceTimersByTimeAsync(2_000);
    messages = [...messages, message("remark", "assistant", "Let me think")];
    await vi.advanceTimersByTimeAsync(2_000);
    messages = [...messages, message("answer", "assistant", "Yes")];
    threadStatus = "completed";
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await answer).toBe("Yes");
    expect(sent).toEqual(["Ship?"]);
  });

  it("gives up when nobody answers or the question is taken back", async () => {
    const late = expect(ask()).rejects.toThrow("in time");
    await vi.advanceTimersByTimeAsync(200_000);
    await late;
    const dismissal = new AbortController();
    const dismissed = expect(ask(dismissal.signal)).rejects.toThrow();
    dismissal.abort();
    await vi.advanceTimersByTimeAsync(1_000);
    await dismissed;
  });

  it.each([["running", true], ["queued", true], ["waiting", false], ["completed", false], [null, false]] as const)("takes a %s thread for busy: %s", async (status, isBusy) => {
    threadStatus = status;
    expect(await isThreadBusy(thread, "thread")).toBe(isBusy);
  });
});
