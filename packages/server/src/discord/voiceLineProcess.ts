import { startVoiceLine } from "./voiceLine.ts";
import { VOICE_LINE_SOCKET_ENV } from "./voiceLineSocket.ts";

const line = await startVoiceLine({
  botToken: process.env.DISCORD_BOT_TOKEN!,
  socketPath: process.env[VOICE_LINE_SOCKET_ENV]!,
  onStopped: () => process.exit(0),
});

process.on("message", () => line.retire());
for (const event of ["SIGTERM", "SIGINT", "disconnect"]) process.once(event, () => void line.stop());
