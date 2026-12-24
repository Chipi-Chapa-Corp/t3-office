import type { OfficeZone } from "@t3-office/protocol";
import { Check, Keyboard, ShieldQuestion } from "lucide-react";
import type { CSSProperties } from "react";
import type { RobotAsk } from "../lib/useRobotAsk.ts";
import { ProviderLogo } from "./ProviderLogos.tsx";

const CHOICE: CSSProperties = {
  display: "grid",
  gap: "0.125rem",
  width: "100%",
  padding: "0.625rem 0.875rem",
  border: "none",
  borderRadius: "0.875rem",
  color: "var(--text)",
  font: "inherit",
  textAlign: "left",
  cursor: "pointer",
};
const PILL: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "0.4375rem",
  padding: "0.5rem 0.875rem",
  border: "none",
  borderRadius: "999px",
  background: "var(--control)",
  color: "var(--text)",
  font: "inherit",
  fontWeight: 600,
  cursor: "pointer",
};

export function RobotAskCard({
  ask: { ask, question, isVisiting, picked, isAnsweringInWords, pick, confirm, startWords, sendBack, zoneId },
  zone,
  anchor,
}: {
  readonly ask: RobotAsk;
  readonly zone: OfficeZone;
  readonly anchor: (key: string) => (element: HTMLElement | null) => void;
}) {
  return (
    <div
      ref={anchor(`ask:${zoneId}`)}
      className="agent-world-bubble"
      style={{ width: "min(24rem, 100%)", maxHeight: "min(28rem, 58dvh, 100cqh)" }}
      onWheel={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="agent-world-bubble-head">
        <div className="agent-world-bubble-id">
          <ProviderLogo provider={zone.provider ?? zone.subtitle} size={18} />
          <span className="agent-world-bubble-title">{zone.label}</span>
        </div>
      </div>
      <div style={{ display: "grid", gap: "0.75rem", overflowY: "auto", padding: "0 1rem 1rem" }}>
        {ask.kind === "approval" && (
          <>
            <span style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 600 }}>
              <ShieldQuestion size={18} style={{ flexShrink: 0 }} />
              Waits for your approval in T3 Code
            </span>
            {ask.prompt && <code style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: "var(--text-muted)" }}>{ask.prompt}</code>}
          </>
        )}
        {question && (
          <>
            <span style={{ fontWeight: 600, fontSize: "1.0625rem", lineHeight: 1.35 }}>{question.question}</span>
            {ask.kind === "call" && ask.context && (
              <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.45, color: "var(--text-muted)" }}>{ask.context}</span>
            )}
            <div style={{ display: "grid", gap: "0.375rem" }}>
              {question.options.map((option) => {
                const isPicked = picked.includes(option.value ?? option.label);
                return (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={question.multiSelect ? isPicked : undefined}
                    style={{ ...CHOICE, background: isPicked ? "var(--selected)" : "var(--control)" }}
                    onClick={() => pick(option)}
                  >
                    <span style={{ fontWeight: 600 }}>{option.label}</span>
                    {option.description && <span style={{ color: "var(--text-muted)" }}>{option.description}</span>}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {question?.multiSelect && picked.length > 0 && (
            <button type="button" style={{ ...PILL, background: "var(--primary)", color: "var(--ink)" }} onClick={confirm}>
              <Check size={16} />
              Answer
            </button>
          )}
          {question?.allowCustomAnswer && !isAnsweringInWords && (
            <button type="button" style={PILL} onClick={startWords}>
              <Keyboard size={16} />
              In my words
            </button>
          )}
          {(isVisiting || ask.kind === "call") && (
            <button type="button" style={{ ...PILL, color: "var(--text-muted)" }} onClick={sendBack}>
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
