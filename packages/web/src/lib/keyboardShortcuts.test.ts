import { describe, expect, it } from "vitest";
import {
  type EditableLikeNode,
  type EditableTextControlLike,
  type ShortcutKeyEventLike,
  applyEditableSelectionShortcut,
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

  it("handles Ctrl+A (including Cyrillic layout) and Ctrl+Shift+Arrows selection directly for Discord Activity iframes", () => {
    const createControl = (value: string, start: number, end = start) => {
      const state: {
        value: string;
        selectionStart: number;
        selectionEnd: number;
        selectionDirection: "forward" | "backward" | "none";
      } = {
        value,
        selectionStart: start,
        selectionEnd: end,
        selectionDirection: "none",
      };
      const el: EditableTextControlLike = {
        get value() {
          return state.value;
        },
        get selectionStart() {
          return state.selectionStart;
        },
        get selectionEnd() {
          return state.selectionEnd;
        },
        get selectionDirection() {
          return state.selectionDirection;
        },
        setSelectionRange(s, e, dir = "none") {
          state.selectionStart = s;
          state.selectionEnd = e;
          state.selectionDirection = dir;
        },
      };
      return { el, state };
    };

    const fire = (
      el: EditableTextControlLike,
      overrides: Partial<ShortcutKeyEventLike>,
    ): { handled: boolean; prevented: boolean } => {
      let prevented = false;
      const handled = applyEditableSelectionShortcut(el, {
        ...makeEvent(overrides),
        preventDefault: () => {
          prevented = true;
        },
      });
      return { handled, prevented };
    };

    const cyr = createControl("Привет мир как дела", 5);
    expect(fire(cyr.el, { ctrlKey: true, code: "KeyA", key: "ф" })).toEqual({
      handled: true,
      prevented: true,
    });
    expect(cyr.state.selectionStart).toBe(0);
    expect(cyr.state.selectionEnd).toBe(cyr.state.value.length);

    const words = createControl("Кнопки выделения текста", "Кнопки выделения текста".length);
    expect(fire(words.el, { ctrlKey: true, shiftKey: true, code: "ArrowLeft", key: "ArrowLeft" })).toEqual({
      handled: true,
      prevented: true,
    });
    expect(words.state.value.slice(words.state.selectionStart, words.state.selectionEnd)).toBe("текста");
    expect(words.state.selectionDirection).toBe("backward");

    expect(fire(words.el, { ctrlKey: true, shiftKey: true, code: "ArrowLeft", key: "ArrowLeft" })).toEqual({
      handled: true,
      prevented: true,
    });
    expect(words.state.value.slice(words.state.selectionStart, words.state.selectionEnd)).toBe(
      "выделения текста",
    );

    expect(fire(words.el, { ctrlKey: true, shiftKey: true, code: "ArrowRight", key: "ArrowRight" })).toEqual({
      handled: true,
      prevented: true,
    });
    expect(words.state.value.slice(words.state.selectionStart, words.state.selectionEnd)).toBe(" текста");

    const fromStart = createControl("hello world test", 0);
    expect(fire(fromStart.el, { ctrlKey: true, code: "ArrowRight", key: "ArrowRight" })).toEqual({
      handled: true,
      prevented: true,
    });
    expect(fromStart.state.selectionStart).toBe(5);
    expect(fromStart.state.selectionEnd).toBe(5);

    expect(fire(fromStart.el, { shiftKey: true, code: "ArrowRight", key: "ArrowRight" })).toEqual({
      handled: true,
      prevented: true,
    });
    expect(fromStart.state.selectionStart).toBe(5);
    expect(fromStart.state.selectionEnd).toBe(6);

    const multiline = createControl("first line\nsecond line", 14);
    expect(fire(multiline.el, { shiftKey: true, code: "Home", key: "Home" })).toEqual({
      handled: true,
      prevented: true,
    });
    expect(multiline.state.value.slice(multiline.state.selectionStart, multiline.state.selectionEnd)).toBe(
      "sec",
    );
  });
});
