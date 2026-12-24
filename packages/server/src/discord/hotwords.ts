
export function vakhterThreadTitle(ownerName: string): string {
  const clean = ownerName.trim() || "Офис";
  return `Вахтёр — ${clean}`;
}

export function isVakhterThreadTitle(title: string): boolean {
  const trimmed = title.trim();
  if (trimmed === "Вахтёр — Discord Call") return true;
  return /^вахт[её]р(?:\s*[—–-]\s*|\s*\()/i.test(trimmed);
}

const WAKE_WORDS = new Set([
  "вахтер",
  "вактер",
  "бахтер",
  "фактер",
  "воктер",
  "вахтур",
  "вахтар",
  "офис",
  "office",
]);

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

const WAKE_STEM = "вахтер";

const CALL_FILLERS = new Set([
  "а",
  "э",
  "эй",
  "ей",
  "ау",
  "алло",
  "але",
  "ало",
  "hello",
  "alo",
  "слышишь",
  "ты",
  "тут",
]);

const STT_HALLUCINATIONS = new Set([
  "you",
  "thank you",
  "thanks for watching",
  "продолжение следует",
]);

const UNFINISHED_ENDINGS = new Set([
  "а",
  "и",
  "но",
  "или",
  "что",
  "чтобы",
  "потом",
  "если",
  "когда",
  "потому",
  "также",
  "еще",
  "первых",
  "вторых",
  "третьих",
]);

const MIN_ECHO_WORDS = 3;

const SEND_WORDS = new Set(["прием"]);

const CANCEL_WORDS = new Set(["отбой", "отмена", "отмени", "забудь"]);

const BARGE_IN_CANCEL_WORDS = new Set([
  "отбой",
  "отмена",
  "отмени",
  "стоп",
  "хватит",
  "заткнись",
  "завались",
  "молчи",
  "тихо",
  "замолчи",
  "выруби",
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

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next.push(
        Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)),
      );
    }
    row = next;
  }
  return row[b.length]!;
}

function isMultiWordWakeAt(tokens: readonly TokenSpan[], idx: number): boolean {
  const first = tokens[idx]?.normalized;
  const second = tokens[idx + 1]?.normalized;
  if (!first || !second) return false;
  if ((first === "в" || first === "во") && second === "актер") {
    return true;
  }
  if (first === "вах" && second === "тер") {
    return true;
  }
  return false;
}

function startsAddress(raw: string, tokens: readonly TokenSpan[], idx: number): boolean {
  return (
    tokens.slice(0, idx).every((token) => WAKE_LEADING_FILLERS.has(token.normalized)) ||
    /[.!?…]\s*$/.test(raw.slice(0, tokens[idx]!.start)) ||
    WAKE_WORDS.has(tokens[idx + 1]?.normalized ?? "")
  );
}

function findWakeMatch(
  raw: string,
  tokens: readonly TokenSpan[],
): { readonly endTokenIdx: number; readonly endChar: number } | null {
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i]!;
    if (WAKE_WORDS.has(tok.normalized) && startsAddress(raw, tokens, i)) {
      return { endTokenIdx: i, endChar: tok.end };
    }
    if (isMultiWordWakeAt(tokens, i) && startsAddress(raw, tokens, i)) {
      return { endTokenIdx: i + 1, endChar: tokens[i + 1]!.end };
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
  if (WAKE_WORDS.has(first)) {
    return tokens[0]!.end;
  }
  return 0;
}

export function hasWakeHotword(text: string): boolean {
  return findWakeMatch(text, tokenizeSpans(text)) !== null;
}

export function isBargeInCancel(text: string): boolean {
  const tokens = tokenizeSpans(text);
  if (tokens.length === 0 || tokens.length > 4) return false;
  let start = 0;
  const wake = findWakeMatch(text, tokens);
  if (wake && wake.endTokenIdx <= 2) {
    start = wake.endTokenIdx + 1;
  }
  if (start >= tokens.length) return false;
  const rest = tokens.slice(start);
  if (rest.length === 0 || rest.length > 2) return false;
  return rest.every((t) => BARGE_IN_CANCEL_WORDS.has(t.normalized) || WAKE_LEADING_FILLERS.has(t.normalized)) &&
    rest.some((t) => BARGE_IN_CANCEL_WORDS.has(t.normalized));
}

