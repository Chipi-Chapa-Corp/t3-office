import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startOfficeServer, type RunningOfficeServer } from "./index.ts";

const PIECE_BYTES = 4_410;

let directory: string;
let office: RunningOfficeServer;

function installSynthesizer(name: string, body: string): string {
  const file = path.join(directory, name);
  fs.writeFileSync(
    file,
    `#!${process.execPath}
const input = require("node:fs").readFileSync(0, "utf8");
const say = (value, bytes = ${PIECE_BYTES}) => process.stdout.write(Buffer.alloc(bytes, value));
${body}`,
    { mode: 0o755 },
  );
  return file;
}

function readAloud(text: string, signal?: AbortSignal): Promise<Response> {
  return fetch(`http://127.0.0.1:${office.port}/api/read-aloud`, {
    method: "POST",
    body: text,
    signal,
  });
}

async function spoken(response: Response): Promise<Buffer> {
  return Buffer.from(await response.arrayBuffer());
}

describe("read aloud", () => {
  beforeEach(async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "read-aloud-"));
    vi.stubEnv("PATH", directory);
    vi.stubEnv("PIPER_BIN", installSynthesizer("piper", "say(1);"));
    installSynthesizer("espeak-ng", "say(0, 44); say(2);");
    office = await startOfficeServer({ port: 0, demoMode: true });
  });

  afterEach(async () => {
    await office.close();
    vi.unstubAllEnvs();
    fs.rmSync(directory, { recursive: true });
  });

  it("speaks for an agent whose host has no voice of its own", async () => {
    expect(office.hosts.getHostSummaries().every((host) => !host.ttsAvailable)).toBe(true);
    const response = await readAloud("Готово.");
    expect(response.status).toBe(200);
    expect(await spoken(response)).toEqual(Buffer.alloc(PIECE_BYTES, 1));
  });

  it("sends the beginning while the rest is still being synthesized, and stops with the listener", async () => {
    const pidFile = path.join(directory, "pid");
    vi.stubEnv(
      "PIPER_BIN",
      installSynthesizer(
        "piper-endless",
        `require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
say(1); setInterval(() => say(1), 100);`,
      ),
    );
    const listener = new AbortController();
    const response = await readAloud("A long report.", listener.signal);
    const first = await response.body!.getReader().read();
    expect(first.value![0]).toBe(1);

    const pid = Number(fs.readFileSync(pidFile, "utf8"));
    expect(() => process.kill(pid, 0)).not.toThrow();
    listener.abort();
    await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow());
  });

  it.each([
    ["crashes", "process.exit(1);"],
    ["hangs", "setInterval(() => {}, 1000);"],
  ])("uses the backup voice when the main one %s", async (_, body) => {
    vi.stubEnv("PIPER_BIN", installSynthesizer("piper-broken", body));
    expect(await spoken(await readAloud("Done."))).toEqual(Buffer.alloc(PIECE_BYTES, 2));
  });

  it("still lets a slow main voice speak when the backup one is broken", async () => {
    vi.stubEnv("PIPER_BIN", installSynthesizer("piper-slow", "setTimeout(() => say(1), 3500);"));
    installSynthesizer("espeak-ng", "process.exit(1);");
    expect(await spoken(await readAloud("Done."))).toEqual(Buffer.alloc(PIECE_BYTES, 1));
  });

  it("explains itself when nothing can speak", async () => {
    vi.stubEnv("PIPER_BIN", path.join(directory, "missing"));
    fs.rmSync(path.join(directory, "espeak-ng"));
    const response = await readAloud("Done.");
    expect(response.status).toBe(503);
    expect(await response.text()).toContain("not working");
  });

  it("does not pass a cut-off speech for a finished one", async () => {
    vi.stubEnv("PIPER_BIN", installSynthesizer("piper-dying", "say(1); process.exitCode = 1;"));
    await expect(readAloud("Done.").then(spoken)).rejects.toThrow();
  });

  it("reads words only, one line at a time, and refuses a message without words", async () => {
    vi.stubEnv(
      "PIPER_BIN",
      installSynthesizer("piper-echo", "process.stdout.write(input);"),
    );
    const report = "## Done\n- **first** item\n- second\n\n|---|---|\n```ts\nconst x = 1;\n```";
    expect((await spoken(await readAloud(report))).toString()).toBe("Done\nfirst item\nsecond\n");
    expect((await readAloud("```ts\nconst x = 1;\n```")).status).toBe(422);
  });

  it("splits a very long sentence so that its first words are not delayed", async () => {
    vi.stubEnv("PIPER_BIN", installSynthesizer("piper-echo", "process.stdout.write(input);"));
    const sentence = `${"слово, ".repeat(100)}конец.`;
    const lines = (await spoken(await readAloud(sentence))).toString().trimEnd().split("\n");
    expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(241);
    expect(lines.map((line) => line.trim()).join(" ")).toBe(sentence);
  });
});
