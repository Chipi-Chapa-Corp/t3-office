import { memo, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Lock,
  LockOpen,
  Maximize2,
  Mic,
  Sparkles,
} from "lucide-react";
import type {
  AvatarState,
  ComposerDraftState,
  OfficeRoom,
  OfficeZone,
  T3ActivityItem,
  T3Message,
  T3ThreadStatus,
} from "@t3-office/protocol";
import { ProviderLogo } from "./ProviderLogos.tsx";
import { ChatMarkdown } from "./ChatMarkdown.tsx";

export interface WorldSpeechBubbleItem {
  readonly avatarId: string;
  readonly authorName: string;
  readonly color: string;
  readonly text: string;
  readonly tentativeVoice: string;
  readonly recording: boolean;
  readonly isSelf: boolean;
  readonly canSend: boolean;
  readonly targetLabel: string | null;
}

export interface WorldBubblesOverlayProps {
  readonly bubbleAnchorElsRef: { readonly current: Map<string, HTMLElement> };
  readonly avatars: readonly AvatarState[];
  readonly selfId: string | null;
  readonly activeZone: OfficeZone | null;
  readonly activeRoom: OfficeRoom | null;
  readonly activeMessages: readonly T3Message[];
  readonly activeActivity: readonly T3ActivityItem[];
  readonly activeThreadStatus: T3ThreadStatus | null;
  readonly loadingActiveMessages: boolean;
  readonly isActiveRoomOwner: boolean;
  readonly activeRoomUnlocked: boolean;
  readonly activeRoomOffline: boolean;
  readonly canSendSelf: boolean;
  readonly selfDraftText: string;
  readonly selfTentativeVoice: string;
  readonly selfRecording: boolean;
  readonly draftsByChannel: ReadonlyMap<string, ComposerDraftState>;
  readonly onSendSelf: () => void;
  readonly onToggleVoice: () => void;
  readonly onExpandChat: () => void;
  readonly onToggleRoomLock?: () => void;
  readonly onSettleRoom?: () => void;
  readonly expandedChatOpen: boolean;
}

