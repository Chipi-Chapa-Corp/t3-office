import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { FurnitureKind } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../lib/soundEngine.ts";
import "./MiniGameQTE.css";

export interface ActiveMiniGame {
  readonly furnitureId: string;
  readonly kind: "ping_pong" | "arcade" | "chess_table" | "synth_station" | "meeting_table";
  readonly playerName: string;
  readonly opponents: readonly string[];
}

export interface MiniGameQTEProps {
  readonly game: ActiveMiniGame;
  readonly soundEngine: OfficeSoundEngine;
  readonly onFinish: (furnitureId: string, score: number, won: boolean, summary: string) => void;
  readonly onClose: () => void;
}

interface GameMeta {
  readonly title: string;
  readonly actionLabel: string;
  readonly targetScore: number;
  readonly isMatch: boolean;
}

interface ImpactPulse {
  readonly id: number;
  readonly tone: "perfect" | "good" | "miss";
  readonly x: number;
}

type FeedbackTone = "idle" | "perfect" | "good" | "miss";

const GAME_META: Record<ActiveMiniGame["kind"], GameMeta> = {
  ping_pong: {
    title: "Ping Pong",
    actionLabel: "Return",
    targetScore: 5,
    isMatch: true,
  },
  arcade: {
    title: "Arcade",
    actionLabel: "Strike",
    targetScore: 99,
    isMatch: false,
  },
  chess_table: {
    title: "Blitz Chess",
    actionLabel: "Play Move",
    targetScore: 5,
    isMatch: true,
  },
  synth_station: {
    title: "Synth",
    actionLabel: "Play Chord",
    targetScore: 99,
    isMatch: false,
  },
  meeting_table: {
    title: "Table Duel",
    actionLabel: "Tap In",
    targetScore: 6,
    isMatch: true,
  },
};

const CHESS_FILES: readonly string[] = ["a", "b", "c", "d", "e", "f", "g", "h"];
const SYNTH_WHITE_KEY_INDICES: readonly number[] = Array.from({ length: 14 }, (_, i) => i);
const SYNTH_BLACK_KEY_PCTS: readonly number[] = [1, 2, 4, 5, 6, 8, 9, 11, 12, 13].map(
  (step) => (step / 14) * 100,
);
const RULER_LABELS: readonly string[] = ["0", "2", "4", "6", "8", "10"];
const LIFE_SLOTS: readonly number[] = [0, 1, 2];

export function isMiniGameFurniture(
  kind: FurnitureKind,
): kind is ActiveMiniGame["kind"] {
  return (
    kind === "ping_pong" ||
    kind === "arcade" ||
    kind === "chess_table" ||
    kind === "synth_station" ||
    kind === "meeting_table"
  );
}

function ChessCrownSvg() {
  return (
    <svg className="qte-chess-crown" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3 14.5L2 6.5L6.5 9.8L10 4.5L13.5 9.8L18 6.5L17 14.5H3Z"
        fill="currentColor"
      />
      <rect x="3" y="15.5" width="14" height="2" rx="1" fill="currentColor" />
    </svg>
  );
}

function ChessKnightSvg() {
  return (
    <svg className="qte-chess-knight-svg" viewBox="0 0 36 44" fill="none" aria-hidden="true">
      <path
        d="M10.5 37.5H26.5C27.4 37.5 28 38.1 28 39V40.8C28 41.5 27.4 42 26.7 42H10.3C9.6 42 9 41.5 9 40.8V39C9 38.1 9.6 37.5 10.5 37.5Z"
        fill="#f2eadc"
        stroke="#2a1d14"
        strokeWidth="1.5"
      />
      <path
        d="M12.2 37.5L13.6 31.8C13.9 29.4 15.8 27.2 17.5 24.8C15.2 24.7 13.4 25.3 11.4 26.6C10.5 27.2 9.4 26.9 8.9 26L7.6 23.6C7.2 22.8 7.5 21.8 8.2 21.3L13.2 17.5C12.7 16.4 12.6 15.2 13 13.9L11.8 11.2C11.5 10.5 12 9.6 12.8 9.6L15.4 9.7C16.7 7.7 18.8 6.4 21.2 6.3C24.8 6.1 27.8 9 28.4 13.2C29.1 18.2 27.7 24.4 24.4 30.8L25.4 37.5H12.2Z"
        fill="#f2eadc"
        stroke="#2a1d14"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="15.3" cy="14.7" r="1.2" fill="#2a1d14" />
    </svg>
  );
}

