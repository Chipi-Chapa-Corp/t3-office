import { useState } from "react";
import { Shirt, X } from "lucide-react";
import "./LookButton.css";

const STORAGE_INVITED_KEY = "t3-office:invited-to-wardrobe";

interface LookButtonProps {
  readonly isDefault: boolean;
  readonly isDisabled: boolean;
  readonly onOpen: () => void;
}

export function LookButton({ isDefault, isDisabled, onOpen }: LookButtonProps) {
  const [wasInvited, setWasInvited] = useState(() => localStorage.getItem(STORAGE_INVITED_KEY) !== null);
  const accept = () => {
    localStorage.setItem(STORAGE_INVITED_KEY, "yes");
    setWasInvited(true);
  };
  const open = () => {
    accept();
    onOpen();
  };
  return (
    <div className="look-button">
      <button type="button" className="hud-segment" aria-label="Your look" title="Change your look" disabled={isDisabled} onClick={open}>
        <Shirt size={18} />
        <span>Look</span>
      </button>
      {isDefault && !wasInvited && (
        <div className="look-invitation" role="status">
          <button type="button" className="look-invitation-open" onClick={open}>
            <strong>Make this character you</strong>
            Choose your hair, face and clothes
          </button>
          <button type="button" className="icon-btn" aria-label="Not now" onClick={accept}>
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
