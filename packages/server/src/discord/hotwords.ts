import type { SpeechCustomWordEntry } from "@t3-office/t3-bridge";

export const VAKHTER_CUSTOM_WORDS: readonly SpeechCustomWordEntry[] = [
  { term: "вахтёр", aliases: ["вахтер", "вактер", "вактёр"] },
  { term: "офис", aliases: ["office"] },
  { term: "приём", aliases: ["прием"] },
  { term: "отбой", aliases: ["отмена", "стоп"] },
];

export function vakhterThreadTitle(ownerName: string): string {
  const clean = ownerName.trim() || "Офис";
  return `Вахтёр — ${clean}`;
}

export function isVakhterThreadTitle(title: string): boolean {
  const trimmed = title.trim();
  if (trimmed === "Вахтёр — Discord Call") return true;
  return /^вахт[её]р(?:\s*[—–-]\s*|\s*\()/i.test(trimmed);
}

const STRONG_WAKE_WORDS = new Set([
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
]);

const OFFICE_WAKE_WORDS = new Set(["офис", "office"]);

const WAKE_LEADING_FILLERS = new Set([
  "эй",
  "ей",
  "алло",
  "але",
  "ало",
  "слушай",
  "короче",
  "ну",
  "так",
  "да",
  "о",
  "а",
  "э",
  "эм",
  "блин",
  "бля",
  "блять",
  "блядь",
  "подожди",
  "кстати",
  "hey",
  "yo",
  "ok",
  "okay",
  "окей",
  "ладно",
]);

const SEND_WORDS = new Set(["прием"]);

const CANCEL_WORDS = new Set(["отбой", "отмена", "отмени", "забудь"]);

const BARGE_IN_CANCEL_WORDS = new Set([
  "отбой",
  "отмена",
  "отмени",
  "стоп",
  "хватит",
  "заткнись",
  "молчи",
  "тихо",
  "замолчи",
  "stop",
]);

const TRIVIAL_NOISE_WORDS = new Set([
  ...WAKE_LEADING_FILLERS,
  "угу",
  "ага",
  "нет",
  "не",
  "ну",
  "вот",
  "типа",
  "короче",
  "дело",
  "сука",
  "пиздец",
  "нахуй",
  "хуй",
  "хуйня",
  "ебать",
  "yes",
  "no",
  "yeah",
  "uh",
  "um",
  "hmm",
]);

export function isTrivialFillerPayload(text: string): boolean {
  const tokens = tokenizeSpans(text);
  if (tokens.length === 0) return true;
  if (tokens.length > 3) return false;
  return tokens.every((t) => TRIVIAL_NOISE_WORDS.has(t.normalized));
}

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

function isMultiWordWakeAt(tokens: readonly TokenSpan[], idx: number): boolean {
  const first = tokens[idx]?.normalized;
  const second = tokens[idx + 1]?.normalized;
  if (!first || !second) return false;
  if ((first === "в" || first === "во") && (second === "актер" || second === "актера" || second === "актеру")) {
    return true;
  }
  if (first === "вах" && (second === "тер" || second === "тера")) {
    return true;
  }
  return false;
}

function findWakeMatch(tokens: readonly TokenSpan[]): { readonly endTokenIdx: number; readonly endChar: number } | null {
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i]!;
    if (STRONG_WAKE_WORDS.has(tok.normalized)) {
      return { endTokenIdx: i, endChar: tok.end };
    }
    if (isMultiWordWakeAt(tokens, i)) {
      return { endTokenIdx: i + 1, endChar: tokens[i + 1]!.end };
    }
  }

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i]!;
    if (OFFICE_WAKE_WORDS.has(tok.normalized)) {
      let onlyFillersBefore = true;
      for (let j = 0; j < i; j += 1) {
        if (!WAKE_LEADING_FILLERS.has(tokens[j]!.normalized)) {
          onlyFillersBefore = false;
          break;
        }
      }
      if (onlyFillersBefore) {
        return { endTokenIdx: i, endChar: tok.end };
      }
    }
  }

  return null;
}

function isWakePrefixToken(tokens: readonly TokenSpan[]): number {
  if (tokens.length === 0) return 0;
  if (isMultiWordWakeAt(tokens, 0)) {
    return tokens[1]!.end;
  }
  const first = tokens[0]!.normalized;
  if (STRONG_WAKE_WORDS.has(first) || OFFICE_WAKE_WORDS.has(first)) {
    return tokens[0]!.end;
  }
  return 0;
}

export function isBargeInCancel(text: string): boolean {
  const tokens = tokenizeSpans(text);
  if (tokens.length === 0 || tokens.length > 4) return false;
  let start = 0;
  const wake = findWakeMatch(tokens);
  if (wake && wake.endTokenIdx <= 2) {
    start = wake.endTokenIdx + 1;
  }
  if (start >= tokens.length) return false;
  const rest = tokens.slice(start);
  if (rest.length === 0 || rest.length > 2) return false;
  return rest.every((t) => BARGE_IN_CANCEL_WORDS.has(t.normalized) || WAKE_LEADING_FILLERS.has(t.normalized)) &&
    rest.some((t) => BARGE_IN_CANCEL_WORDS.has(t.normalized));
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
      const wake = findWakeMatch(tokens);
      if (!wake) {
        return { action: "ignore" };
      }

      const afterWakeStart = wake.endChar;
      const sendAfterWakeIdx = tokens.findIndex(
        (t, idx) => idx > wake.endTokenIdx && SEND_WORDS.has(t.normalized),
      );
      const cancelAfterWakeIdx = tokens.findIndex(
        (t, idx) => idx > wake.endTokenIdx && CANCEL_WORDS.has(t.normalized),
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

    const sliceStart = isWakePrefixToken(tokens);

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
