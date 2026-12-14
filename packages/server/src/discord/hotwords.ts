import type { SpeechCustomWordEntry } from "@t3-office/t3-bridge";

export const VAKHTER_CUSTOM_WORDS: readonly SpeechCustomWordEntry[] = [
  { term: "вахтёр", aliases: ["вахтер", "вактер", "вактёр"] },
  { term: "офис", aliases: ["office"] },
  { term: "приём", aliases: ["прием"] },
  { term: "отбой", aliases: ["отмена"] },
];

const WAKE_WORDS = new Set([
  "вахтер",
  "вактер",
  "бахтер",
  "фактер",
  "воктер",
  "вахтур",
  "вахтар",
  "вахтера",
  "вахтеру",
  "вахтером",
  "вахтере",
  "вахтеры",
  "вахта",
  "вахтерша",
  "вактера",
  "вактеру",
  "вактером",
  "вактере",
  "бахтера",
  "фактера",
  "офис",
  "office",
]);

const SEND_WORDS = new Set(["прием"]);

const CANCEL_WORDS = new Set(["отбой", "отмена", "отмени", "забудь"]);

interface TokenSpan {
  readonly normalized: string;
  readonly start: number;
  readonly end: number;
}

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]/gi, "");
}

function tokenizeSpans(text: string): TokenSpan[] {
  const spans: TokenSpan[] = [];
  const regex = /[A-Za-zА-Яа-яЁё0-9-]+/g;
  let match = regex.exec(text);
  while (match !== null) {
    const normalized = normalizeToken(match[0]);
    if (normalized.length > 0) {
      spans.push({
        normalized,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
    match = regex.exec(text);
  }
  return spans;
}

function cleanFragment(raw: string): string {
  return raw
    .replace(/^[\s,.;:!?—–-]+/, "")
    .replace(/[\s,.;:!?—–-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface UtteranceEntry {
  readonly speakerId: string;
  readonly speakerName: string;
  readonly text: string;
  readonly timestamp: number;
}

export type HotwordTransition =
  | { readonly action: "ignore" }
  | { readonly action: "wake"; readonly transcript: string }
  | { readonly action: "append"; readonly transcript: string }
  | { readonly action: "cancel" }
  | { readonly action: "submit"; readonly prompt: string; readonly displayCommand: string };

export class VakhterHotwordAccumulator {
  #listening = false;
  readonly #entries: UtteranceEntry[] = [];

  get isListening(): boolean {
    return this.#listening;
  }

  get activeTranscript(): string {
    return this.#formatDisplay();
  }

  reset(): void {
    this.#listening = false;
    this.#entries.length = 0;
  }

  startListening(): void {
    this.#listening = true;
    this.#entries.length = 0;
  }

  getLastSpeaker(): { readonly speakerId: string; readonly speakerName: string } | null {
    const last = this.#entries[this.#entries.length - 1];
    if (!last) return null;
    return { speakerId: last.speakerId, speakerName: last.speakerName };
  }

  forceSubmit(): { readonly prompt: string; readonly displayCommand: string } | null {
    if (!this.#listening) return null;
    const result = this.#flush();
    this.reset();
    return result;
  }

  ingest(input: {
    readonly speakerId: string;
    readonly speakerName: string;
    readonly text: string;
    readonly timestamp: number;
  }): HotwordTransition {
    const raw = input.text.trim();
    if (raw.length === 0) return { action: "ignore" };
    const tokens = tokenizeSpans(raw);
    if (tokens.length === 0) return { action: "ignore" };

    if (!this.#listening) {
      const wakeIdx = tokens.findIndex((t) => WAKE_WORDS.has(t.normalized));
      if (wakeIdx === -1) {
        return { action: "ignore" };
      }

      const afterWakeStart = tokens[wakeIdx]!.end;
      const sendAfterWakeIdx = tokens.findIndex(
        (t, idx) => idx > wakeIdx && SEND_WORDS.has(t.normalized),
      );
      const cancelAfterWakeIdx = tokens.findIndex(
        (t, idx) => idx > wakeIdx && CANCEL_WORDS.has(t.normalized),
      );

      if (
        cancelAfterWakeIdx !== -1 &&
        (sendAfterWakeIdx === -1 || cancelAfterWakeIdx < sendAfterWakeIdx)
      ) {
        this.reset();
        return { action: "cancel" };
      }

      this.#listening = true;
      this.#entries.length = 0;

      if (sendAfterWakeIdx !== -1) {
        const payload = cleanFragment(raw.slice(afterWakeStart, tokens[sendAfterWakeIdx]!.start));
        if (payload.length > 0) {
          this.#entries.push({
            speakerId: input.speakerId,
            speakerName: input.speakerName,
            text: payload,
            timestamp: input.timestamp,
          });
        }
        const flushed = this.#flush();
        this.reset();
        if (!flushed) {
          return { action: "cancel" };
        }
        return {
          action: "submit",
          prompt: flushed.prompt,
          displayCommand: flushed.displayCommand,
        };
      }

      const payload = cleanFragment(raw.slice(afterWakeStart));
      if (payload.length > 0) {
        this.#entries.push({
          speakerId: input.speakerId,
          speakerName: input.speakerName,
          text: payload,
          timestamp: input.timestamp,
        });
      }
      return { action: "wake", transcript: this.#formatDisplay() };
    }

    const cancelIdx = tokens.findIndex((t) => CANCEL_WORDS.has(t.normalized));
    const sendIdx = tokens.findIndex((t) => SEND_WORDS.has(t.normalized));

    if (cancelIdx !== -1 && (sendIdx === -1 || cancelIdx < sendIdx)) {
      this.reset();
      return { action: "cancel" };
    }

    let sliceStart = 0;
    if (tokens.length > 0 && WAKE_WORDS.has(tokens[0]!.normalized)) {
      sliceStart = tokens[0]!.end;
    }

    if (sendIdx !== -1) {
      const payload = cleanFragment(raw.slice(sliceStart, tokens[sendIdx]!.start));
      if (payload.length > 0) {
        this.#entries.push({
          speakerId: input.speakerId,
          speakerName: input.speakerName,
          text: payload,
          timestamp: input.timestamp,
        });
      }
      const flushed = this.#flush();
      this.reset();
      if (!flushed) {
        return { action: "cancel" };
      }
      return {
        action: "submit",
        prompt: flushed.prompt,
        displayCommand: flushed.displayCommand,
      };
    }

    const payload = cleanFragment(raw.slice(sliceStart));
    if (payload.length > 0) {
      this.#entries.push({
        speakerId: input.speakerId,
        speakerName: input.speakerName,
        text: payload,
        timestamp: input.timestamp,
      });
    }
    return { action: "append", transcript: this.#formatDisplay() };
  }

  #formatDisplay(): string {
    if (this.#entries.length === 0) return "";
    const uniqueSpeakers = new Set(this.#entries.map((e) => e.speakerName));
    if (uniqueSpeakers.size <= 1) {
      return this.#entries.map((e) => e.text).join(" ");
    }
    return this.#entries.map((e) => `[${e.speakerName}]: ${e.text}`).join(" ");
  }

  #flush(): { readonly prompt: string; readonly displayCommand: string } | null {
    if (this.#entries.length === 0) return null;
    const merged: UtteranceEntry[] = [];
    for (const entry of this.#entries) {
      const prev = merged[merged.length - 1];
      if (prev && prev.speakerId === entry.speakerId) {
        merged[merged.length - 1] = {
          ...prev,
          text: `${prev.text} ${entry.text}`.trim(),
        };
      } else {
        merged.push(entry);
      }
    }
    const prompt = merged.map((e) => `[${e.speakerName}]: ${e.text}`).join("\n");
    return {
      prompt,
      displayCommand: this.#formatDisplay(),
    };
  }
}
