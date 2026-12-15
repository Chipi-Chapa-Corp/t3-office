import { memo, useEffect, useState } from "react";
import { useChatScroll } from "./useChatScroll.ts";
import {
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Lock,
  LockOpen,
  Maximize2,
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

export interface WorldBubblesOverlayProps {
  readonly bubbleAnchorElsRef: { readonly current: Map<string, HTMLElement> };
  readonly avatars: readonly Pick<AvatarState, "id">[];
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
  readonly draftsByChannel: Readonly<Record<string, ComposerDraftState>>;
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
    draftsByChannel,
    onExpandChat,
    onToggleRoomLock,
    onSettleRoom,
    expandedChatOpen,
  } = props;

  const [agentBubbleExpanded, setAgentBubbleExpanded] = useState(false);

  useEffect(() => {
    setAgentBubbleExpanded(false);
  }, [activeZone?.id]);

  const registerAnchor = (key: string) => (el: HTMLDivElement | null) => {
    if (el) {
      bubbleAnchorElsRef.current.set(key, el);
    } else {
      bubbleAnchorElsRef.current.delete(key);
    }
  };

  const speechBubbles = new Map<string, ComposerDraftState>();
  for (const draft of Object.values(draftsByChannel)) {
    const id = draft.authorId;
    if (!id || id === selfId || speechBubbles.has(id)) continue;
    if (!draft.recording && !draft.text.trim() && !draft.tentativeVoice.trim()) continue;
    if (avatars.some((avatar) => avatar.id === id)) speechBubbles.set(id, draft);
  }

  const showAgentBubble =
    !expandedChatOpen &&
    activeZone !== null &&
    (activeZone.kind === "main_desk" || activeZone.kind === "cubicle" || activeZone.kind === "vakhter");

  const scroll = useChatScroll(
    showAgentBubble && agentBubbleExpanded ? activeZone.id : undefined,
    activeMessages.length,
    activeActivity.length,
  );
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
      {Array.from(speechBubbles, ([id, item]) => {
        const combined = [item.text.trim(), item.tentativeVoice.trim()].filter(Boolean).join(" ");
        return (
          <div
            key={id}
            ref={registerAnchor(`avatar:${id}`)}
            className={`comic-speech-bubble ${item.recording ? "is-recording" : ""}`}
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
            </div>
          </div>
        );
      })}

      {showAgentBubble && activeZone && (
        <div
          key={`agent-${activeZone.id}`}
          ref={registerAnchor(activeZone.kind === "vakhter" ? "vakhter" : `agent:${activeZone.id}`)}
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
              {...scroll}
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
        </div>
      )}
    </div>
  );
});
