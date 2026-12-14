import { describe, expect, it } from "vitest";
import {
  type EditableLikeNode,
  type ShortcutKeyEventLike,
  getStandBoardKeyAction,
  hasShortcutModifier,
  isEditableElement,
  isEditableKeyboardEvent,
  shouldIgnoreGlobalVoiceShortcut,
  shouldIgnoreSceneKeyDown,
} from "./keyboardShortcuts.ts";

function makeEvent(overrides: Partial<ShortcutKeyEventLike> = {}): ShortcutKeyEventLike {
  return {
    target: { tagName: "DIV" },
    defaultPrevented: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    code: "ArrowLeft",
    key: "ArrowLeft",
    ...overrides,
  };
}

describe("keyboardShortcuts", () => {
  it("recognizes editable elements, text nodes inside inputs/contenteditable, and activeElement fallback", () => {
    expect(isEditableElement({ tagName: "TEXTAREA" })).toBe(true);
    expect(isEditableElement({ tagName: "input" })).toBe(true);
    expect(isEditableElement({ tagName: "SELECT" })).toBe(true);
    expect(isEditableElement({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(
      isEditableElement({
        nodeType: 3,
        parentElement: { tagName: "SPAN", isContentEditable: true },
      }),
    ).toBe(true);
    expect(
      isEditableElement({
        tagName: "SPAN",
        closest: (selector: string) => (selector.includes("contenteditable") ? {} : null),
      }),
    ).toBe(true);
    expect(isEditableElement({ tagName: "DIV" })).toBe(false);

    const activeTextarea: EditableLikeNode = { tagName: "TEXTAREA" };
    expect(
      isEditableKeyboardEvent(makeEvent({ target: { tagName: "BODY" } }), activeTextarea),
    ).toBe(true);
  });

  it("ignores Ctrl/Meta/Alt/Shift+Arrow combinations in OfficeScene3D while allowing plain movement and Shift compass", () => {
    expect(shouldIgnoreSceneKeyDown(makeEvent({ code: "ArrowLeft", key: "ArrowLeft" }))).toBe(false);
    expect(shouldIgnoreSceneKeyDown(makeEvent({ code: "KeyW", key: "w" }))).toBe(false);
    expect(
      shouldIgnoreSceneKeyDown(makeEvent({ code: "ShiftLeft", key: "Shift", shiftKey: true })),
    ).toBe(false);

    for (const arrow of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) {
      expect(
        shouldIgnoreSceneKeyDown(makeEvent({ code: arrow, key: arrow, ctrlKey: true })),
      ).toBe(true);
      expect(
        shouldIgnoreSceneKeyDown(
          makeEvent({ code: arrow, key: arrow, ctrlKey: true, shiftKey: true }),
        ),
      ).toBe(true);
      expect(
        shouldIgnoreSceneKeyDown(makeEvent({ code: arrow, key: arrow, shiftKey: true })),
      ).toBe(true);
      expect(
        shouldIgnoreSceneKeyDown(makeEvent({ code: arrow, key: arrow, metaKey: true })),
      ).toBe(true);
      expect(
        shouldIgnoreSceneKeyDown(makeEvent({ code: arrow, key: arrow, altKey: true })),
      ).toBe(true);
    }

    expect(shouldIgnoreSceneKeyDown(makeEvent({ code: "KeyA", key: "a", ctrlKey: true }))).toBe(
      true,
    );
    expect(shouldIgnoreSceneKeyDown(makeEvent({ code: "KeyF", key: "f", ctrlKey: true }))).toBe(
      true,
    );
    expect(shouldIgnoreSceneKeyDown(makeEvent({ code: "KeyE", key: "e", metaKey: true }))).toBe(
      true,
    );
    expect(
      shouldIgnoreSceneKeyDown(makeEvent({ code: "ArrowLeft", key: "ArrowLeft", defaultPrevented: true })),
    ).toBe(true);
    expect(
      shouldIgnoreSceneKeyDown(
        makeEvent({ target: { tagName: "BODY" }, code: "ArrowLeft", key: "ArrowLeft" }),
        { tagName: "TEXTAREA" },
      ),
    ).toBe(true);
  });

  it("does not steal Ctrl+V / Cmd+V or editable typing for the global voice toggle shortcut", () => {
    expect(
      shouldIgnoreGlobalVoiceShortcut(
        { ...makeEvent({ code: "KeyV", key: "v" }), repeat: false },
        false,
        null,
      ),
    ).toBe(false);
    expect(
      shouldIgnoreGlobalVoiceShortcut(
        { ...makeEvent({ code: "KeyV", key: "v", ctrlKey: true }), repeat: false },
        false,
        null,
      ),
    ).toBe(true);
    expect(
      shouldIgnoreGlobalVoiceShortcut(
        { ...makeEvent({ code: "KeyV", key: "v", metaKey: true }), repeat: false },
        false,
        null,
      ),
    ).toBe(true);
    expect(
      shouldIgnoreGlobalVoiceShortcut(
        { ...makeEvent({ code: "KeyV", key: "v", target: { tagName: "BODY" } }), repeat: false },
        false,
        { tagName: "TEXTAREA" },
      ),
    ).toBe(true);
  });

  it("lets editing and Ctrl/Shift arrow shortcuts pass through AgentStandBoard while preserving modal navigation", () => {
    expect(getStandBoardKeyAction(makeEvent({ key: "Escape", code: "Escape" }), true, null)).toBe(
      "escape",
    );
    expect(getStandBoardKeyAction(makeEvent({ key: "ArrowLeft", code: "ArrowLeft" }), true, null)).toBe(
      "prev_media",
    );
    expect(
      getStandBoardKeyAction(makeEvent({ key: "ArrowRight", code: "ArrowRight" }), true, null),
    ).toBe("next_media");
    expect(
      getStandBoardKeyAction(
        makeEvent({ key: "ArrowLeft", code: "ArrowLeft", ctrlKey: true, shiftKey: true }),
        true,
        null,
      ),
    ).toBe("pass");
    expect(
      getStandBoardKeyAction(
        makeEvent({ key: "ArrowLeft", code: "ArrowLeft", target: { tagName: "INPUT" } }),
        true,
        null,
      ),
    ).toBe("pass");
    expect(getStandBoardKeyAction(makeEvent({ key: "w", code: "KeyW" }), false, null)).toBe(
      "consume",
    );
    expect(hasShortcutModifier(makeEvent({ ctrlKey: true }))).toBe(true);
    expect(hasShortcutModifier(makeEvent())).toBe(false);
  });
});
