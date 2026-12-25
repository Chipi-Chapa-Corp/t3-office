import fs from "node:fs";
import path from "node:path";

export const PIECE_BYTES = 4_408;

export function installFakeCommand(directory: string, name: string, body: string): string {
  const file = path.join(directory, name);
  fs.writeFileSync(file, `#!${process.execPath}\n${body}`, { mode: 0o755 });
  return file;
}

export function installFakeOfficeVoice(directory: string, name: string, onRequest: string): string {
  return installFakeCommand(
    directory,
    name,
    `
const frame = (id, sound) => {
  const header = Buffer.alloc(8);
  header.writeUInt32LE(id, 0);
  header.writeUInt32LE(sound.length, 4);
  process.stdout.write(Buffer.concat([header, sound]));
};
const say = (id, value) => frame(id, Buffer.alloc(${PIECE_BYTES}, value));
const finish = (id) => frame(id, Buffer.alloc(0));
const log = (line) => require("node:fs").appendFileSync(${JSON.stringify(path.join(directory, "log"))}, line + "\\n");
log("start " + process.pid);
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const [id, text] = line.split("\\t");
  if (text === undefined) return log("cancel " + id);
  ${onRequest}
});`,
  );
}

export function readVoiceLog(directory: string): string[] {
  return fs.readFileSync(path.join(directory, "log"), "utf8").trim().split("\n");
}
