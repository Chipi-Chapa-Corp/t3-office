export function FirstPersonHud({ isHoldingMouse }: { readonly isHoldingMouse: boolean }) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none" }}>
      {isHoldingMouse && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: "0.375rem",
            height: "0.375rem",
            borderRadius: "999px",
            transform: "translate(-50%, -50%)",
            background: "#fff",
            boxShadow: "0 0 0.375rem rgb(0 0 0 / 0.7)",
          }}
        />
      )}
      {!isHoldingMouse && (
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
          Click to look around. Scroll out to leave first person
        </div>
      )}
    </div>
  );
}
