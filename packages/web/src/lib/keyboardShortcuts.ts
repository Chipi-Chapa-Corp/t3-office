export interface EditableLikeNode {
  readonly nodeType?: number;
  readonly tagName?: string;
  readonly isContentEditable?: boolean;
  readonly parentElement?: EditableLikeNode | null;
  readonly closest?: (selector: string) => unknown;
}

export interface ShortcutKeyEventLike {
  readonly target: EventTarget | EditableLikeNode | null;
  readonly defaultPrevented: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly code: string;
  readonly key: string;
}

const ARROW_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

function asEditableNode(value: EventTarget | EditableLikeNode | null): EditableLikeNode | null {
  if (!value || typeof value !== "object") return null;
  return value as EditableLikeNode;
}

export function isEditableElement(target: EventTarget | EditableLikeNode | null): boolean {
  const node = asEditableNode(target);
  if (!node) return false;
  const element =
    typeof node.tagName === "string"
      ? node
      : node.parentElement && typeof node.parentElement.tagName === "string"
        ? node.parentElement
        : null;
  if (!element || typeof element.tagName !== "string") return false;
  const tag = element.tagName.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (element.isContentEditable === true) return true;
  if (typeof element.closest === "function") {
    return (
      element.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']") !==
      null
    );
  }
  return false;
}

const isDeskOpen = (): boolean => typeof document !== "undefined" && document.querySelector("[data-takes-all-keys]") !== null;

export function isEditableKeyboardEvent(
  event: Pick<ShortcutKeyEventLike, "target">,
  activeElement: EventTarget | EditableLikeNode | null = typeof document !== "undefined"
    ? document.activeElement
    : null,
): boolean {
  return isEditableElement(event.target) || isEditableElement(activeElement) || isDeskOpen();
}

export function hasShortcutModifier(
  event: Pick<ShortcutKeyEventLike, "ctrlKey" | "metaKey" | "altKey">,
): boolean {
  return event.ctrlKey || event.metaKey || event.altKey;
}

export function isArrowKey(event: Pick<ShortcutKeyEventLike, "code" | "key">): boolean {
  return ARROW_KEYS.has(event.code) || ARROW_KEYS.has(event.key);
}

export function shouldIgnoreSceneKeyDown(
  event: ShortcutKeyEventLike,
  activeElement: EventTarget | EditableLikeNode | null = typeof document !== "undefined"
    ? document.activeElement
    : null,
): boolean {
  if (event.defaultPrevented) return true;
  if (isEditableKeyboardEvent(event, activeElement)) return true;
  if (hasShortcutModifier(event)) return true;
  if (event.shiftKey && isArrowKey(event)) return true;
  return false;
}

export function shouldIgnoreGlobalVoiceShortcut(
  event: Pick<
    ShortcutKeyEventLike,
    "target" | "defaultPrevented" | "ctrlKey" | "metaKey" | "altKey" | "code"
  > & { readonly repeat: boolean },
  disabled: boolean,
  activeElement: EventTarget | EditableLikeNode | null = typeof document !== "undefined"
    ? document.activeElement
    : null,
): boolean {
  return (
    disabled ||
    event.repeat ||
    event.defaultPrevented ||
    event.code !== "KeyV" ||
    hasShortcutModifier(event) ||
    isEditableKeyboardEvent(event, activeElement)
  );
}

export function shouldIgnoreGlobalVakhterShortcut(
  event: Pick<
    ShortcutKeyEventLike,
    "target" | "defaultPrevented" | "ctrlKey" | "metaKey" | "altKey" | "code"
  > & { readonly repeat: boolean },
  disabled: boolean,
  activeElement: EventTarget | EditableLikeNode | null = typeof document !== "undefined"
    ? document.activeElement
    : null,
): boolean {
  return (
    disabled ||
    event.repeat ||
    event.defaultPrevented ||
    event.code !== "KeyG" ||
    hasShortcutModifier(event) ||
    isEditableKeyboardEvent(event, activeElement)
  );
}

export function getStandBoardKeyAction(
  event: ShortcutKeyEventLike,
  canStepMedia: boolean,
  activeElement: EventTarget | EditableLikeNode | null = typeof document !== "undefined"
    ? document.activeElement
    : null,
): "escape" | "prev_media" | "next_media" | "consume" | "pass" {
  if (event.key === "Escape") return "escape";
  if (
    event.defaultPrevented ||
    isEditableKeyboardEvent(event, activeElement) ||
    hasShortcutModifier(event) ||
    event.shiftKey
  ) {
    return "pass";
  }
  if (canStepMedia && event.key === "ArrowLeft") return "prev_media";
  if (canStepMedia && event.key === "ArrowRight") return "next_media";
  return "consume";
}

