import { useEffect, useState } from "react";
import { Shirt } from "lucide-react";
import "./LookButton.css";

const INVITATION_MS = 10_000;

interface LookButtonProps {
  readonly isInviting: boolean;
  readonly isDisabled: boolean;
  readonly onInvited: () => void;
  readonly onOpen: () => void;
}

export function LookButton({ isInviting, isDisabled, onInvited, onOpen }: LookButtonProps) {
  const [isOver, setOver] = useState(false);
  const isShown = isInviting && !isOver;

  useEffect(() => {
    if (!isShown) return;
    onInvited();
    const end = () => setOver(true);
    const timer = setTimeout(end, INVITATION_MS);
    window.addEventListener("pointerdown", end, true);
    window.addEventListener("keydown", end, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", end, true);
      window.removeEventListener("keydown", end, true);
    };
  }, [isShown, onInvited]);

  return (
    <div className="look-button">
      <button
        type="button"
        className={`hud-segment ${isShown ? "is-active is-inviting" : ""}`}
        aria-label="Your look"
        title="Change your look"
        disabled={isDisabled}
        onClick={onOpen}
      >
        <Shirt size={18} />
        <span>Look</span>
      </button>
      {isShown && <div className="look-invitation">Make this character you</div>}
    </div>
  );
}
