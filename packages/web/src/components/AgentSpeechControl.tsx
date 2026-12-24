import { Pause, Play } from "lucide-react";
import type { AgentSpeaker, AgentSpeechState } from "@t3-office/protocol";

export function AgentSpeechControl({
  state,
  onSetPaused,
  onVisitSpeaker,
}: {
  readonly state: AgentSpeechState;
  readonly onSetPaused: (paused: boolean) => void;
  readonly onVisitSpeaker: (speaker: AgentSpeaker) => void;
}) {
  const { paused, speaker, waiting, waitingSeconds } = state;
  const action = paused ? "Let agents speak" : "Pause agent voices";
  const queue = waiting > 0 ? `${waiting} waiting, about ${waitingSeconds} s` : "nobody waiting";
  return (
    <>
      <button
        type="button"
        className={`hud-segment ${paused ? "is-active" : ""}`}
        onClick={() => onSetPaused(!paused)}
        aria-label={`${action}, ${queue}`}
        aria-pressed={paused}
        title={`${action} (${queue})`}
      >
        {paused ? <Play size={18} /> : <Pause size={18} />}
        {!speaker && <span>{paused ? "Agents paused" : "Agents"}</span>}
        {waiting > 0 && <span className="hud-count">+{waiting}</span>}
      </button>
      {speaker && (
        <button
          type="button"
          className="hud-segment"
          onClick={() => onVisitSpeaker(speaker)}
          title={`Teleport to ${speaker.name}`}
        >
          <VoiceWave />
          <span style={{ maxWidth: "11rem", overflow: "hidden", textOverflow: "ellipsis" }}>
            {speaker.name}
          </span>
        </button>
      )}
    </>
  );
}

export function VoiceWave() {
  return (
    <i className="comic-voice-wave" aria-hidden="true">
      <span />
      <span />
      <span />
    </i>
  );
}

export function ConsentSwitch({
  label,
  hint,
  allowed,
  onChange,
}: {
  readonly label: string;
  readonly hint: string;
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
        <span className="audio-mixer-name">{label}</span>
        <span style={{ color: "var(--text-muted)" }}>{hint}</span>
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
