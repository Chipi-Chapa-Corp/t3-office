import { useEffect, useState, useSyncExternalStore } from "react";
import { getModelLoadProgress, onModelLoadProgress } from "../lib/modelLoader.ts";
import { reachLaunchStage } from "../lib/launchTimings.ts";
import { announceReady } from "../lib/liveUpdate.tsx";
import "./OfficeLoader.css";

export interface OfficeLoaderProps {
  readonly roomName: string;
  readonly connected: boolean;
  readonly joined: boolean;
  readonly sceneReady: boolean;
  readonly blockedByJoinModal: boolean;
  readonly onFinished: () => void;
}

type LoaderPhase = "active" | "suspended" | "exiting" | "dismissed";

const MAX_FALLBACK_MS = 6000;
const READY_SETTLE_MS = 80;
const FADE_DURATION_MS = 420;

export function OfficeLantern() {
  return (
    <span className="office-loader-lantern" aria-hidden="true">
      <span className="office-loader-aura" />
      <svg width="44" height="44" viewBox="0 0 36 36" fill="none">
        <path
          d="M18 4.5v3.2M12.5 11.2c0-2 2.4-3.5 5.5-3.5s5.5 1.5 5.5 3.5l1.6 10.6c.3 2-1.2 3.8-3.3 3.8h-7.6c-2.1 0-3.6-1.8-3.3-3.8l1.6-10.6Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M18 14.5c1.7 2.1 2.4 3.6 2.4 5a2.4 2.4 0 1 1-4.8 0c0-1.4.7-2.9 2.4-5Z"
          fill="currentColor"
        />
        <path
          d="M13.5 29.5h9"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function OfficeLoader({
  roomName,
  connected,
  joined,
  sceneReady,
  blockedByJoinModal,
  onFinished,
}: OfficeLoaderProps) {
  const modelProgress = useSyncExternalStore(onModelLoadProgress, getModelLoadProgress);
  const [timedOut, setTimedOut] = useState(false);
  const [phase, setPhase] = useState<LoaderPhase>("active");

  const allReady = (connected && joined && modelProgress.done && sceneReady) || timedOut;

  useEffect(() => {
    if (phase === "dismissed" || phase === "exiting") return;
    if (blockedByJoinModal) {
      if (phase !== "suspended") {
        setPhase("suspended");
      }
      return;
    }
    if (phase === "suspended") {
      setPhase(allReady ? "dismissed" : "active");
    }
  }, [blockedByJoinModal, phase, allReady]);

  useEffect(() => {
    if (phase !== "active" || blockedByJoinModal || timedOut) return;
    const timer = window.setTimeout(() => {
      setTimedOut(true);
    }, MAX_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [phase, blockedByJoinModal, timedOut]);

  useEffect(() => {
    if (phase !== "active" || blockedByJoinModal || !allReady) return;
    const timer = window.setTimeout(() => {
      setPhase("exiting");
    }, READY_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [phase, blockedByJoinModal, allReady]);

  useEffect(() => {
    if (connected) reachLaunchStage("connected");
    if (joined) reachLaunchStage("joined");
    if (modelProgress.done) reachLaunchStage("models");
    if (sceneReady) reachLaunchStage("firstFrame");
    if (phase !== "dismissed") return;
    reachLaunchStage("playable");
    onFinished();
  }, [connected, joined, modelProgress.done, sceneReady, phase, onFinished]);

  useEffect(() => {
    if (phase !== "exiting") return;
    const timer = window.setTimeout(() => {
      setPhase("dismissed");
    }, FADE_DURATION_MS + 20);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const isHidden = blockedByJoinModal || phase === "suspended" || phase === "dismissed";
  useEffect(() => {
    if (isHidden) announceReady();
  }, [isHidden]);

  if (isHidden) {
    return null;
  }

  const connectionWeight = connected ? (joined ? 0.2 : 0.14) : 0.04;
  const modelRatio =
    modelProgress.total > 0
      ? Math.min(1, modelProgress.loaded / modelProgress.total)
      : modelProgress.done
        ? 1
        : 0;
  const modelWeight = modelRatio * 0.7;
  const sceneWeight = sceneReady ? 0.1 : 0;
  const progress =
    allReady || phase === "exiting"
      ? 1
      : Math.min(0.98, connectionWeight + modelWeight + sceneWeight);
  const percent = Math.round(progress * 100);

  const statusText =
    !connected || !joined
      ? "Entering forest…"
      : !modelProgress.done
        ? "Awakening village…"
        : "Lighting lanterns…";

  const isExiting = phase === "exiting";

  return (
    <div
      className={`office-loader ${isExiting ? "is-exiting" : ""}`}
      role="status"
      aria-live="polite"
      aria-busy={!isExiting}
    >
      <div className="office-loader-fireflies" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className="office-loader-stage">
        <OfficeLantern />

        <h1 className="office-loader-title">{roomName}</h1>

        <div className="office-loader-track" aria-hidden="true">
          <div
            className="office-loader-fill"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>

        <div className="office-loader-meta">
          <span className="office-loader-phase">{statusText}</span>
          <span className="office-loader-pct">{percent}%</span>
        </div>
      </div>
    </div>
  );
}
