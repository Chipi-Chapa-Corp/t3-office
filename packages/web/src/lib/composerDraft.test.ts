// @vitest-environment happy-dom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ComposerBar } from "../components/ComposerBar.tsx";
import { ComposerDraft } from "./composerDraft.ts";

afterEach(cleanup);

function openComposer(draft: ComposerDraft) {
  const parent = vi.fn();
  const onSend = vi.fn(() => true);
  const onChangeDraft = (text: string) => draft.setText(text);
  function Parent() {
    parent();
    return createElement(ComposerBar, {
      draft,
      attachments: [],
      recording: false,
      disabled: false,
      onChangeDraft,
      onChangeAttachments: () => {},
      onAttachBoard: null, onTypingPulse: () => {},
      onToggleVoice: () => {},
      onSend,
    });
  }
  render(createElement(Parent));
  return { parent, onSend, textarea: screen.getByRole<HTMLTextAreaElement>("textbox") };
}

it("types without re-rendering the component that owns the draft", async () => {
  const draft = new ComposerDraft();
  const { parent, onSend, textarea } = openComposer(draft);
  await userEvent.type(textarea, "hello");
  expect(textarea.value).toBe("hello");
  expect(parent).toHaveBeenCalledTimes(1);
  await userEvent.type(textarea, "{Enter}");
  expect(onSend).toHaveBeenCalledWith("hello", "auto", []);
  expect(textarea.value).toBe("");
});

it("shows dictated words after the typed text", async () => {
  const draft = new ComposerDraft();
  draft.setText("ship");
  draft.setTentativeVoice("it now");
  expect(openComposer(draft).textarea.value).toBe("ship it now");
});
