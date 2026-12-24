import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { AgentSpeaker } from "@t3-office/protocol";
import { WorldBubblesOverlay } from "./WorldBubblesOverlay.tsx";

const render = (speaker: AgentSpeaker | null) =>
  renderToStaticMarkup(createElement(WorldBubblesOverlay, {
    bubbleAnchorElsRef: { current: new Map() },
    activeZone: {
      id: "desk:h1:t1",
      kind: "main_desk",
      label: "Main Agent",
      subtitle: "codex",
      rect: { x: 0, y: 0, w: 40, h: 40 },
      hostId: "h1",
      threadId: "t1",
      targetThreadId: "t1",
      subagentId: null,
      roomId: "room:h1:t1",
      writable: true,
      accentColor: "#38bdf8",
      status: "idle",
      provider: "codex",
      agentSeat: null,
    },
    activeRoom: null,
    activeMessages: [],
    activeActivity: [],
    activeThreadStatus: "idle",
    loadingActiveMessages: false,
    isActiveRoomOwner: true,
    activeRoomUnlocked: false,
    activeRoomOffline: false,
    expandedChatOpen: false,
    onExpandChat: () => {},
    speaker,
    robotAskCard: null,
    onVisitSpeaker: () => {},
  }));

it("renders only the active agent zone bubble without floating peer draft bubbles", () => {
  const html = render(null);
  expect(html).toContain("Main Agent");
  expect(html).not.toContain("comic-speech-bubble");
});

it("marks the agent who is speaking in the call", () => {
  const elsewhere = render({ name: "Migration", zoneId: "desk:h1:t2" });
  expect(elsewhere).toContain("Teleport to Migration");

  const here = render({ name: "Main Agent", zoneId: "desk:h1:t1" });
  expect(here).toContain("comic-voice-wave");
  expect(here).not.toContain("comic-speech-bubble");
});