export interface EditableTextControlLike {
  readonly value: string;
  readonly selectionStart: number | null;
  readonly selectionEnd: number | null;
  readonly selectionDirection?: "forward" | "backward" | "none" | null;
  setSelectionRange(
    start: number,
    end: number,
    direction?: "forward" | "backward" | "none",
  ): void;
}

const SELECTABLE_INPUT_TYPES = new Set(["", "text", "search", "url", "password", "email", "tel"]);
const WORD_CHAR_RE = /[\p{L}\p{N}_]/u;
const SPACE_CHAR_RE = /\s/u;

export function isSelectableTextControl(target: EventTarget | null): target is HTMLTextAreaElement | HTMLInputElement {
  if (typeof HTMLTextAreaElement !== "undefined" && target instanceof HTMLTextAreaElement) {
    return true;
  }
  if (typeof HTMLInputElement !== "undefined" && target instanceof HTMLInputElement) {
    return SELECTABLE_INPUT_TYPES.has((target.type || "").toLowerCase());
  }
  return false;
}

export function findPrevWordBoundary(value: string, pos: number): number {
  let i = Math.max(0, Math.min(value.length, pos));
  while (i > 0 && SPACE_CHAR_RE.test(value[i - 1]!)) {
    i -= 1;
  }
  if (i === 0) return 0;
  const isWord = WORD_CHAR_RE.test(value[i - 1]!);
  while (i > 0 && !SPACE_CHAR_RE.test(value[i - 1]!) && WORD_CHAR_RE.test(value[i - 1]!) === isWord) {
    i -= 1;
  }
  return i;
}

export function findNextWordBoundary(value: string, pos: number): number {
  const len = value.length;
  let i = Math.max(0, Math.min(len, pos));
  while (i < len && SPACE_CHAR_RE.test(value[i]!)) {
    i += 1;
  }
  if (i >= len) return len;
  const isWord = WORD_CHAR_RE.test(value[i]!);
  while (i < len && !SPACE_CHAR_RE.test(value[i]!) && WORD_CHAR_RE.test(value[i]!) === isWord) {
    i += 1;
  }
  return i;
}

function setRangeWithAnchor(
  el: EditableTextControlLike,
  anchor: number,
  focus: number,
  extendSelection: boolean,
): void {
  if (!extendSelection) {
    el.setSelectionRange(focus, focus, "none");
    return;
  }
  if (focus < anchor) {
    el.setSelectionRange(focus, anchor, "backward");
  } else {
    el.setSelectionRange(anchor, focus, "forward");
  }
}

export function applyEditableSelectionShortcut(
  el: EditableTextControlLike,
  event: Pick<
    ShortcutKeyEventLike,
    "defaultPrevented" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "code" | "key"
  > & { preventDefault(): void },
): boolean {
  if (event.defaultPrevented) return false;
  const value = el.value;
  const start = el.selectionStart ?? value.length;
  const end = el.selectionEnd ?? value.length;
  const backward = el.selectionDirection === "backward";
  const anchor = backward ? end : start;
  const focus = backward ? start : end;

  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.code === "KeyA") {
    event.preventDefault();
    el.setSelectionRange(0, value.length, "forward");
    return true;
  }

  const wordMod = (event.ctrlKey || event.altKey) && !event.metaKey;
  if (wordMod && (event.code === "ArrowLeft" || event.key === "ArrowLeft")) {
    event.preventDefault();
    const next = findPrevWordBoundary(value, focus);
    setRangeWithAnchor(el, anchor, next, event.shiftKey);
    return true;
  }
  if (wordMod && (event.code === "ArrowRight" || event.key === "ArrowRight")) {
    event.preventDefault();
    const next = findNextWordBoundary(value, focus);
    setRangeWithAnchor(el, anchor, next, event.shiftKey);
    return true;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey) {
    if (event.code === "ArrowLeft" || event.key === "ArrowLeft") {
      event.preventDefault();
      setRangeWithAnchor(el, anchor, Math.max(0, focus - 1), true);
      return true;
    }
    if (event.code === "ArrowRight" || event.key === "ArrowRight") {
      event.preventDefault();
      setRangeWithAnchor(el, anchor, Math.min(value.length, focus + 1), true);
      return true;
    }
  }

  if (!event.altKey && event.shiftKey && (event.code === "Home" || event.key === "Home")) {
    event.preventDefault();
    const target =
      event.ctrlKey || event.metaKey ? 0 : value.lastIndexOf("\n", Math.max(0, focus - 1)) + 1;
    setRangeWithAnchor(el, anchor, target, true);
    return true;
  }
  if (!event.altKey && event.shiftKey && (event.code === "End" || event.key === "End")) {
    event.preventDefault();
    let target = value.length;
    if (!event.ctrlKey && !event.metaKey) {
      const nl = value.indexOf("\n", focus);
      target = nl === -1 ? value.length : nl;
    }
    setRangeWithAnchor(el, anchor, target, true);
    return true;
  }

  return false;
}
