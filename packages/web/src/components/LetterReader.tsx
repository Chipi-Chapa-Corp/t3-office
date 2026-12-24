import { type PointerEvent as ReactPointerEvent, useEffect, useState } from "react";
import { isEditableKeyboardEvent } from "../lib/keyboardShortcuts.ts";
import type { MailStore } from "../lib/mail/mailStore.ts";

interface LetterReaderProps {
  readonly store: MailStore;
  readonly onOpenThread: (hostId: string, threadId: string) => void;
}

const CLOSING_KEYS = new Set(["Escape", "KeyE", "Enter", "Space"]);

export function LetterReader({ store, onOpenThread }: LetterReaderProps) {
  const [isOnLine, setOnLine] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableKeyboardEvent(event) || event.repeat || !CLOSING_KEYS.has(event.code)) return;
      event.preventDefault();
      event.stopPropagation();
      store.putAway();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [store]);

  const lineUnder = ({ clientX, clientY }: ReactPointerEvent) => store.pointAt!(clientX, clientY);

  return (
    <div
      role="dialog"
      aria-label="Your letter"
      style={{ position: "absolute", inset: 0, zIndex: 30, touchAction: "none", cursor: isOnLine ? "pointer" : "default" }}
      onPointerMove={(event) => setOnLine(lineUnder(event) !== null)}
      onPointerUp={(event) => {
        const line = lineUnder(event);
        store.putAway();
        if (line) onOpenThread(line.hostId, line.threadId);
      }}
    />
  );
}
