import type { T3Message } from "@t3-office/protocol";

const BRIEFING_START = "<t3_office_context>";

const SPEECH_NOTE =
  "Before that, you can also say one short phrase in the call yourself with office_speak. Do it only when people would want to hear it right now, such as a decision you need or something broken, and look at office_speech_queue first.";

const writeBriefing = (canSpeak: boolean) => `${BRIEFING_START}
${[
  "Added by T3 Office. The person's task is above.",
  "You work in T3 Office, a shared virtual office. This thread can stand on its map as your room: people walk around nearby, come in, read your work and talk to you (their messages start with [Name]:). When you are not working, the owner of your room can dismiss you: the thread is settled and the room closes.",
  "Your final message may be read aloud to everyone in a voice call. So make every final message one short spoken paragraph: under 20 seconds, at most 35 words, in the language of the task, clear by ear to people who have not seen your work. Say what is done, what failed or stayed unchecked, and what they must decide; skip whatever does not apply. No lists, tables, code, file names, paths, links or ids. Put evidence and details in the PR or a file and say in a few words where they are.",
  ...(canSpeak ? [SPEECH_NOTE] : []),
  "If the person explicitly asks for a detailed answer, a table or another format, their request wins.",
].join("\n")}\n</t3_office_context>`;

export const OFFICE_BRIEFING = writeBriefing(false);

export function hideOfficeBriefing(messages: readonly T3Message[]): readonly T3Message[] {
  return messages.map((message) => {
    const start = message.role === "user" ? message.text.lastIndexOf(BRIEFING_START) : -1;
    return start === -1 ? message : { ...message, text: message.text.slice(0, start).trimEnd() };
  });
}

export class OfficeBriefings {
  readonly #unbriefedThreads = new Set<string>();
  readonly #notes = new Map<string, string>();
  readonly #canSpeakInCall: (hostId: string) => boolean;

  constructor(canSpeakInCall: (hostId: string) => boolean) {
    this.#canSpeakInCall = canSpeakInCall;
  }

  brief(hostId: string, message: string): string {
    return `${message}\n\n${writeBriefing(this.#canSpeakInCall(hostId))}`;
  }

  expectFirstMessage(hostId: string, threadId: string): void {
    this.#unbriefedThreads.add(`${hostId}:${threadId}`);
  }

  attachNote(hostId: string, threadId: string, note: string): void {
    const key = `${hostId}:${threadId}`;
    const waiting = this.#notes.get(key);
    this.#notes.set(key, waiting ? `${waiting}\n\n${note}` : note);
  }

  async deliver<T>(
    hostId: string,
    threadId: string,
    message: string,
    send: (message: string) => Promise<T>,
  ): Promise<T> {
    const key = `${hostId}:${threadId}`;
    const note = this.#notes.get(key);
    if (note) {
      const result = await send(`${note}\n\n${message}`);
      this.#notes.delete(key);
      return result;
    }
    if (!this.#unbriefedThreads.delete(key)) return send(message);
    try {
      return await send(this.brief(hostId, message));
    } catch (error) {
      this.#unbriefedThreads.add(key);
      throw error;
    }
  }

  async callT3Tool(
    hostId: string,
    name: string,
    args: Record<string, unknown>,
    call: (args: Record<string, unknown>) => Promise<unknown>,
  ): Promise<unknown> {
    const message = typeof args.message === "string" ? args.message : "";
    if (name === "t3_thread_launch") {
      const hasAttachments = Array.isArray(args.attachments) && args.attachments.length > 0;
      if (message.trim() || hasAttachments) {
        return call({ ...args, message: this.brief(hostId, message) });
      }
      const launched = await call(args);
      const threadId = (launched as { readonly threadId?: unknown } | null)?.threadId;
      if (typeof threadId === "string") this.expectFirstMessage(hostId, threadId);
      return launched;
    }
    if (
      (name === "t3_thread_send" || name === "t3_thread_send_attachments") &&
      typeof args.threadId === "string"
    ) {
      return this.deliver(hostId, args.threadId, message, (text) =>
        call(text ? { ...args, message: text } : args),
      );
    }
    return call(args);
  }
}
