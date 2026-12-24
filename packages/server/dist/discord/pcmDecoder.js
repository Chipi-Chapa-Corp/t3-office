import { spawn } from "node:child_process";
import { buffer } from "node:stream/consumers";
export function spawnPcm48kStereoDecoder(inputFormat = []) {
    const decoder = spawn("ffmpeg", [
        "-hide_banner",
        "-loglevel",
        "error",
        "-probesize",
        "32768",
        "-analyzeduration",
        "0",
        ...inputFormat,
        "-i",
        "pipe:0",
        "-f",
        "s16le",
        "-ar",
        "48000",
        "-ac",
        "2",
        "pipe:1",
    ], { stdio: ["pipe", "pipe", "ignore"] });
    decoder.stdin.on("error", () => undefined);
    return decoder;
}
export async function decodeToPcm48kStereo(encoded) {
    const decoder = spawnPcm48kStereoDecoder();
    decoder.stdin.end(encoded);
    const failure = new Promise((_, reject) => decoder.once("error", reject));
    const pcm = await Promise.race([buffer(decoder.stdout), failure]);
    if (pcm.byteLength === 0)
        throw new Error("ffmpeg could not decode the synthesized speech");
    return pcm;
}
