import { once } from "node:events";
import { addAbortSignal } from "node:stream";
export async function started(speech, signal) {
    speech.on("error", () => undefined);
    addAbortSignal(signal, speech);
    await once(speech, "readable");
    return speech;
}
