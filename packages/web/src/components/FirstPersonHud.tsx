import { ControlsHint } from "./ControlsHint.tsx";

export function FirstPersonHud({ isHoldingMouse, isCovered }: { readonly isHoldingMouse: boolean; readonly isCovered: boolean }) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none" }}>
      {isHoldingMouse && !isCovered && (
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
      <ControlsHint isShown={!isHoldingMouse && !isCovered}>Click to look around. Scroll out to leave first person</ControlsHint>
    </div>
  );
}
