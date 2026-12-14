import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { Bot, Trophy, Users, X } from "lucide-react";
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
  readonly subtitle: string;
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
    subtitle: "First to 5 · Speed rises every volley",
    actionLabel: "Return",
    targetScore: 5,
    isMatch: true,
  },
  arcade: {
    title: "Arcade Rush",
    subtitle: "Survive escalating reflex waves",
    actionLabel: "Strike",
    targetScore: 99,
    isMatch: false,
  },
  chess_table: {
    title: "Blitz Chess",
    subtitle: "Time your tactics · 5 rounds",
    actionLabel: "Play Move",
    targetScore: 5,
    isMatch: true,
  },
  synth_station: {
    title: "Synth Jam",
    subtitle: "Hit the beat to layer chords",
    actionLabel: "Drop Chord",
    targetScore: 99,
    isMatch: false,
  },
  meeting_table: {
    title: "Table Duel",
    subtitle: "1–3 Players + Bot · Outlast the speed",
    actionLabel: "Tap In",
    targetScore: 6,
    isMatch: true,
  },
};

const CHESS_FILES: readonly string[] = ["a", "b", "c", "d", "e", "f", "g", "h"];
const SYNTH_LED_INDICES: readonly number[] = Array.from({ length: 16 }, (_, i) => i);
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
      <defs>
        <linearGradient id="qteIvoryGrad" x1="6" y1="4" x2="30" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fffdf7" />
          <stop offset="55%" stopColor="#efe2c6" />
          <stop offset="100%" stopColor="#cbb288" />
        </linearGradient>
      </defs>
      <path
        d="M10.5 37.5H26.5C27.4 37.5 28 38.1 28 39V40.8C28 41.5 27.4 42 26.7 42H10.3C9.6 42 9 41.5 9 40.8V39C9 38.1 9.6 37.5 10.5 37.5Z"
        fill="url(#qteIvoryGrad)"
        stroke="#3b2213"
        strokeWidth="1.6"
      />
      <path
        d="M12.2 37.5L13.6 31.8C13.9 29.4 15.8 27.2 17.5 24.8C15.2 24.7 13.4 25.3 11.4 26.6C10.5 27.2 9.4 26.9 8.9 26L7.6 23.6C7.2 22.8 7.5 21.8 8.2 21.3L13.2 17.5C12.7 16.4 12.6 15.2 13 13.9L11.8 11.2C11.5 10.5 12 9.6 12.8 9.6L15.4 9.7C16.7 7.7 18.8 6.4 21.2 6.3C24.8 6.1 27.8 9 28.4 13.2C29.1 18.2 27.7 24.4 24.4 30.8L25.4 37.5H12.2Z"
        fill="url(#qteIvoryGrad)"
        stroke="#3b2213"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="15.3" cy="14.7" r="1.2" fill="#3b2213" />
      <path
        d="M21.2 9.4C24 10.6 25.4 14 24.7 19C24.2 22.6 22.8 25.8 21.3 28.6"
        stroke="#8d6b42"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PingPongPaddleSvg() {
  return (
    <svg viewBox="0 0 32 42" fill="none" aria-hidden="true">
      <ellipse cx="16" cy="14" rx="11.5" ry="12" fill="#c9352c" stroke="#f7e3d8" strokeWidth="1.4" />
      <path
        d="M12.5 25L19.5 25L18.4 38.5C18.3 39.6 17.4 40.5 16.3 40.5H15.7C14.6 40.5 13.7 39.6 13.6 38.5L12.5 25Z"
        fill="#e5c393"
        stroke="#6d4721"
        strokeWidth="1.3"
      />
      <path d="M9.5 10.5C11 7.2 14.5 5.4 18.2 6" stroke="rgba(255,255,255,0.45)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function ArcadeReticleSvg() {
  return (
    <svg className="qte-arcade-reticle" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <line x1="12" y1="1" x2="12" y2="7" stroke="#fff3c4" strokeWidth="1.8" />
      <line x1="12" y1="17" x2="12" y2="23" stroke="#fff3c4" strokeWidth="1.8" />
      <line x1="1" y1="12" x2="7" y2="12" stroke="#ffb84d" strokeWidth="1.8" />
      <line x1="17" y1="12" x2="23" y2="12" stroke="#ffb84d" strokeWidth="1.8" />
      <polygon points="12,7 17,12 12,17 7,12" stroke="#fff3c4" strokeWidth="1.5" fill="rgba(255,184,77,0.22)" />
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
  const rivalLabel = game.opponents.length > 0 ? game.opponents.join(" & ") : "Office Bot";
  const hasRealPlayers = game.opponents.length > 0;

  const [level, setLevel] = useState(1);
  const [playerScore, setPlayerScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [lives, setLives] = useState(meta.isMatch ? 5 : 3);
  const [feedback, setFeedback] = useState<string>("Press Space or click on the zone");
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
    setLevel(1);
    setPlayerScore(0);
    setRivalScore(0);
    setStreak(0);
    setBestStreak(0);
    setLives(initialLives);
    setFeedback("Press Space or click on the zone");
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
    setLevel(nextLevel);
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
          pieceInnerRef.current.style.transform = `translate3d(0, ${(-h * 26).toFixed(2)}px, 0) scale(${(0.88 + h * 0.28).toFixed(3)})`;
        }
        if (shadowRef.current) {
          shadowRef.current.style.transform = `translate3d(0, ${(10 + h * 5).toFixed(2)}px, 0) scale(${(1.08 - h * 0.42).toFixed(3)})`;
          shadowRef.current.style.opacity = (0.68 - h * 0.34).toFixed(3);
        }
      } else if (game.kind === "chess_table") {
        const sqPhase = (p * 8) % 1;
        const hop = Math.sin(sqPhase * Math.PI) * 5.2;
        if (pieceInnerRef.current) {
          pieceInnerRef.current.style.transform = `translate3d(0, ${(-hop).toFixed(2)}px, 0) rotate(${(dirRef.current * 3.4).toFixed(2)}deg)`;
        }
        if (shadowRef.current) {
          shadowRef.current.style.transform = `scale(${(1 - hop * 0.035).toFixed(3)})`;
          shadowRef.current.style.opacity = (0.62 - hop * 0.04).toFixed(3);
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
    }, 155);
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
      setBestStreak(nextBest);
      setPlayerScore(nextPlayer);
      setFeedbackTone(perfect ? "perfect" : "good");

      if (game.kind === "synth_station") {
        soundEngine.playSynthChord(nextStreak);
        setFeedback(perfect ? `Perfect chord · ${nextStreak}x` : `In groove · ${nextStreak}x`);
      } else if (game.kind === "ping_pong") {
        soundEngine.playPingPongRally();
        setFeedback(perfect ? "Smash winner!" : "Clean return!");
      } else if (game.kind === "chess_table") {
        soundEngine.playChessMove();
        setFeedback(perfect ? "Brilliant tactic !!" : "Solid move !");
      } else {
        soundEngine.playQteHit(nextStreak);
        setFeedback(perfect ? `PERFECT · ${nextStreak}x` : `HIT · ${nextStreak}x`);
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
        setFeedback(`${rivalLabel} scores!`);
        if (nextRival >= meta.targetScore) {
          conclude(
            st.playerScore,
            false,
            `${rivalLabel} won ${meta.title} (${nextRival}–${st.playerScore})`,
          );
          return;
        }
        randomizeZone(Math.max(1, levelRef.current));
      } else {
        const nextLives = st.lives - 1;
        st.lives = nextLives;
        setLives(nextLives);
        setFeedback(nextLives > 0 ? `Missed · ${nextLives} left` : "Run complete");
        if (nextLives <= 0) {
          conclude(
            st.playerScore,
            st.playerScore >= 10,
            `${game.playerName} · ${st.playerScore} pts (${st.bestStreak}x streak)`,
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
    meta.title,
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

  const speedLabel = `${(1 + (level - 1) * 0.22).toFixed(1)}x`;
  const impactClass = impact ? `impact-${impact.tone}-${impact.id % 2}` : "";
  const zoneCenter = zoneStart + zoneWidth / 2;

  const handleStagePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (doneSummary) return;
    e.preventDefault();
    handleTrigger();
  };

  const renderFeedback = () => (
    <div className={`qte-prop-feedback is-${feedbackTone}`}>
      {doneSummary ? (
        <span className="qte-prop-done">
          <Trophy size={20} /> {doneSummary}
        </span>
      ) : (
        feedback
      )}
    </div>
  );

  const renderChess = () => (
    <div className={`qte-prop-frame qte-prop--chess ${impactClass}`}>
      <span className="qte-chess-rivet is-tl" aria-hidden="true" />
      <span className="qte-chess-rivet is-tr" aria-hidden="true" />
      <span className="qte-chess-rivet is-bl" aria-hidden="true" />
      <span className="qte-chess-rivet is-br" aria-hidden="true" />

      <div className="qte-prop-header">
        <div className="qte-prop-title-block">
          <div className="qte-prop-title-row">
            <span className="qte-prop-title">{meta.title}</span>
            <span className="qte-prop-badge">LVL {level} · {speedLabel}</span>
          </div>
          <div className="qte-prop-subtitle">{meta.subtitle}</div>
        </div>
        <button type="button" className="qte-prop-close" onClick={onClose} aria-label="Close game">
          <X size={20} />
        </button>
      </div>

      <div className="qte-chess-clocks">
        <div className="qte-chess-clock-window">
          <div className="qte-chess-clock-face">
            <span className="qte-chess-dial" aria-hidden="true">
              <span
                className="qte-chess-dial-hand"
                style={{ transform: `rotate(${playerScore * 42}deg)` }}
              />
              <span className="qte-chess-dial-flag" />
            </span>
            <span className="qte-chess-clock-name">{game.playerName}</span>
          </div>
          <span className="qte-chess-clock-score">{playerScore}</span>
        </div>

        <span className="qte-chess-vs">vs</span>

        <div className="qte-chess-clock-window is-rival">
          <div className="qte-chess-clock-face">
            <span className="qte-chess-dial" aria-hidden="true">
              <span
                className="qte-chess-dial-hand"
                style={{ transform: `rotate(${rivalScore * 42}deg)` }}
              />
              <span className="qte-chess-dial-flag" />
            </span>
            {hasRealPlayers ? <Users size={18} /> : <Bot size={18} />}
            <span className="qte-chess-clock-name">{rivalLabel}</span>
          </div>
          <span className="qte-chess-clock-score">{rivalScore}</span>
        </div>
      </div>

      <div
        className={`qte-prop-stage qte-chess-board-frame ${doneSummary ? "is-done" : ""}`}
        onPointerDown={handleStagePointerDown}
      >
        <div className="qte-chess-board-perspective">
          <div className="qte-chess-rank is-top" aria-hidden="true">
            {CHESS_FILES.map((file, idx) => (
              <div key={file} className={`qte-chess-sq ${idx % 2 === 1 ? "is-light" : "is-dark"}`} />
            ))}
          </div>

          <div className="qte-stage-track qte-chess-strip" ref={trackRef}>
            <div className="qte-chess-squares">
              {CHESS_FILES.map((file, idx) => (
                <div key={file} className={`qte-chess-sq ${idx % 2 === 0 ? "is-light" : "is-dark"}`} />
              ))}
            </div>

            <div
              className="qte-chess-zone"
              style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
            >
              <div className="qte-chess-bullseye">
                <ChessCrownSvg />
              </div>
            </div>

            {impact && (
              <div
                key={impact.id}
                className="qte-impact-burst"
                style={{
                  left: `${impact.x * 100}%`,
                  color: impact.tone === "miss" ? "#d66853" : "#f7d983",
                }}
              >
                <span className="qte-impact-ring" />
              </div>
            )}

            <div className="qte-cursor-anchor" ref={cursorRef}>
              <div className="qte-chess-shadow" ref={shadowRef} />
              <div className="qte-chess-knight-wrap" ref={pieceInnerRef}>
                <ChessKnightSvg />
              </div>
            </div>
          </div>

          <div className="qte-chess-rank is-bottom" aria-hidden="true">
            {CHESS_FILES.map((file, idx) => (
              <div key={file} className={`qte-chess-sq ${idx % 2 === 1 ? "is-light" : "is-dark"}`} />
            ))}
          </div>
        </div>

        <div className="qte-chess-files" aria-hidden="true">
          {CHESS_FILES.map((file) => (
            <span key={file}>{file}</span>
          ))}
        </div>
      </div>

      {renderFeedback()}

      <div className="qte-prop-actions">
        <div className="qte-chess-plunger-well">
          {doneSummary ? (
            <button type="button" className="qte-chess-plunger" onClick={onClose}>
              Done <span className="qte-prop-kbd">Space / Esc</span>
            </button>
          ) : (
            <button
              type="button"
              className={`qte-chess-plunger ${isPressed ? "is-pressed" : ""}`}
              onClick={handleTrigger}
            >
              {meta.actionLabel} <span className="qte-prop-kbd">Space</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const renderPingPong = () => (
    <div className={`qte-prop-frame qte-prop--pingpong ${impactClass}`}>
      <div className="qte-pp-surface">
        <div className="qte-prop-header">
          <div className="qte-prop-title-block">
            <div className="qte-prop-title-row">
              <span className="qte-prop-title">{meta.title}</span>
              <span className="qte-prop-badge">LVL {level} · {speedLabel}</span>
            </div>
            <div className="qte-prop-subtitle">{meta.subtitle}</div>
          </div>
          <button type="button" className="qte-prop-close" onClick={onClose} aria-label="Close game">
            <X size={20} />
          </button>
        </div>

        <div className="qte-pp-flipstand">
          <div className="qte-pp-card">
            <span className="qte-pp-card-who">
              <span>{game.playerName}</span>
            </span>
            <span className="qte-pp-flipnum">{playerScore}</span>
          </div>

          <span className="qte-pp-vs">vs</span>

          <div className="qte-pp-card">
            <span className="qte-pp-card-who">
              {hasRealPlayers ? <Users size={18} /> : <Bot size={18} />}
              <span>{rivalLabel}</span>
            </span>
            <span className="qte-pp-flipnum is-rival">{rivalScore}</span>
          </div>
        </div>

        <div
          className={`qte-prop-stage ${doneSummary ? "is-done" : ""}`}
          onPointerDown={handleStagePointerDown}
        >
          <div className="qte-stage-track qte-pp-court" ref={trackRef}>
            <div className="qte-pp-centerline" />
            <div className="qte-pp-net" />
            <div className="qte-pp-net-post is-top" />
            <div className="qte-pp-net-post is-bottom" />

            <div
              className="qte-pp-zone"
              style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
            >
              <div className="qte-pp-bullseye">
                <span className="qte-pp-bullseye-dot" />
              </div>
            </div>

            {impact && (
              <>
                <div
                  key={`ring-${impact.id}`}
                  className="qte-impact-burst"
                  style={{
                    left: `${impact.x * 100}%`,
                    color: impact.tone === "miss" ? "#ff887a" : "#ffffff",
                  }}
                >
                  <span className="qte-impact-ring" />
                </div>
                <div
                  key={`paddle-${impact.id}`}
                  className="qte-pp-paddle-swing"
                  style={{ left: `${impact.x * 100}%` }}
                >
                  <PingPongPaddleSvg />
                </div>
              </>
            )}

            <div className="qte-cursor-anchor" ref={cursorRef}>
              <div className="qte-pp-ball-shadow" ref={shadowRef} />
              <div className="qte-pp-ball" ref={pieceInnerRef} />
            </div>
          </div>
        </div>

        {renderFeedback()}

        <div className="qte-prop-actions">
          {doneSummary ? (
            <button type="button" className="qte-pp-action" onClick={onClose}>
              Done <span className="qte-pp-maple-chip">Space / Esc</span>
            </button>
          ) : (
            <button
              type="button"
              className={`qte-pp-action ${isPressed ? "is-pressed" : ""}`}
              onClick={handleTrigger}
            >
              {meta.actionLabel} <span className="qte-pp-maple-chip">Space</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const renderSynth = () => {
    const vuAngle = Math.min(36, -34 + streak * 11 + (isPressed ? 14 : 0));
    return (
      <div className={`qte-prop-frame qte-prop--synth ${impactClass}`}>
        <div className="qte-synth-cheek is-left" aria-hidden="true" />
        <div className="qte-synth-panel">
          <span className="qte-synth-screw is-tl" aria-hidden="true" />
          <span className="qte-synth-screw is-tr" aria-hidden="true" />
          <span className="qte-synth-screw is-bl" aria-hidden="true" />
          <span className="qte-synth-screw is-br" aria-hidden="true" />

          <div className="qte-prop-header">
            <div className="qte-prop-title-block">
              <div className="qte-prop-title-row">
                <span className="qte-prop-title">{meta.title}</span>
                <span className="qte-prop-badge">LVL {level} · {speedLabel}</span>
              </div>
              <div className="qte-prop-subtitle">{meta.subtitle}</div>
            </div>

            <div className="qte-synth-header-right">
              <div className="qte-synth-vu" aria-hidden="true">
                <span className="qte-synth-vu-arc" />
                <span
                  className="qte-synth-vu-needle"
                  style={{ transform: `rotate(${vuAngle}deg)` }}
                />
                <span className="qte-synth-vu-pivot" />
              </div>
              <button type="button" className="qte-prop-close" onClick={onClose} aria-label="Close game">
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="qte-synth-readout">
            <div className="qte-synth-cell">
              <span className="qte-synth-label">{game.playerName}</span>
              <span className="qte-synth-val">{playerScore}</span>
            </div>
            <div className="qte-synth-cell">
              <span className="qte-synth-label">Streak</span>
              <span className="qte-synth-val">{streak}x</span>
            </div>
            <div className="qte-synth-cell">
              <span className="qte-synth-label">Best</span>
              <span className="qte-synth-val">{bestStreak}x</span>
            </div>
            <div className="qte-synth-cell">
              <span className="qte-synth-label">Tubes</span>
              <div className="qte-synth-tubes">
                {LIFE_SLOTS.map((slot) => (
                  <span key={slot} className={`qte-synth-tube ${slot < lives ? "is-lit" : ""}`} />
                ))}
              </div>
            </div>
          </div>

          <div
            className={`qte-prop-stage qte-synth-rack ${doneSummary ? "is-done" : ""}`}
            onPointerDown={handleStagePointerDown}
          >
            <div className="qte-synth-leds" aria-hidden="true">
              {SYNTH_LED_INDICES.map((led) => {
                const ledPos = (led + 0.5) / SYNTH_LED_INDICES.length;
                const inZone = ledPos >= zoneStart && ledPos <= zoneStart + zoneWidth;
                const inBullseye = Math.abs(ledPos - zoneCenter) <= zoneWidth * 0.28;
                return (
                  <span
                    key={led}
                    className={`qte-synth-led ${inBullseye ? "is-bullseye" : inZone ? "is-zone" : ""}`}
                  />
                );
              })}
            </div>

            <div
              className={`qte-stage-track qte-synth-keybed ${isPressed ? "is-strumming" : ""}`}
              ref={trackRef}
            >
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
                className="qte-synth-zone-glow"
                style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
              >
                <span className="qte-synth-bullseye-bar" />
              </div>

              {impact && (
                <div
                  key={impact.id}
                  className="qte-impact-burst"
                  style={{
                    left: `${impact.x * 100}%`,
                    color: impact.tone === "miss" ? "#f87171" : "#fbbf24",
                  }}
                >
                  <span className="qte-impact-ring" />
                </div>
              )}

              <div className="qte-cursor-anchor" ref={cursorRef}>
                <div className="qte-synth-needle" />
              </div>
            </div>
          </div>

          {renderFeedback()}

          <div className="qte-prop-actions">
            {doneSummary ? (
              <button type="button" className="qte-synth-pad" onClick={onClose}>
                Done <span className="qte-prop-kbd">Space / Esc</span>
              </button>
            ) : (
              <button
                type="button"
                className={`qte-synth-pad ${isPressed ? "is-pressed" : ""}`}
                onClick={handleTrigger}
              >
                {meta.actionLabel} <span className="qte-prop-kbd">Space</span>
              </button>
            )}
          </div>
        </div>
        <div className="qte-synth-cheek is-right" aria-hidden="true" />
      </div>
    );
  };

  const renderArcade = () => (
    <div className={`qte-prop-frame qte-prop--arcade ${impactClass}`}>
      <div className="qte-arcade-crt">
        <div className="qte-prop-header">
          <div className="qte-prop-title-block">
            <div className="qte-prop-title-row">
              <span className="qte-prop-title">{meta.title}</span>
              <span className="qte-prop-badge">LVL {level} · {speedLabel}</span>
            </div>
            <div className="qte-prop-subtitle">{meta.subtitle}</div>
          </div>
          <button type="button" className="qte-prop-close" onClick={onClose} aria-label="Close game">
            <X size={20} />
          </button>
        </div>

        <div className="qte-arcade-hud">
          <div className="qte-arcade-stat">
            <span className="qte-arcade-stat-k">{game.playerName}</span>
            <span className="qte-arcade-stat-v">{playerScore}</span>
          </div>
          <div className="qte-arcade-stat">
            <span className="qte-arcade-stat-k">Streak</span>
            <span className="qte-arcade-stat-v">{streak}x</span>
          </div>
          <div className="qte-arcade-stat">
            <span className="qte-arcade-stat-k">Best</span>
            <span className="qte-arcade-stat-v">{bestStreak}x</span>
          </div>
          <div className="qte-arcade-stat">
            <span className="qte-arcade-stat-k">Tries</span>
            <div className="qte-arcade-shields">
              {LIFE_SLOTS.map((slot) => (
                <span key={slot} className={`qte-arcade-shield ${slot < lives ? "is-alive" : ""}`} />
              ))}
            </div>
          </div>
        </div>

        <div
          className={`qte-prop-stage ${doneSummary ? "is-done" : ""}`}
          onPointerDown={handleStagePointerDown}
        >
          <div className="qte-stage-track qte-arcade-radar" ref={trackRef}>
            <div className="qte-arcade-stars" aria-hidden="true" />
            <div className="qte-arcade-horizon" />

            <div
              className="qte-arcade-lock"
              style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
            >
              <span className="qte-arcade-bracket is-tl" />
              <span className="qte-arcade-bracket is-tr" />
              <span className="qte-arcade-bracket is-bl" />
              <span className="qte-arcade-bracket is-br" />
              <span className="qte-arcade-diamond" />
            </div>

            {impact && (
              <div
                key={impact.id}
                className="qte-impact-burst"
                style={{
                  left: `${impact.x * 100}%`,
                  color: impact.tone === "miss" ? "#ff5c4d" : "#ffd166",
                }}
              >
                <span className="qte-impact-ring" />
              </div>
            )}

            <div className="qte-cursor-anchor" ref={cursorRef}>
              <ArcadeReticleSvg />
            </div>
          </div>
        </div>

        {renderFeedback()}
      </div>

      <div className="qte-arcade-deck">
        <div className="qte-arcade-collar">
          {doneSummary ? (
            <button type="button" className="qte-arcade-pushbtn" onClick={onClose}>
              Done <span className="qte-prop-kbd">Space / Esc</span>
            </button>
          ) : (
            <button
              type="button"
              className={`qte-arcade-pushbtn ${isPressed ? "is-pressed" : ""}`}
              onClick={handleTrigger}
            >
              {meta.actionLabel} <span className="qte-prop-kbd">Space</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const renderMeeting = () => (
    <div className={`qte-prop-frame qte-prop--meeting ${impactClass}`}>
      <div className="qte-meeting-stitch">
        <div className="qte-meeting-vellum">
          <span className="qte-meeting-pin is-left" aria-hidden="true" />
          <span className="qte-meeting-pin is-right" aria-hidden="true" />

          <div className="qte-prop-header">
            <div className="qte-prop-title-block">
              <div className="qte-prop-title-row">
                <span className="qte-prop-title">{meta.title}</span>
                <span className="qte-prop-badge">LVL {level} · {speedLabel}</span>
              </div>
              <div className="qte-prop-subtitle">{meta.subtitle}</div>
            </div>
            <button type="button" className="qte-prop-close" onClick={onClose} aria-label="Close game">
              <X size={20} />
            </button>
          </div>

          <div className="qte-meeting-ledger">
            <div className="qte-meeting-tally">
              <span className="qte-meeting-who">
                <span>{game.playerName}</span>
              </span>
              <span className="qte-meeting-num">{playerScore}</span>
            </div>

            <span className="qte-meeting-vs">vs</span>

            <div className="qte-meeting-tally">
              <span className="qte-meeting-who">
                {hasRealPlayers ? <Users size={18} /> : <Bot size={18} />}
                <span>{rivalLabel}</span>
              </span>
              <span className="qte-meeting-num">{rivalScore}</span>
            </div>
          </div>

          <div
            className={`qte-prop-stage ${doneSummary ? "is-done" : ""}`}
            onPointerDown={handleStagePointerDown}
          >
            <div className="qte-stage-track qte-meeting-ruler" ref={trackRef}>
              <div className="qte-meeting-scale-nums" aria-hidden="true">
                {RULER_LABELS.map((tick) => (
                  <span key={tick}>{tick}</span>
                ))}
              </div>

              <div
                className="qte-meeting-zone"
                style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
              >
                <div className="qte-meeting-bullseye">
                  <span className="qte-meeting-seal-mark" />
                </div>
              </div>

              {impact && (
                <div
                  key={impact.id}
                  className="qte-impact-burst"
                  style={{ left: `${impact.x * 100}%` }}
                >
                  <span className="qte-meeting-wax-pulse" />
                </div>
              )}

              <div className="qte-cursor-anchor" ref={cursorRef}>
                <div className="qte-meeting-caliper">
                  <span className="qte-meeting-caliper-head" />
                  <span className="qte-meeting-caliper-needle" />
                </div>
              </div>
            </div>
          </div>

          {renderFeedback()}

          <div className="qte-prop-actions">
            {doneSummary ? (
              <button type="button" className="qte-meeting-stamp-btn" onClick={onClose}>
                Done <span className="qte-prop-kbd">Space / Esc</span>
              </button>
            ) : (
              <button
                type="button"
                className={`qte-meeting-stamp-btn ${isPressed ? "is-pressed" : ""}`}
                onClick={handleTrigger}
              >
                {meta.actionLabel} <span className="qte-prop-kbd">Space</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const renderByKind = () => {
    switch (game.kind) {
      case "chess_table":
        return renderChess();
      case "ping_pong":
        return renderPingPong();
      case "synth_station":
        return renderSynth();
      case "arcade":
        return renderArcade();
      case "meeting_table":
        return renderMeeting();
    }
  };

  return (
    <div className="qte-overlay qte-prop" role="dialog" aria-label={meta.title}>
      {renderByKind()}
    </div>
  );
}
