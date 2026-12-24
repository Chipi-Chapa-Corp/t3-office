import type { Ref } from "react";
import type { ThingHint } from "../lib/things/thingHands.ts";

export function ThingHintLabel({ keys, ref }: Pick<ThingHint, "keys"> & { readonly ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="world-tag" style={{ zIndex: 1 }}>
      <div style={{ display: "flex", width: "max-content", gap: "0.875rem", padding: "0.4375rem 0.875rem 0.4375rem 0.5rem", borderRadius: "999px", background: "var(--glass)", color: "var(--text)", fontSize: "0.9375rem", fontWeight: 600 }}>
        {keys.map(([key, action]) => (
          <span key={key} style={{ display: "flex", alignItems: "center", gap: "0.4375rem" }}>
            <kbd style={{ display: "grid", placeItems: "center", width: "1.5rem", height: "1.5rem", borderRadius: "0.5rem", background: "var(--text)", color: "rgb(15 16 20)", font: "inherit", fontSize: "0.8125rem", fontWeight: 800 }}>{key}</kbd>
            {action}
          </span>
        ))}
      </div>
    </div>
  );
}
