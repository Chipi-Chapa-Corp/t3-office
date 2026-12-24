import type { ReactNode } from "react";
import "./WhiteboardDesk.css";

interface ToolButtonProps {
  readonly label: string;
  readonly isChosen?: boolean;
  readonly isDisabled?: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}

export function ToolButton({ label, isChosen = false, isDisabled = false, onClick, children }: ToolButtonProps) {
  return (
    <button type="button" className={`board-tool ${isChosen ? "is-chosen" : ""}`} aria-label={label} title={label} aria-pressed={isChosen} disabled={isDisabled} onClick={onClick}>
      {children}
    </button>
  );
}
