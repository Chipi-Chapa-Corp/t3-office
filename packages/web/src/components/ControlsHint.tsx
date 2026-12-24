import { useEffect, useState } from "react";

export const HINT_LIFETIME_MS = 6000;

export function ControlsHint({ isShown, children }: { readonly isShown: boolean; readonly children: string }) {
  const [isDue, setIsDue] = useState(isShown);
  const [isOver, setIsOver] = useState(false);
  if (isShown && !isDue) setIsDue(true);
  useEffect(() => {
    if (!isDue) return;
    const timer = setTimeout(() => setIsOver(true), HINT_LIFETIME_MS);
    return () => clearTimeout(timer);
  }, [isDue]);
  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        bottom: "5.5rem",
        transform: "translateX(-50%)",
        padding: "0.625rem 1rem",
        borderRadius: "999px",
        background: "var(--glass)",
        color: "var(--text)",
        fontSize: "0.9375rem",
        fontWeight: 700,
        whiteSpace: "nowrap",
        opacity: isOver ? 0 : 1,
        visibility: isShown && !isOver ? "visible" : "hidden",
        transition: isOver ? "opacity 600ms ease, visibility 600ms" : "none",
      }}
    >
      {children}
    </div>
  );
}
