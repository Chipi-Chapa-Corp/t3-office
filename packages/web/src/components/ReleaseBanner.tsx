import { X } from "lucide-react";
import { type CSSProperties, useSyncExternalStore } from "react";
import type { GongStore } from "../lib/gong/gongStore.ts";

const CARD: CSSProperties = {
  position: "fixed",
  top: "4.5rem",
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 55,
  display: "grid",
  gridTemplateColumns: "1fr auto",
  columnGap: "1rem",
  alignItems: "start",
  width: "max-content",
  maxWidth: "min(34rem, calc(100vw - 2rem))",
  padding: "1rem 1rem 1rem 1.375rem",
  borderRadius: "1.125rem",
  background: "var(--glass-strong)",
  color: "var(--text)",
};

export function ReleaseBanner({ store }: { readonly store: GongStore }) {
  const release = useSyncExternalStore(store.subscribe, () => store.banner);
  if (!release) return null;
  return (
    <div role="status" style={CARD}>
      <div style={{ display: "grid", gap: "0.25rem", minWidth: 0 }}>
        <span style={{ color: "var(--text-muted)", fontSize: "0.875rem", fontWeight: 600 }}>{release.by} struck the gong</span>
        <strong style={{ fontSize: "1.5rem", lineHeight: 1.2, overflowWrap: "anywhere" }}>{release.title}</strong>
        <span style={{ fontSize: "1rem", lineHeight: 1.45, overflowWrap: "anywhere" }}>{release.line}</span>
      </div>
      <button type="button" className="btn-circle" onClick={() => store.close()} title="Close" aria-label="Close">
        <X size={18} />
      </button>
    </div>
  );
}
