import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { WorldBubblesOverlay } from "./WorldBubblesOverlay.tsx";

it("leaves my draft in the editor and shows one live bubble per other avatar", () => {
  const draft = (channelKey: string, authorId: string, text: string) => ({
    channelKey,
    authorId,
    authorName: authorId,
    text,
    recording: false,
    tentativeVoice: "",
    updatedAt: 0,
  });
  const html = renderToStaticMarkup(createElement(WorldBubblesOverlay, {
    selfId: "me",
    avatars: [{ id: "me" }, { id: "peer" }],
    draftsByChannel: {
      local: draft("local", "me", "my draft"),
      remote: draft("remote", "peer", "their draft"),
      previous: draft("previous", "peer", "another channel"),
    },
    bubbleAnchorElsRef: { current: new Map() },
    activeZone: null,
    activeRoom: null,
    activeMessages: [],
    activeActivity: [],
    activeThreadStatus: null,
    loadingActiveMessages: false,
    isActiveRoomOwner: false,
    activeRoomUnlocked: false,
    activeRoomOffline: false,
    expandedChatOpen: false,
    onExpandChat: () => {},
  }));
  expect(html).not.toContain("my draft");
  expect(html).toContain("their draft");
  expect(html).not.toContain("another channel");
});
