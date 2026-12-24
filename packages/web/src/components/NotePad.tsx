import { LONGEST_NOTE } from "@t3-office/protocol";
import { type CSSProperties, useState } from "react";
import { HANDWRITING } from "../lib/things/handwriting.ts";

export const PAPER = {
  maxWidth: "22rem",
  padding: "0.75rem 1.25rem",
  borderRadius: "0.25rem",
  background: "linear-gradient(100deg, #fffdf6 49.6%, #ece6d8 50%, #fffaf0 50.6%)",
  boxShadow: "0 0.75rem 2rem rgb(0 0 0 / 28%)",
  ...HANDWRITING,
  fontStyle: "italic",
  fontSize: "1.25rem",
  fontWeight: 600,
  lineHeight: 1.35,
  textAlign: "center",
  textWrap: "balance",
  whiteSpace: "normal",
  transform: "rotate(-1.5deg)",
} as const satisfies CSSProperties;

interface NotePadProps {
  readonly onWrite: (note: string) => void;
  readonly onClose: () => void;
}

export function NotePad({ onWrite, onClose }: NotePadProps) {
  const [note, setNote] = useState("");
  return (
    <form
      style={{ ...PAPER, position: "absolute", left: "50%", bottom: "22%", zIndex: 2, width: "22rem", maxWidth: "calc(100% - 2rem)", translate: "-50%" }}
      onSubmit={(event) => {
        event.preventDefault();
        if (note.trim()) onWrite(note.trim());
        onClose();
      }}
    >
      <input
        autoFocus
        aria-label="Write on the paper"
        placeholder="Write a line, Enter to finish"
        maxLength={LONGEST_NOTE}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        onBlur={onClose}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") onClose();
        }}
        style={{ width: "100%", border: 0, outline: 0, background: "none", color: "inherit", font: "inherit", textAlign: "center" }}
      />
    </form>
  );
}
