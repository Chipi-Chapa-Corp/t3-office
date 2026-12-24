import { useEffect, useRef, useState } from "react";
import type { Gesture } from "@t3-office/protocol";
import { Hand } from "lucide-react";
import { hasShortcutModifier, isEditableKeyboardEvent } from "../lib/keyboardShortcuts.ts";
import "./GestureMenu.css";

const CHOICES: readonly { readonly gesture: Gesture; readonly sign: string; readonly label: string }[] = [
  { gesture: "wave", sign: "👋", label: "Wave" },
  { gesture: "clap", sign: "👏", label: "Clap" },
  { gesture: "highFive", sign: "🖐️", label: "High five" },
];

interface GestureMenuProps {
  readonly isDisabled: boolean;
  readonly onGesture: (gesture: Gesture) => void;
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
      const choice = CHOICES[Number(event.code.replace("Digit", "")) - 1];
      if (choice) {
        event.stopPropagation();
        onGesture(choice.gesture);
      }
      if (choice || event.key === "Escape") setOpen(false);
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
          {CHOICES.map(({ gesture, sign, label }, i) => (
            <button
              key={gesture}
              type="button"
              role="menuitem"
              className="gesture-choice"
              onClick={() => {
                onGesture(gesture);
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
