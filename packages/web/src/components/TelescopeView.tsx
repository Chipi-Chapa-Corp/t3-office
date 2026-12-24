import { ControlsHint } from "./ControlsHint.tsx";

export function TelescopeView() {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none", background: "radial-gradient(circle at center, transparent 44vmin, rgb(0 0 0 / 0.55) 45vmin, black 47vmin)" }}>
      <ControlsHint isShown>Drag to look around, scroll to zoom. Press E to step back</ControlsHint>
    </div>
  );
}
