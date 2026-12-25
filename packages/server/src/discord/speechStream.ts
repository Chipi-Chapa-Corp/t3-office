import { once } from "node:events";
import { addAbortSignal, type Readable } from "node:stream";

export async function started(speech: Readable, signal: AbortSignal): Promise<Readable> {
  speech.on("error", () => undefined);
  addAbortSignal(signal, speech);
  await once(speech, "readable");
  return speech;
}
