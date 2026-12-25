import type { Ref } from "react";
import type { ThingHint } from "../lib/things/thingHands.ts";
import { PAPER } from "./NotePad.tsx";

const codeOf = (key: string): string => (key.length > 1 ? key : /\d/.test(key) ? `Digit${key}` : `Key${key}`);

export function pressKey(key: string): void {
  for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: codeOf(key) }));
}

export function ThingHintLabel({ keys, title, side, note, ref }: Omit<ThingHint, "at"> & { readonly ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="world-tag" style={{ zIndex: 1 }}>
      <div style={{ display: "grid", justifyItems: "center", gap: "0.625rem", transform: side && `translate(calc(${side} * (50% + 0.75rem)), 50%)` }}>
        {note && <div style={PAPER}>{note}</div>}
        {keys.length > 0 && (
          <div style={{ display: "flex", width: "max-content", gap: "0.875rem", padding: `0.4375rem 0.875rem 0.4375rem ${title ? "0.875rem" : "0.5rem"}`, borderRadius: "999px", background: "var(--glass)", color: "var(--text)", fontSize: "0.9375rem", fontWeight: 600 }}>
            {title && <span style={{ fontWeight: 800 }}>{title}</span>}
            {keys.map(([key, action]) => (
              <span key={key} onPointerDown={() => pressKey(key)} style={{ pointerEvents: "auto", cursor: "pointer", display: "flex", alignItems: "center", gap: "0.4375rem" }}>
                <kbd style={{ display: "grid", placeItems: "center", minWidth: "1.5rem", height: "1.5rem", padding: "0 0.375rem", boxSizing: "border-box", borderRadius: "0.5rem", background: "var(--text)", color: "rgb(15 16 20)", font: "inherit", fontSize: "0.8125rem", fontWeight: 800 }}>{key}</kbd>
                {action}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
