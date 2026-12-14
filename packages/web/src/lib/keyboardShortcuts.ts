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

export function isEditableKeyboardEvent(
  event: Pick<ShortcutKeyEventLike, "target">,
  activeElement: EventTarget | EditableLikeNode | null = typeof document !== "undefined"
    ? document.activeElement
    : null,
): boolean {
  return isEditableElement(event.target) || isEditableElement(activeElement);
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
