import { Pause, Play } from "lucide-react";
import type { AgentSpeechState } from "@t3-office/protocol";

export function AgentSpeechControl({
  state,
  onSetPaused,
}: {
  readonly state: AgentSpeechState;
  readonly onSetPaused: (paused: boolean) => void;
}) {
  const { paused, speaker, waiting, waitingSeconds } = state;
  const action = paused ? "Let agents speak" : "Pause agent voices";
  const status = paused ? "Agents paused" : (speaker ?? "Agents");
  const queue = waiting > 0 ? `${waiting} waiting, about ${waitingSeconds} s` : "nobody waiting";
  return (
    <button
      type="button"
      className={`hud-segment ${paused ? "is-active" : ""}`}
      onClick={() => onSetPaused(!paused)}
      aria-label={`${action}. ${status}, ${queue}`}
      aria-pressed={paused}
      title={`${action} (${queue})`}
    >
      {paused ? <Play size={18} /> : <Pause size={18} />}
      {speaker !== null && <span className="hud-vakhter-dot" />}
      <span style={{ maxWidth: "11rem", overflow: "hidden", textOverflow: "ellipsis" }}>{status}</span>
      {waiting > 0 && <span className="hud-count">+{waiting}</span>}
    </button>
  );
}

export function AgentSpeechConsent({
  allowed,
  onChange,
}: {
  readonly allowed: boolean;
  readonly onChange: (allowed: boolean) => void;
}) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "1rem",
        marginTop: "1.25rem",
        cursor: "pointer",
      }}
    >
      <span style={{ display: "grid", gap: "0.125rem" }}>
        <span className="audio-mixer-name">Let my agents speak in the call</span>
        <span style={{ color: "var(--text-muted)" }}>Experimental. Only from unlocked rooms.</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={allowed}
        onChange={(event) => onChange(event.target.checked)}
        style={{ width: "1.25rem", height: "1.25rem", flexShrink: 0, accentColor: "var(--green)" }}
      />
    </label>
  );
}
