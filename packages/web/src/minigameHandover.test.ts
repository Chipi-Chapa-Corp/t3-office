// @vitest-environment happy-dom
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createElement, type ComponentProps } from "react";
import { cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { OfficeScene3D } from "./components/OfficeScene3D.tsx";
import { App } from "./App.tsx";

type SceneProps = ComponentProps<typeof OfficeScene3D>;

const scenes = vi.hoisted(() => new Map<string, unknown>());
vi.mock("./components/OfficeScene3D.tsx", () => ({
  OfficeScene3D: (props: SceneProps) => {
    if (props.selfId) scenes.set(props.selfId, props);
    return null;
  },
}));

const WAIT = { timeout: 10_000 };
const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-minigames-"));
const staticDir = path.join(stateDir, "web");
let server: ChildProcess | null = null;

afterEach(() => {
  cleanup();
  server?.kill("SIGKILL");
  fs.rmSync(stateDir, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function startServer(port: number, buildId: string): Promise<void> {
  fs.mkdirSync(staticDir, { recursive: true });
  fs.writeFileSync(
    path.join(staticDir, "build-manifest.json"),
    JSON.stringify({ buildId, entryJs: `/assets/${buildId}.js`, earlyJs: `/assets/early-${buildId}.js`, cssFiles: [], startFiles: [] }),
  );
  const entry = path.resolve("packages/server/src/index.ts");
  const options = { port, host: "127.0.0.1", stateFile: path.join(stateDir, "hosts.json"), staticWebDir: staticDir };
  const started = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "-e",
      `const { startOfficeServer } = await import(${JSON.stringify(entry)});
      const office = await startOfficeServer(${JSON.stringify(options)});
      process.once("SIGTERM", () => {
        setTimeout(() => process.exit(0), 500);
        void office.close({ stayInVoiceChannel: true }).then(() => process.exit(0));
      });
      process.stdout.write("listening");`,
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  server = started;
  await new Promise<void>((resolve, reject) => {
    started.stdout.on("data", (chunk) => String(chunk).includes("listening") && resolve());
    started.once("exit", (code) => reject(new Error(`Office server exited with ${code}`)));
  });
}

async function stopServer(): Promise<void> {
  const stopping = server!;
  const exited = new Promise((resolve) => stopping.once("exit", resolve));
  stopping.kill("SIGTERM");
  await exited;
}

async function enterOffice(name: string) {
  localStorage.setItem("t3-office:external-id", name);
  localStorage.setItem("t3-office:display-name", name);
  const { container } = render(createElement(App));
  const id = `u:${name}`;
  await waitFor(() => expect(scenes.has(id)).toBe(true), WAIT);
  const view = within(container);
  const square = (label: string) => view.getByRole("button", { name: label });
  return {
    view,
    scene: () => scenes.get(id) as SceneProps,
    press: async (label: string) => {
      fireEvent.click(await view.findByRole("button", { name: label }, WAIT));
    },
    move: (from: string, to: string) => {
      fireEvent.click(square(from));
      fireEvent.click(square(to));
    },
    seesPieceMoved: (from: string, to: string) =>
      waitFor(() => {
        expect(square(from).querySelector("svg")).toBeNull();
        expect(square(to).querySelector("svg")).not.toBeNull();
      }, WAIT),
  };
}

it("keeps a match going while the server and the frontend are replaced", { timeout: 120_000 }, async () => {
  const port = await freePort();
  (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(`http://127.0.0.1:${port}/`);
  const applyUpdate = vi.fn();
  window.__T3_OFFICE_HOT__ = { applyUpdate } as unknown as Window["__T3_OFFICE_HOT__"];
  await startServer(port, "old");

  const white = await enterOffice("white");
  const black = await enterOffice("black");
  const { hallwayRect } = white.scene().layout;
  const spot = { x: hallwayRect.x + 200, y: hallwayRect.y + hallwayRect.h / 2 };
  white.scene().onPlaceFurniture("chess_table", spot.x, spot.y, 0);
  const [table] = await Promise.all(
    [white, black].map((player) =>
      waitFor(() => player.scene().furniture.find((item) => item.kind === "chess_table") ?? expect.fail(), WAIT),
    ),
  );

  for (const [slot, player] of [white, black].entries()) {
    player.scene().onSitSelf(table!.id, table!.x, table!.y, 0, slot);
    player.scene().onInteractFurniture(table!.id);
  }
  await black.view.findByRole("button", { name: "Play as White" }, WAIT);
  await white.press("Play as White");
  await waitFor(() => expect(black.view.queryByRole("button", { name: "Play as White" })).toBeNull(), WAIT);
  await black.press("Play as Black");
  await white.press("Start game");
  await waitFor(() => expect(black.view.queryByRole("button", { name: "Start game" })).toBeNull(), WAIT);
  white.move("a2", "a3");
  await black.seesPieceMoved("a2", "a3");

  await stopServer();
  black.move("a5", "a4");
  await startServer(port, "new");

  await white.seesPieceMoved("a5", "a4");
  white.move("b2", "b3");
  await black.seesPieceMoved("b2", "b3");
  for (const [slot, player] of [white, black].entries()) {
    const id = player.scene().selfId!;
    expect(player.scene().avatarStore.get(id)).toMatchObject({ sittingOnId: table!.id, seatSlot: slot });
  }

  const appliedBuilds = () => applyUpdate.mock.calls.map(([build]) => build.buildId);
  expect(appliedBuilds()).not.toContain("new");
  await white.press("Close");
  await waitFor(() => expect(appliedBuilds()).toContain("new"), { timeout: 20_000 });
});
