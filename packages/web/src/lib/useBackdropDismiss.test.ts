// @vitest-environment happy-dom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentPanel } from "../components/AgentPanel.tsx";
import { markImageLoaded } from "../components/ChatMarkdown.tsx";
import { ChoiceDialog } from "../components/ChoiceDialog.tsx";
import { HostModal } from "../components/HostModal.tsx";

const noop = () => {};

function openChoiceDialog(onClose: () => void) {
  render(createElement(ChoiceDialog, { title: "Rides", icon: null, onClose, children: null }));
  return { backdrop: screen.getByRole("dialog"), content: screen.getByText("Rides") };
}

function openHostModal(onClose: () => void) {
  const { container } = render(createElement(HostModal, {
    defaultOwner: "Guest",
    selfId: null,
    publicOrigin: null,
    hosts: [],
    onClose,
    onStartMcpOAuth: noop,
    onRegisterPairing: noop,
    onRegisterDirect: noop,
    onToggleHost: noop,
    onRemoveHost: noop,
  }));
  return { backdrop: container.firstElementChild!, content: screen.getByText("Connect T3 Code") };
}

function openImageLightbox(onClose: () => void) {
  const url = "/render.png";
  markImageLoaded(url);
  render(createElement(AgentPanel, {
    activeZone: {
      id: "desk",
      kind: "main_desk",
      rect: { x: 0, y: 0, w: 1, h: 1 },
      roomId: null,
      hostId: null,
      threadId: null,
      targetThreadId: null,
      subagentId: null,
      label: "Desk",
      subtitle: null,
      status: null,
      writable: true,
      accentColor: "#fff",
      provider: null,
      agentSeat: null,
    },
    occupantCount: 1,
    roomPrivate: false,
    messages: [{
      id: "message",
      role: "assistant",
      author: null,
      text: "",
      createdAt: "2026-01-01T00:00:00.000Z",
      attachments: [{ id: "render", name: "Render", mimeType: "image/png", url, kind: "image" }],
      toolName: null,
      status: null,
    }],
    activity: [],
    threadStatus: null,
    loadingMessages: false,
    isRoomOwner: false,
    roomUnlocked: true,
    roomOffline: false,
    roomOwnerName: "",
    userColorByName: new Map(),
    onReadAloud: noop,
    onSettleRoom: noop,
    onToggleRoomLock: noop,
    children: null,
  }));
  fireEvent.click(screen.getByTitle("Render"));
  const backdrop = screen.getByRole<HTMLDialogElement>("dialog");
  backdrop.addEventListener("close", onClose);
  return { backdrop, content: screen.getByText("Render") };
}

describe.each([
  ["choice dialog", openChoiceDialog],
  ["host modal", openHostModal],
  ["image lightbox", openImageLightbox],
])("%s", (_name, open) => {
  const onClose = vi.fn();
  let backdrop: Element;
  let content: Element;

  beforeEach(() => {
    onClose.mockClear();
    ({ backdrop, content } = open(onClose));
  });
  afterEach(cleanup);

  const press = (target: Element) => ({ keys: "[MouseLeft>]", target });
  const release = (target: Element) => ({ keys: "[/MouseLeft]", target });

  it("stays open when a press inside is released on the backdrop", async () => {
    await userEvent.pointer([press(content), { target: backdrop }, release(backdrop)]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays open when a press on the backdrop is released inside", async () => {
    await userEvent.pointer([press(backdrop), { target: content }, release(content)]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays open on a click inside", async () => {
    await userEvent.click(content);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on a backdrop click, also right after a drag", async () => {
    await userEvent.pointer([press(content), { target: backdrop }, release(backdrop)]);
    await userEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes from its close button", async () => {
    await userEvent.click(screen.getByRole("button", { name: /^Close/ }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
