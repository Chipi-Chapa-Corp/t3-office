import type { ClientMessage, Meeting, OfficeZone } from "@t3-office/protocol";
import { Bell, Check, NotebookPen, Send, X } from "lucide-react";
import { type CSSProperties, type FormEvent, useState } from "react";
import { ChoiceDialog } from "./ChoiceDialog.tsx";
import { ProviderLogo } from "./ProviderLogos.tsx";
import { useChatScroll } from "./useChatScroll.ts";

const MAX_ROBOTS = 6;
const FIELD: CSSProperties = {
  width: "100%",
  padding: "0.75rem 0.875rem",
  border: "none",
  borderRadius: "0.875rem",
  background: "var(--control)",
  color: "var(--text)",
  font: "inherit",
};
const BUTTON: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "0.5rem",
  padding: "0.625rem 1rem",
  border: "none",
  borderRadius: "999px",
  background: "var(--control)",
  color: "var(--text)",
  font: "inherit",
  fontWeight: 600,
  cursor: "pointer",
};
const PRIMARY: CSSProperties = { ...BUTTON, background: "var(--primary)", color: "var(--ink)" };
const STATES: Record<Meeting["robots"][number]["state"], string> = {
  listening: "",
  answering: "is answering",
  busy: "is busy and joins later",
  failed: "did not answer",
};

type SendToOffice = (message: ClientMessage) => boolean;

export function MeetingPlanner({ tableId, robots, send, onClose }: {
  readonly tableId: string;
  readonly robots: readonly OfficeZone[];
  readonly send: SendToOffice;
  readonly onClose: () => void;
}) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [topic, setTopic] = useState("");
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  const call = (event: FormEvent) => {
    event.preventDefault();
    if (send({ type: "convene_meeting", tableId, topic, zoneIds: [...picked] })) onClose();
  };
  return (
    <ChoiceDialog title="Call robots to a meeting" icon={<Bell size={20} />} onClose={onClose}>
      <form onSubmit={call} style={{ display: "grid", gap: "0.875rem", padding: "0 1.25rem 1.25rem" }}>
        <textarea
          style={{ ...FIELD, resize: "vertical" }}
          rows={2}
          maxLength={500}
          placeholder="What should they talk about?"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
        />
        <div style={{ display: "grid", gap: "0.375rem", maxHeight: "min(20rem, 45dvh)", overflowY: "auto" }}>
          {robots.map(({ id, label, provider, subtitle }) => {
            const isPicked = picked.has(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isPicked}
                disabled={!isPicked && picked.size === MAX_ROBOTS}
                style={{ ...BUTTON, justifyContent: "flex-start", borderRadius: "0.875rem", background: isPicked ? "var(--selected)" : "var(--control)" }}
                onClick={() => toggle(id)}
              >
                <ProviderLogo provider={provider ?? subtitle} size={18} />
                <span style={{ flex: 1, textAlign: "left" }}>{label}</span>
                {isPicked && <Check size={16} />}
              </button>
            );
          })}
          {robots.length < 2 && <span style={{ color: "var(--text-muted)" }}>There are not enough robots here that you may write to.</span>}
        </div>
        <button type="submit" style={PRIMARY} disabled={picked.size < 2 || !topic.trim()}>
          <Bell size={16} />
          Call {picked.size > 1 ? `${picked.size} robots` : "them"}
        </button>
      </form>
    </ChoiceDialog>
  );
}

export function MeetingChat({ meeting, canSpeak, send, onClose }: {
  readonly meeting: Meeting;
  readonly canSpeak: boolean;
  readonly send: SendToOffice;
  readonly onClose: () => void;
}) {
  const { id, topic, robots, messages, isTalking } = meeting;
  const [text, setText] = useState("");
  const { ref, onScroll } = useChatScroll(id, messages.length, robots.map(({ state }) => state).join());
  const say = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() && send({ type: "say_at_meeting", meetingId: id, text })) setText("");
  };
  const dismiss = (wantsMinutes: boolean) => send({ type: "dismiss_meeting", meetingId: id, wantsMinutes });
  return (
    <section
      aria-label="Meeting"
      style={{
        position: "absolute",
        top: "var(--world-top)",
        right: "var(--edge)",
        zIndex: 30,
        display: "flex",
        flexDirection: "column",
        gap: "0.75rem",
        width: "min(25rem, calc(100% - 2 * var(--edge)))",
        maxHeight: "min(38rem, 70dvh)",
        padding: "1rem",
        borderRadius: "1.25rem",
        background: "var(--glass-strong)",
        backdropFilter: "var(--frost)",
        boxShadow: "var(--shadow)",
        color: "var(--text)",
      }}
      onKeyDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header style={{ display: "flex", alignItems: "center", gap: "0.625rem" }}>
        <Bell size={18} style={{ flexShrink: 0 }} />
        <strong style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{topic || "A private meeting"}</strong>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </header>
      <div ref={ref} onScroll={onScroll} style={{ display: "grid", gap: "0.75rem", overflowY: "auto" }}>
        {messages.map(({ id: messageId, author, isRobot, text: said }) => (
          <div key={messageId} style={{ display: "grid", gap: "0.125rem", padding: isRobot ? 0 : "0.625rem 0.875rem", borderRadius: "0.875rem", background: isRobot ? "none" : "var(--bubble-user)" }}>
            <span style={{ fontWeight: 600, color: "var(--text-muted)" }}>{author}</span>
            <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.45 }}>{said}</span>
          </div>
        ))}
        {robots.filter(({ state }) => state !== "listening").map(({ zoneId, name, state }) => (
          <span key={zoneId} style={{ color: "var(--text-subtle)" }}>{name} {STATES[state]}</span>
        ))}
      </div>
      {canSpeak && (
        <>
          <form onSubmit={say} style={{ display: "flex", gap: "0.5rem" }}>
            <input style={FIELD} maxLength={4_000} placeholder={isTalking ? "They are talking. Add something" : "Say something to everybody"} value={text} onChange={(event) => setText(event.target.value)} />
            <button type="submit" style={PRIMARY} disabled={!text.trim()} aria-label="Send">
              <Send size={16} />
            </button>
          </form>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" style={BUTTON} onClick={() => dismiss(true)} disabled={!messages.some(({ isRobot }) => isRobot)} title="One robot writes the minutes. Every thread gets them with its next message.">
              <NotebookPen size={16} />
              Dismiss with minutes
            </button>
            <button type="button" style={BUTTON} onClick={() => dismiss(false)}>Dismiss</button>
          </div>
        </>
      )}
    </section>
  );
}
