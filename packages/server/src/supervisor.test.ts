import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, type TestContext } from "vitest";

const sourceDir = path.dirname(fileURLToPath(import.meta.url));

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

interface Office {
  readonly process: ChildProcess;
  version(): Promise<string>;
  addRelease(name: string, afterStart?: string, beforeReady?: string): void;
  request(name: string): void;
  result(): string;
}

async function startOffice({ expect, onTestFinished }: TestContext): Promise<Office> {
  const releasesDir = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-releases-"));
  const port = await freePort();
  const handover = path.join(sourceDir, "handover.ts");

  const addRelease = (name: string, afterStart = "", beforeReady = "") => {
    const dir = path.join(releasesDir, name, "packages/server/dist");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ type: "module" }));
    fs.writeFileSync(
      path.join(dir, "index.js"),
      `import http from "node:http";
      import { announceStarted, waitForPreviousVersion } from ${JSON.stringify(handover)};
      ${beforeReady}
      await waitForPreviousVersion();
      const server = http.createServer((_req, res) => res.end("${name}"));
      server.listen(${port}, "0.0.0.0", () => {
        announceStarted(() => {
          server.close();
          setTimeout(() => process.exit(0), 100);
        });
        ${afterStart}
      });
      process.on("SIGTERM", () => process.exit(0));`,
    );
  };

  addRelease("v1");
  fs.writeFileSync(path.join(releasesDir, "current"), "v1\n");
  const supervisor = spawn(process.execPath, [path.join(sourceDir, "supervisor.ts")], {
    env: { ...process.env, PORT: String(port), T3_OFFICE_RELEASES_DIR: releasesDir },
    stdio: "ignore",
  });
  onTestFinished(() => {
    supervisor.kill("SIGTERM");
    fs.rmSync(releasesDir, { recursive: true, force: true });
  });

  const office: Office = {
    process: supervisor,
    version: async () => (await fetch(`http://127.0.0.1:${port}/`)).text(),
    addRelease,
    request: (name) => {
      fs.writeFileSync(path.join(releasesDir, "next.tmp"), name);
      fs.renameSync(path.join(releasesDir, "next.tmp"), path.join(releasesDir, "next"));
    },
    result: () => {
      const file = path.join(releasesDir, "result");
      return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    },
  };
  await expect.poll(() => office.version().catch(() => ""), { timeout: 10_000 }).toBe("v1");
  return office;
}

describe.concurrent("supervisor", { timeout: 40_000 }, () => {
  it("hands the port over to the next version and keeps it after probation", async (context) => {
    const { expect } = context;
    const office = await startOffice(context);
    office.addRelease("v2");
    office.request("v2");
    await expect.poll(office.result, { timeout: 10_000 }).toBe("live v2");
    expect(await office.version()).toBe("v2");
    await expect.poll(office.result, { timeout: 20_000 }).toBe("ok v2");
    expect(await office.version()).toBe("v2");
  });

  it("keeps serving the running version when the next one cannot boot", async (context) => {
    const { expect } = context;
    const office = await startOffice(context);
    office.addRelease("broken", "", "process.exit(1);");
    office.request("broken");
    await expect.poll(office.result, { timeout: 10_000 }).toBe("failed broken");
    expect(await office.version()).toBe("v1");
  });

  it("brings the previous version back when the next one dies after the switch", async (context) => {
    const { expect } = context;
    const office = await startOffice(context);
    office.addRelease("fragile", "setTimeout(() => process.exit(1), 300);");
    office.request("fragile");
    await expect.poll(office.result, { timeout: 20_000 }).toBe("failed fragile");
    expect(await office.version()).toBe("v1");

    office.addRelease("v3");
    office.request("v3");
    await expect.poll(office.result, { timeout: 10_000 }).toBe("live v3");
    expect(await office.version()).toBe("v3");
  });

  it("brings the previous version back when the next one lives on but answers nothing", async (context) => {
    const { expect } = context;
    const office = await startOffice(context);
    office.addRelease("frozen", "setTimeout(() => { while (true); }, 300);");
    office.request("frozen");
    await expect.poll(office.result, { timeout: 25_000 }).toBe("failed frozen");
    expect(await office.version()).toBe("v1");
  });

  it("stops together with the server on SIGTERM", async (context) => {
    const { expect } = context;
    const office = await startOffice(context);
    const exited = new Promise((resolve) => office.process.once("exit", resolve));
    office.process.kill("SIGTERM");
    expect(await exited).toBe(0);
    await expect(office.version()).rejects.toThrow();
  });
});
