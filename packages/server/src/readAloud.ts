import type { IncomingMessage, ServerResponse } from "node:http";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { cleanTextForSpeech } from "./discord/audioPcm.ts";
import { streamSpeechLocally } from "./discord/localTts.ts";
import { readRequestBody } from "./requestBody.ts";

const MAX_TEXT_BYTES = 128 * 1024;

function speechLines(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?(?:```|$)/g, "\n")
    .split(/\n+/)
    .map(cleanTextForSpeech)
    .filter((line) => /[\p{L}\p{N}]/u.test(line))
    .join("\n");
}

export async function handleReadAloud(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const fail = (status: number, message: string) => {
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(message);
  };

  const markdown = await readRequestBody(req, MAX_TEXT_BYTES);
  if (markdown === null) return fail(413, "This message is too long to read aloud.");
  const text = speechLines(markdown);
  if (text.length === 0) return fail(422, "This message has no words to read aloud.");

  const listenerLeft = new AbortController();
  res.on("close", () => listenerLeft.abort());
  let speech: Readable;
  try {
    speech = await streamSpeechLocally(text, listenerLeft.signal);
  } catch (err) {
    if (listenerLeft.signal.aborted) return;
    process.stderr.write(`[t3-office:tts] Read aloud failed: ${String(err)}\n`);
    return fail(503, "Speech synthesis is not working on the office server.");
  }

  res.writeHead(200, {
    "Content-Type": "application/octet-stream",
    "Cache-Control": "no-store, no-transform",
  });
  try {
    await pipeline(speech, res);
  } catch (err) {
    if (!listenerLeft.signal.aborted) {
      process.stderr.write(`[t3-office:tts] Read aloud was cut off: ${String(err)}\n`);
    }
  }
}