function PingPongPaddleSvg() {
  return (
    <svg viewBox="0 0 32 42" fill="none" aria-hidden="true">
      <ellipse cx="16" cy="14" rx="11.5" ry="12" fill="#b83b32" stroke="#f3e6dd" strokeWidth="1.3" />
      <path
        d="M12.5 25L19.5 25L18.4 38.5C18.3 39.6 17.4 40.5 16.3 40.5H15.7C14.6 40.5 13.7 39.6 13.6 38.5L12.5 25Z"
        fill="#d8b98e"
        stroke="#664728"
        strokeWidth="1.2"
      />
    </svg>
  );
}

function ArcadeReticleSvg() {
  return (
    <svg className="qte-arcade-reticle" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <line x1="12" y1="2" x2="12" y2="7" stroke="#f3f4f6" strokeWidth="1.6" />
      <line x1="12" y1="17" x2="12" y2="22" stroke="#f3f4f6" strokeWidth="1.6" />
      <line x1="2" y1="12" x2="7" y2="12" stroke="#f3f4f6" strokeWidth="1.6" />
      <line x1="17" y1="12" x2="22" y2="12" stroke="#f3f4f6" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="3.5" stroke="#f3f4f6" strokeWidth="1.6" />
    </svg>
  );
}

function computePingPongBounceHeight(pos: number): number {
  const distFromNet = Math.abs(pos - 0.5);
  if (distFromNet <= 0.34) {
    return Math.cos((distFromNet / 0.34) * (Math.PI / 2));
  }
  return Math.sin(((distFromNet - 0.34) / 0.16) * (Math.PI / 2)) * 0.42;
}