export const WorldBubblesOverlay = memo(function WorldBubblesOverlay(
  props: WorldBubblesOverlayProps,
) {
  const {
    bubbleAnchorElsRef,
    avatars,
    selfId,
    activeZone,
    activeRoom,
    activeMessages,
    activeActivity,
    activeThreadStatus,
    loadingActiveMessages,
    isActiveRoomOwner,
    activeRoomUnlocked,
    activeRoomOffline,
    canSendSelf,
    selfDraftText,
    selfTentativeVoice,
    selfRecording,
    draftsByChannel,
    onSendSelf,
    onToggleVoice,
    onExpandChat,
    onToggleRoomLock,
    onSettleRoom,
    expandedChatOpen,
  } = props;

  const [agentBubbleExpanded, setAgentBubbleExpanded] = useState(false);
  const agentScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAgentBubbleExpanded(false);
  }, [activeZone?.id]);

  useEffect(() => {
    if (!agentBubbleExpanded) return;
    const el = agentScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [activeMessages.length, activeActivity.length, activeZone?.id, agentBubbleExpanded]);

  const registerAnchor = (key: string) => (el: HTMLDivElement | null) => {
    if (el) {
      bubbleAnchorElsRef.current.set(key, el);
    } else {
      bubbleAnchorElsRef.current.delete(key);
    }
  };

  const speechBubbles: WorldSpeechBubbleItem[] = [];
  const addedAvatarIds = new Set<string>();

  if (selfId) {
    const selfAvatar = avatars.find((a) => a.id === selfId);
    const hasSelfSpeech =
      selfRecording || selfDraftText.trim().length > 0 || selfTentativeVoice.trim().length > 0;
    if (selfAvatar && hasSelfSpeech) {
      addedAvatarIds.add(selfId);
      speechBubbles.push({
        avatarId: selfId,
        authorName: selfAvatar.name,
        color: selfAvatar.color,
        text: selfDraftText,
        tentativeVoice: selfTentativeVoice,
        recording: selfRecording,
        isSelf: true,
        canSend:
          canSendSelf &&
          (selfDraftText.trim().length > 0 || selfTentativeVoice.trim().length > 0),
        targetLabel: activeZone?.label ?? null,
      });
    }
  }

  for (const draft of draftsByChannel.values()) {
    if (!draft.authorId || addedAvatarIds.has(draft.authorId)) continue;
    const hasContent =
      draft.recording || draft.text.trim().length > 0 || draft.tentativeVoice.trim().length > 0;
    if (!hasContent) continue;
    const av = avatars.find((a) => a.id === draft.authorId);
    if (!av) continue;
    addedAvatarIds.add(av.id);
    speechBubbles.push({
      avatarId: av.id,
      authorName: draft.authorName ?? av.name,
      color: av.color,
      text: draft.text,
      tentativeVoice: draft.tentativeVoice,
      recording: draft.recording,
      isSelf: false,
      canSend: false,
      targetLabel: null,
    });
  }

  const showAgentBubble =
    !expandedChatOpen &&
    activeZone !== null &&
    (activeZone.kind === "main_desk" || activeZone.kind === "cubicle");

  const recentMessages = activeMessages.slice(-10);
  const recentActivity = activeActivity
    .filter((act) => {
      const t = act.title.trim();
      if (!t) return false;
      if (/^mcp-[0-9a-f-]+/i.test(t) || /\.(png|jpe?g|webp|gif|mp4)$/i.test(t)) return false;
      return true;
    })
    .slice(-3);
  const isWorking =
    activeThreadStatus === "running" ||
    activeThreadStatus === "preparing" ||
    activeThreadStatus === "queued";

  const latestSnippet = (() => {
    if (isWorking && recentActivity.length > 0) {
      return recentActivity[recentActivity.length - 1]!.title;
    }
    if (recentMessages.length > 0) {
      const last = recentMessages[recentMessages.length - 1]!;
      return last.text.replace(/\s+/g, " ").trim();
    }
    return null;
  })();

  return (
    <div className="world-bubbles-layer" aria-live="polite">
      {speechBubbles.map((item) => {
        const combined = [item.text.trim(), item.tentativeVoice.trim()].filter(Boolean).join(" ");
        return (
          <div
            key={`speech-${item.avatarId}`}
            ref={registerAnchor(`avatar:${item.avatarId}`)}
            className={`comic-speech-bubble ${item.recording ? "is-recording" : ""} ${item.isSelf ? "is-self" : ""}`}
            style={{ "--bubble-accent": item.color } as React.CSSProperties}
            onWheel={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="comic-speech-body">
              {item.recording && (
                <span className="comic-voice-wave" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              )}
              <span className="comic-speech-text">
                {combined || (item.recording ? "Listening…" : "")}
              </span>
              {item.isSelf && (
                <div className="comic-speech-actions">
                  <button
                    type="button"
                    className={`comic-icon-btn ${item.recording ? "is-live" : ""}`}
                    onClick={onToggleVoice}
                    title={item.recording ? "Stop voice" : "Voice"}
                  >
                    <Mic size={15} />
                  </button>
                  {item.canSend && (
                    <button
                      type="button"
                      className="comic-send-btn"
                      onClick={onSendSelf}
                      title="Send"
                    >
                      <ArrowUp size={16} strokeWidth={2.4} />
                    </button>
                  )}
                </div>
              )}
            </div>
            <span className="comic-speech-tail" aria-hidden="true" />
          </div>
        );
      })}

      {showAgentBubble && activeZone && (
        <div
          key={`agent-${activeZone.id}`}
          ref={registerAnchor(`agent:${activeZone.id}`)}
          className={`agent-world-bubble ${agentBubbleExpanded ? "is-expanded" : "is-collapsed"} ${isWorking ? "is-working" : ""}`}
          onWheel={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            className="agent-world-bubble-head"
            onClick={() => {
              if (!agentBubbleExpanded) setAgentBubbleExpanded(true);
            }}
          >
            <div className="agent-world-bubble-id">
              <ProviderLogo provider={activeZone.provider ?? activeZone.subtitle} size={18} />
              <span className="agent-world-bubble-title">{activeZone.label}</span>
              {isWorking && <span className="agent-world-pulse" />}
              {!agentBubbleExpanded && latestSnippet && (
                <span className="agent-world-snippet">{latestSnippet}</span>
              )}
            </div>
            <div
              className="agent-world-bubble-controls"
              onClick={(e) => e.stopPropagation()}
            >
              {isActiveRoomOwner && onToggleRoomLock && (
                <button
                  type="button"
                  className={`bubble-action-icon ${activeRoomUnlocked ? "is-open" : ""}`}
                  onClick={onToggleRoomLock}
                  title={activeRoomUnlocked ? "Unlocked for guests" : "Locked to owner"}
                >
                  {activeRoomUnlocked ? <LockOpen size={15} /> : <Lock size={15} />}
                </button>
              )}
              {isActiveRoomOwner && onSettleRoom && activeRoom && (
                <button
                  type="button"
                  className="bubble-action-icon"
                  onClick={onSettleRoom}
                  title="Settle & close room"
                >
                  <CheckCheck size={15} />
                </button>
              )}
              <button
                type="button"
                className="bubble-action-icon"
                onClick={() => setAgentBubbleExpanded((v) => !v)}
                title={agentBubbleExpanded ? "Collapse bubble" : "Expand bubble"}
              >
                {agentBubbleExpanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
              </button>
              <button
                type="button"
                className="bubble-action-icon is-expand"
                onClick={onExpandChat}
                title="Open full-screen chat"
              >
                <Maximize2 size={15} />
              </button>
            </div>
          </div>

          {agentBubbleExpanded && (
            <div
              ref={agentScrollRef}
              className="agent-world-bubble-scroll"
              onWheel={(e) => e.stopPropagation()}
            >
              {activeRoomOffline && (
                <div className="agent-world-note">Host offline</div>
              )}
              {loadingActiveMessages && recentMessages.length === 0 ? (
                <div className="agent-world-note">Loading stream…</div>
              ) : recentMessages.length === 0 && recentActivity.length === 0 ? (
                <div className="agent-world-note">
                  <Sparkles size={14} />
                  <span>Ready for your task</span>
                </div>
              ) : (
                <>
                  {recentMessages.map((msg) => {
                    const cleanText = msg.text
                      .replace(/\[Attached image[^\]]*\]/gi, "")
                      .replace(/\[Image:[^\]]*\]/gi, "")
                      .trim();
                    if (!cleanText) return null;
                    return (
                      <div
                        key={msg.id}
                        className={`agent-bubble-msg is-${msg.role}`}
                      >
                        <ChatMarkdown
                          text={cleanText}
                          hostId={activeZone.hostId}
                          threadId={activeZone.targetThreadId ?? activeZone.threadId}
                          onOpenLightbox={() => onExpandChat()}
                        />
                      </div>
                    );
                  })}
                  {isWorking && recentActivity.length > 0 && (
                    <div className="agent-bubble-activity">
                      {recentActivity.slice(-2).map((act) => (
                        <div key={act.id} className="agent-bubble-activity-row">
                          <span className="agent-bubble-activity-dot" />
                          <span>{act.title}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          <span className="agent-world-tail" aria-hidden="true" />
        </div>
      )}
    </div>
  );
});
