import type { MouseMode } from "../lib/world/viewpoint.ts";
import { ControlsHint } from "./ControlsHint.tsx";

export function FirstPersonHud({ mouse, isCovered }: { readonly mouse: MouseMode; readonly isCovered: boolean }) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none" }}>
      {mouse !== "free" && !isCovered && (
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
      <ControlsHint isShown={mouse === "free" && !isCovered}>Click to look around. Scroll out to leave first person</ControlsHint>
      <ControlsHint isShown={mouse === "loose" && !isCovered}>Esc gives the cursor back</ControlsHint>
    </div>
  );
}