export function MiniGameQTE(props: MiniGameQTEProps) {
  const { game, soundEngine, onFinish, onClose } = props;
  const meta = GAME_META[game.kind];
  const rivalLabel = game.opponents.length > 0 ? game.opponents.join(" & ") : "Bot";

  const [playerScore, setPlayerScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lives, setLives] = useState(meta.isMatch ? 5 : 3);
  const [feedback, setFeedback] = useState<string>("");
  const [feedbackTone, setFeedbackTone] = useState<FeedbackTone>("idle");
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [impact, setImpact] = useState<ImpactPulse | null>(null);
  const [isPressed, setIsPressed] = useState(false);

  const [zoneStart, setZoneStart] = useState(0.36);
  const [zoneWidth, setZoneWidth] = useState(0.26);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const pieceInnerRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const trackWidthRef = useRef(0);
  const posRef = useRef(0.08);
  const dirRef = useRef(1);
  const levelRef = useRef(1);
  const zoneStartRef = useRef(0.36);
  const zoneWidthRef = useRef(0.26);
  const finishedRef = useRef(false);
  const impactSeqRef = useRef(0);
  const pressTimerRef = useRef<number | null>(null);
  const stateRef = useRef({
    playerScore: 0,
    rivalScore: 0,
    streak: 0,
    bestStreak: 0,
    lives: meta.isMatch ? 5 : 3,
  });

  useEffect(() => {
    const initialLives = GAME_META[game.kind].isMatch ? 5 : 3;
    posRef.current = 0.08;
    dirRef.current = 1;
    levelRef.current = 1;
    zoneStartRef.current = 0.36;
    zoneWidthRef.current = 0.26;
    finishedRef.current = false;
    stateRef.current = {
      playerScore: 0,
      rivalScore: 0,
      streak: 0,
      bestStreak: 0,
      lives: initialLives,
    };
    setPlayerScore(0);
    setRivalScore(0);
    setStreak(0);
    setLives(initialLives);
    setFeedback("");
    setFeedbackTone("idle");
    setDoneSummary(null);
    setImpact(null);
    setIsPressed(false);
    setZoneStart(0.36);
    setZoneWidth(0.26);
  }, [game.furnitureId, game.kind]);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
      }
    };
  }, []);

  const randomizeZone = useCallback((nextLevel: number) => {
    const nextW = Math.max(0.075, 0.27 - (nextLevel - 1) * 0.019);
    const margin = 0.08;
    const nextStart = margin + Math.random() * Math.max(0.05, 1 - nextW - margin * 2);
    zoneStartRef.current = nextStart;
    zoneWidthRef.current = nextW;
    levelRef.current = nextLevel;
    setZoneStart(nextStart);
    setZoneWidth(nextW);
  }, []);

  useEffect(() => {
    const trackEl = trackRef.current;
    if (trackEl) {
      trackWidthRef.current = trackEl.clientWidth;
    }
    const observer =
      trackEl && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) {
              trackWidthRef.current = entry.contentRect.width;
            }
          })
        : null;
    if (observer && trackEl) {
      observer.observe(trackEl);
    }

    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!finishedRef.current) {
        const speed = 0.72 + (levelRef.current - 1) * 0.16;
        posRef.current += dirRef.current * speed * dt;
        if (posRef.current >= 1) {
          posRef.current = 1;
          dirRef.current = -1;
        } else if (posRef.current <= 0) {
          posRef.current = 0;
          dirRef.current = 1;
        }
      }

      if (trackWidthRef.current <= 0 && trackRef.current) {
        trackWidthRef.current = trackRef.current.clientWidth;
      }

      const width = trackWidthRef.current;
      const p = posRef.current;
      const xPx = p * width;

      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${xPx.toFixed(2)}px, 0, 0)`;
      }

      if (game.kind === "ping_pong") {
        const h = computePingPongBounceHeight(p);
        if (pieceInnerRef.current) {
          pieceInnerRef.current.style.transform = `translate3d(0, ${(-h * 22).toFixed(2)}px, 0) scale(${(0.86 + h * 0.24).toFixed(3)})`;
        }
        if (shadowRef.current) {
          shadowRef.current.style.transform = `translate3d(0, ${(8 + h * 3).toFixed(2)}px, 0) scale(${(1.06 - h * 0.38).toFixed(3)})`;
          shadowRef.current.style.opacity = (0.55 - h * 0.28).toFixed(3);
        }
      } else if (game.kind === "chess_table") {
        const sqPhase = (p * 8) % 1;
        const hop = Math.sin(sqPhase * Math.PI) * 4.5;
        if (pieceInnerRef.current) {
          pieceInnerRef.current.style.transform = `translate3d(0, ${(-hop).toFixed(2)}px, 0) rotate(${(dirRef.current * 3).toFixed(2)}deg)`;
        }
        if (shadowRef.current) {
          shadowRef.current.style.transform = `scale(${(1 - hop * 0.04).toFixed(3)})`;
          shadowRef.current.style.opacity = (0.5 - hop * 0.04).toFixed(3);
        }
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [game.kind]);

  const triggerPressMotion = useCallback(() => {
    setIsPressed(true);
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
    }
    pressTimerRef.current = window.setTimeout(() => {
      setIsPressed(false);
      pressTimerRef.current = null;
    }, 145);
  }, []);

  const conclude = useCallback(
    (score: number, won: boolean, summary: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, score, won, summary);
    },
    [game.furnitureId, onFinish, soundEngine],
  );

  const handleTrigger = useCallback(() => {
    if (finishedRef.current) return;
    soundEngine.unlock();
    triggerPressMotion();

    const p = posRef.current;
    const z0 = zoneStartRef.current;
    const zw = zoneWidthRef.current;
    const center = z0 + zw / 2;
    const hit = p >= z0 && p <= z0 + zw;
    const perfect = Math.abs(p - center) <= zw * 0.24;

    impactSeqRef.current += 1;
    const pulseTone: "perfect" | "good" | "miss" = hit ? (perfect ? "perfect" : "good") : "miss";
    setImpact({ id: impactSeqRef.current, tone: pulseTone, x: p });

    const st = stateRef.current;
    if (hit) {
      const nextStreak = st.streak + 1;
      const nextBest = Math.max(st.bestStreak, nextStreak);
      const nextPlayer = st.playerScore + (meta.isMatch ? 1 : perfect ? 2 : 1);
      st.streak = nextStreak;
      st.bestStreak = nextBest;
      st.playerScore = nextPlayer;
      setStreak(nextStreak);
      setPlayerScore(nextPlayer);
      setFeedbackTone(perfect ? "perfect" : "good");

      if (game.kind === "synth_station") {
        soundEngine.playSynthChord(nextStreak);
        setFeedback(perfect ? `Perfect · ${nextStreak}x` : `${nextStreak}x`);
      } else if (game.kind === "ping_pong") {
        soundEngine.playPingPongRally();
        setFeedback(perfect ? "Winner" : "Return");
      } else if (game.kind === "chess_table") {
        soundEngine.playChessMove();
        setFeedback(perfect ? "Brilliant" : "Good move");
      } else {
        soundEngine.playQteHit(nextStreak);
        setFeedback(perfect ? `Perfect · ${nextStreak}x` : `${nextStreak}x`);
      }

      if (meta.isMatch && nextPlayer >= meta.targetScore) {
        conclude(
          nextPlayer,
          true,
          `${game.playerName} beats ${rivalLabel} (${nextPlayer}–${st.rivalScore})`,
        );
        return;
      }
      randomizeZone(levelRef.current + 1);
    } else {
      st.streak = 0;
      setStreak(0);
      setFeedbackTone("miss");
      soundEngine.playQteMiss();

      if (meta.isMatch) {
        const nextRival = st.rivalScore + 1;
        st.rivalScore = nextRival;
        setRivalScore(nextRival);
        setFeedback(`${rivalLabel} scores`);
        if (nextRival >= meta.targetScore) {
          conclude(
            st.playerScore,
            false,
            `${rivalLabel} won (${nextRival}–${st.playerScore})`,
          );
          return;
        }
        randomizeZone(Math.max(1, levelRef.current));
      } else {
        const nextLives = st.lives - 1;
        st.lives = nextLives;
        setLives(nextLives);
        setFeedback(nextLives > 0 ? "Missed" : "Finished");
        if (nextLives <= 0) {
          conclude(
            st.playerScore,
            st.playerScore >= 10,
            `${game.playerName} · ${st.playerScore} pts (${st.bestStreak}x)`,
          );
          return;
        }
      }
    }
  }, [
    conclude,
    game.kind,
    game.playerName,
    meta.isMatch,
    meta.targetScore,
    randomizeZone,
    rivalLabel,
    soundEngine,
    triggerPressMotion,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (finishedRef.current) {
          onClose();
        } else {
          handleTrigger();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [handleTrigger, onClose]);

  const impactClass = impact ? `impact-${impact.tone}-${impact.id % 2}` : "";

  const handleStagePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (doneSummary) return;
    e.preventDefault();
    handleTrigger();
  };

  const renderHeader = () => (
    <div className="qte-head">
      <span className="qte-title">{meta.title}</span>
      <div className="qte-scoreline">
        {meta.isMatch ? (
          <>
            <span className="qte-side-name">{game.playerName}</span>
            <span className="qte-score-pair">
              {playerScore} – {rivalScore}
            </span>
            <span className="qte-side-name is-rival">{rivalLabel}</span>
          </>
        ) : (
          <>
            <span className="qte-score-pair">{playerScore}</span>
            {streak > 0 && <span className="qte-side-name">{streak}x</span>}
            <span className="qte-life-dots" aria-label={`${lives} tries left`}>
              {LIFE_SLOTS.map((slot) => (
                <span key={slot} className={`qte-life-dot ${slot < lives ? "is-on" : ""}`} />
              ))}
            </span>
          </>
        )}
      </div>
      <button type="button" className="qte-close" onClick={onClose} aria-label="Close">
        <X size={18} />
      </button>
    </div>
  );

  const renderStage = () => {
    if (game.kind === "chess_table") {
      return (
        <div
          className={`qte-stage qte-chess-stage ${doneSummary ? "is-done" : ""}`}
          onPointerDown={handleStagePointerDown}
        >
          <div className="qte-track qte-chess-board" ref={trackRef}>
            <div className="qte-chess-squares">
              {CHESS_FILES.map((file, idx) => (
                <div key={file} className={`qte-chess-sq ${idx % 2 === 0 ? "is-light" : "is-dark"}`} />
              ))}
            </div>
            <div
              className="qte-chess-zone"
              style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
            >
              <ChessCrownSvg />
            </div>
            {impact && (
              <div key={impact.id} className="qte-impact" style={{ left: `${impact.x * 100}%` }}>
                <span className={`qte-impact-ring is-${impact.tone}`} />
              </div>
            )}
            <div className="qte-cursor" ref={cursorRef}>
              <div className="qte-chess-shadow" ref={shadowRef} />
              <div className="qte-chess-knight" ref={pieceInnerRef}>
                <ChessKnightSvg />
              </div>
            </div>
          </div>
          <div className="qte-chess-files" aria-hidden="true">
            {CHESS_FILES.map((file) => (
              <span key={file}>{file}</span>
            ))}
          </div>
        </div>
      );
    }

    if (game.kind === "ping_pong") {
      return (
        <div
          className={`qte-stage ${doneSummary ? "is-done" : ""}`}
          onPointerDown={handleStagePointerDown}
        >
          <div className="qte-track qte-pp-court" ref={trackRef}>
            <div className="qte-pp-line" />
            <div className="qte-pp-net" />
            <div
              className="qte-pp-zone"
              style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
            />
            {impact && (
              <>
                <div key={`r-${impact.id}`} className="qte-impact" style={{ left: `${impact.x * 100}%` }}>
                  <span className={`qte-impact-ring is-${impact.tone}`} />
                </div>
                <div
                  key={`p-${impact.id}`}
                  className="qte-pp-paddle"
                  style={{ left: `${impact.x * 100}%` }}
                >
                  <PingPongPaddleSvg />
                </div>
              </>
            )}
            <div className="qte-cursor" ref={cursorRef}>
              <div className="qte-pp-shadow" ref={shadowRef} />
              <div className="qte-pp-ball" ref={pieceInnerRef} />
            </div>
          </div>
        </div>
      );
    }

    if (game.kind === "synth_station") {
      return (
        <div
          className={`qte-stage ${doneSummary ? "is-done" : ""}`}
          onPointerDown={handleStagePointerDown}
        >
          <div className={`qte-track qte-synth-keys ${isPressed ? "is-pressed" : ""}`} ref={trackRef}>
            <div className="qte-synth-whites">
              {SYNTH_WHITE_KEY_INDICES.map((keyIdx) => {
                const keyPos = (keyIdx + 0.5) / SYNTH_WHITE_KEY_INDICES.length;
                const isLit = keyPos >= zoneStart && keyPos <= zoneStart + zoneWidth;
                return (
                  <div key={keyIdx} className={`qte-synth-wkey ${isLit ? "is-lit" : ""}`} />
                );
              })}
            </div>
            <div className="qte-synth-blacks" aria-hidden="true">
              {SYNTH_BLACK_KEY_PCTS.map((pct) => (
                <span key={pct} className="qte-synth-bkey" style={{ left: `${pct}%` }} />
              ))}
            </div>
            <div
              className="qte-synth-zone"
              style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
            />
            {impact && (
              <div key={impact.id} className="qte-impact" style={{ left: `${impact.x * 100}%` }}>
                <span className={`qte-impact-ring is-${impact.tone}`} />
              </div>
            )}
            <div className="qte-cursor" ref={cursorRef}>
              <div className="qte-synth-bar" />
            </div>
          </div>
        </div>
      );
    }

    if (game.kind === "arcade") {
      return (
        <div
          className={`qte-stage ${doneSummary ? "is-done" : ""}`}
          onPointerDown={handleStagePointerDown}
        >
          <div className="qte-track qte-arcade-scope" ref={trackRef}>
            <div className="qte-arcade-axis" />
            <div
              className="qte-arcade-zone"
              style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
            />
            {impact && (
              <div key={impact.id} className="qte-impact" style={{ left: `${impact.x * 100}%` }}>
                <span className={`qte-impact-ring is-${impact.tone}`} />
              </div>
            )}
            <div className="qte-cursor" ref={cursorRef}>
              <ArcadeReticleSvg />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className={`qte-stage ${doneSummary ? "is-done" : ""}`}
        onPointerDown={handleStagePointerDown}
      >
        <div className="qte-track qte-duel-scale" ref={trackRef}>
          <div
            className="qte-duel-zone"
            style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
          />
          {impact && (
            <div key={impact.id} className="qte-impact" style={{ left: `${impact.x * 100}%` }}>
              <span className={`qte-impact-ring is-${impact.tone}`} />
            </div>
          )}
          <div className="qte-cursor" ref={cursorRef}>
            <div className="qte-duel-needle" />
          </div>
        </div>
        <div className="qte-duel-ticks" aria-hidden="true">
          {RULER_LABELS.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="qte-overlay qte-prop" role="dialog" aria-label={meta.title}>
      <div className={`qte-card ${impactClass}`}>
        {renderHeader()}
        {renderStage()}
        {(doneSummary || feedback) && (
          <div className={`qte-status is-${doneSummary ? "done" : feedbackTone}`}>
            {doneSummary ?? feedback}
          </div>
        )}
        <div className="qte-footer">
          {doneSummary ? (
            <button type="button" className="qte-action-btn" onClick={onClose}>
              Done
            </button>
          ) : (
            <button
              type="button"
              className={`qte-action-btn ${isPressed ? "is-pressed" : ""}`}
              onClick={handleTrigger}
            >
              {meta.actionLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
