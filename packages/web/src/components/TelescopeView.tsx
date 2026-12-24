export function TelescopeView() {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none", background: "radial-gradient(circle at center, transparent 44vmin, rgb(0 0 0 / 0.55) 45vmin, black 47vmin)" }}>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "5.5rem",
          transform: "translateX(-50%)",
          padding: "0.625rem 1rem",
          borderRadius: "999px",
          background: "var(--glass)",
          color: "var(--text)",
          fontSize: "0.9375rem",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        Drag to look around, scroll to zoom. Press E to step back
      </div>
    </div>
  );
}
