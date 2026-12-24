import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { distOf, readRelease, releasesDir, writeAtomically } from "../releases.js";
import { startVoiceLine } from "./voiceLine.js";
import { VOICE_LINE_SOCKET_ENV } from "./voiceLineSocket.js";
const codeOf = (dist) => ["discord/voiceLine.js", "discord/voiceLineProcess.js", "../package.json"]
    .map((file) => fs.readFileSync(path.join(dist, file), "utf8"))
    .join("");
const ownDist = fileURLToPath(new URL("..", import.meta.url));
const ownCode = codeOf(ownDist);
writeAtomically("voice-line", path.relative(releasesDir, ownDist).split(path.sep)[0]);
const line = await startVoiceLine({
    botToken: process.env.DISCORD_BOT_TOKEN,
    socketPath: process.env[VOICE_LINE_SOCKET_ENV],
    onStopped: () => process.exit(0),
});
const retireWhenOutdated = () => {
    if (codeOf(distOf(readRelease("current"))) !== ownCode)
        line.retire();
};
fs.watch(releasesDir, (_event, filename) => {
    if (filename === "current")
        retireWhenOutdated();
});
retireWhenOutdated();
for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => void line.stop());