function soundsLikeWakeWord(normalized: string): boolean {
  return (
    WAKE_WORDS.has(normalized) ||
    editDistance(normalized, WAKE_STEM) <= 2 ||
    editDistance(normalized, "офис") <= 1
  );
}

export function mentionsWakeLikeWord(text: string): boolean {
  return tokenizeSpans(text).some((token) => soundsLikeWakeWord(token.normalized));
}

export function hideOrdinaryWords(text: string): string {
  return text.replace(/[\p{L}\p{N}]+/gu, (word) => {
    const normalized = normalizeToken(word);
    const isControlWord =
      soundsLikeWakeWord(normalized) ||
      [CALL_FILLERS, UNFINISHED_ENDINGS, SEND_WORDS, CANCEL_WORDS].some((words) =>
        words.has(normalized),
      );
    return isControlWord ? word : "слово";
  });
}

function normalizeText(text: string): string {
  return tokenizeSpans(text)
    .map((token) => token.normalized)
    .join(" ");
}

export function isSttHallucination(text: string): boolean {
  return STT_HALLUCINATIONS.has(normalizeText(text));
}

export function isEchoOf(text: string, spoken: string): boolean {
  const heard = normalizeText(text);
  return heard.split(" ").length >= MIN_ECHO_WORDS && ` ${normalizeText(spoken)} `.includes(` ${heard} `);
}

export function soundsUnfinished(text: string): boolean {
  const last = tokenizeSpans(text.replaceAll("-", " ")).at(-1);
  return /[,:;—–-]\s*$|(\.\.\.|…)\s*$/.test(text) || (last !== undefined && UNFINISHED_ENDINGS.has(last.normalized));
}

function cleanFragment(raw: string): string {
  return raw
    .replace(/^[\s,.;:!?—–-]+/, "")
    .replace(/[\s,.;:!?—–-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function findCommandEnding(text: string): "send" | "cancel" | null {
  const ending = tokenizeSpans(text).find(
    ({ normalized }) => SEND_WORDS.has(normalized) || CANCEL_WORDS.has(normalized),
  );
  if (!ending) return null;
  return CANCEL_WORDS.has(ending.normalized) ? "cancel" : "send";
}

function extractPayload(command: string, endsWithSendWord: boolean): string {
  const tokens = tokenizeSpans(command);
  const start = findWakeMatch(command, tokens)?.endChar ?? 0;
  const sendWord = tokens.findLast(({ normalized }) => SEND_WORDS.has(normalized));
  return cleanFragment(command.slice(start, endsWithSendWord ? sendWord?.start : undefined));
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
  | { readonly action: "recall" }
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
    readonly wholeCommand?: string | null;
    readonly timestamp: number;
  }): HotwordTransition {
    const raw = input.text.trim();
    if (raw.length === 0) return { action: "ignore" };
    const tokens = tokenizeSpans(raw);
    if (tokens.length === 0) return { action: "ignore" };

    if (!this.#listening) {
      const wake = findWakeMatch(raw, tokens);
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

      const isOnlyCalling = tokens
        .slice(wake.endTokenIdx + 1)
        .every((t) => WAKE_WORDS.has(t.normalized) || CALL_FILLERS.has(t.normalized));
      const payload = isOnlyCalling ? "" : cleanFragment(raw.slice(afterWakeStart));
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

    const ending = findCommandEnding(raw);
    const sendIdx = tokens.findIndex((t) => SEND_WORDS.has(t.normalized));

    if (ending === "cancel") {
      this.reset();
      return { action: "cancel" };
    }

    if (
      tokens.some((t) => WAKE_WORDS.has(t.normalized)) &&
      tokens.every((t) => WAKE_WORDS.has(t.normalized) || CALL_FILLERS.has(t.normalized))
    ) {
      return { action: "recall" };
    }

    if (input.wholeCommand) this.#entries.length = 0;
    const payload = input.wholeCommand
      ? extractPayload(input.wholeCommand, ending === "send")
      : cleanFragment(raw.slice(isWakePrefixToken(tokens), tokens[sendIdx]?.start));

    if (ending === "send") {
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
