import { useEffect, useState, useSyncExternalStore } from "react";
import { getModelLoadProgress, onModelLoadProgress } from "../lib/modelLoader.ts";
import "./OfficeLoader.css";

export interface OfficeLoaderProps {
  readonly roomName: string;
  readonly connected: boolean;
  readonly joined: boolean;
  readonly sceneReady: boolean;
  readonly blockedByJoinModal: boolean;
}

type LoaderPhase = "active" | "suspended" | "exiting" | "dismissed";

const MAX_FALLBACK_MS = 6000;
const READY_SETTLE_MS = 80;
const FADE_DURATION_MS = 380;

export function OfficeLoader({
  roomName,
  connected,
  joined,
  sceneReady,
  blockedByJoinModal,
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
    if (phase !== "exiting") return;
    const timer = window.setTimeout(() => {
      setPhase("dismissed");
    }, FADE_DURATION_MS + 20);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (blockedByJoinModal || phase === "suspended" || phase === "dismissed") {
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
      ? "Connecting…"
      : !modelProgress.done
        ? "Loading models…"
        : "Preparing scene…";

  const isExiting = phase === "exiting";

  return (
    <div
      className={`office-loader ${isExiting ? "is-exiting" : ""}`}
      role="status"
      aria-live="polite"
      aria-busy={!isExiting}
    >
      <div className="office-loader-card">
        <div className="office-loader-head">
          <div className="office-loader-mark" aria-hidden="true">
            <svg className="office-loader-ring" viewBox="0 0 28 28" fill="none">
              <circle
                cx="14"
                cy="14"
                r="11.5"
                stroke="rgba(255, 255, 255, 0.14)"
                strokeWidth="1.75"
              />
            </svg>
            <svg className="office-loader-spinner" viewBox="0 0 28 28" fill="none">
              <path
                d="M14 2.5A11.5 11.5 0 0 1 25.5 14"
                stroke="#f3f4f6"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h1 className="office-loader-title">{roomName}</h1>
        </div>

        <div className="office-loader-progress">
          <div
            className="office-loader-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={statusText}
          >
            <div
              className="office-loader-fill"
              style={{ transform: `scaleX(${progress})` }}
            />
            {!isExiting && <div className="office-loader-sheen" aria-hidden="true" />}
          </div>

          <div className="office-loader-status-row">
            <span className="office-loader-phase">{statusText}</span>
            <span className="office-loader-percent">{percent}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
