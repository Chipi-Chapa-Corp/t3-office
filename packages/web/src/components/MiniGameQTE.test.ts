import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { OfficeSoundEngine } from "../lib/soundEngine.ts";
import { MiniGameQTE } from "./MiniGameQTE.tsx";

it.each([
  ["chess_table", ["Play as White", "Play as Black"]],
  ["ping_pong", ["Take Near side", "Take Far side"]],
  ["meeting_table", ["Take Seat 1", "Take Seat 2", "Take Seat 3"]],
  ["sofa", ["Take Seat 1", "Take Seat 2", "Take Seat 3"]],
] as const)("offers a separate action for every empty seat at %s", (kind, actions) => {
  const html = renderToStaticMarkup(createElement(MiniGameQTE, {
    game: { kind, playerName: "Rowan", opponents: [], furnitureId: "table" },
    selfId: "rowan",
    soundEngine: new OfficeSoundEngine(),
    onFinish: () => {},
    onClose: () => {},
  }));
  const buttons = Array.from(html.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs), ([, body]) =>
    body!.replace(/<[^>]*>/g, "").trim(),
  );
  for (const action of actions) expect(buttons).toContain(action);
  expect(buttons.filter((label) => label === "Add bot")).toHaveLength(actions.length);
  expect(buttons).not.toContain("Start game");
});
