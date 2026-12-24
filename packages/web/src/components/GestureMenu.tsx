import { useEffect, useRef, useState } from "react";
import type { ClientMessage } from "@t3-office/protocol";
import { Hand } from "lucide-react";
import { hasShortcutModifier, isEditableKeyboardEvent } from "../lib/keyboardShortcuts.ts";
import "./GestureMenu.css";

export type GestureChoice = Extract<ClientMessage, { type: "gesture" | "take_stance" }>;

const CHOICES: readonly { readonly choice: GestureChoice; readonly sign: string; readonly label: string }[] = [
  { choice: { type: "gesture", gesture: "wave" }, sign: "👋", label: "Wave" },
  { choice: { type: "gesture", gesture: "clap" }, sign: "👏", label: "Clap" },
  { choice: { type: "gesture", gesture: "highFive" }, sign: "🖐️", label: "High five" },
  { choice: { type: "gesture", gesture: "thumbsUp" }, sign: "👍", label: "Thumbs up" },
  { choice: { type: "take_stance", stance: "dance" }, sign: "🕺", label: "Dance" },
  { choice: { type: "take_stance", stance: "floor" }, sign: "🧘", label: "Sit down" },
];

interface GestureMenuProps {
  readonly isDisabled: boolean;
  readonly onGesture: (choice: GestureChoice) => void;
}

export function GestureMenu({ isDisabled, onGesture }: GestureMenuProps) {
  const [isOpen, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isDisabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || hasShortcutModifier(event) || isEditableKeyboardEvent(event)) return;
      if (event.code === "KeyH") setOpen((open) => !open);
      if (!isOpen) return;
      const chosen = CHOICES[Number(event.code.replace("Digit", "")) - 1];
      if (chosen) {
        event.stopPropagation();
        onGesture(chosen.choice);
      }
      if (chosen || event.key === "Escape") setOpen(false);
    };
    const onPointerDown = ({ target }: PointerEvent) => {
      if (!root.current!.contains(target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [isDisabled, isOpen, onGesture]);

  return (
    <div className="hud-dropdown-wrap" ref={root}>
      <button
        type="button"
        className={`hud-segment ${isOpen ? "is-active" : ""}`}
        aria-label="Gestures"
        aria-expanded={isOpen}
        title="Gestures (H)"
        disabled={isDisabled}
        onClick={() => setOpen((open) => !open)}
      >
        <Hand size={18} />
        <span>Gestures</span>
      </button>
      {isOpen && (
        <div className="gesture-menu" role="menu" aria-label="Gestures">
          {CHOICES.map(({ choice, sign, label }, i) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              className="gesture-choice"
              onClick={() => {
                onGesture(choice);
                setOpen(false);
              }}
            >
              <span className="gesture-sign">{sign}</span>
              <span>{label}</span>
              <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
