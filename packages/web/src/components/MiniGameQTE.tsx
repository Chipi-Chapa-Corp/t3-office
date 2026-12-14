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
  readonly targetScore: number;
  readonly isMatch: boolean;
}

interface ImpactPulse {
  readonly id: number;
  readonly tone: "perfect" | "good" | "miss";
  readonly x: number;
  readonly label: string;
}

const GAME_META: Record<ActiveMiniGame["kind"], GameMeta> = {
  ping_pong: {
    title: "Ping Pong",
    targetScore: 5,
    isMatch: true,
  },
  arcade: {
    title: "Arcade",
    targetScore: 99,
    isMatch: false,
  },
  chess_table: {
    title: "Blitz Chess",
    targetScore: 5,
    isMatch: true,
  },
  synth_station: {
    title: "Synth",
    targetScore: 99,
    isMatch: false,
  },
  meeting_table: {
    title: "Table Duel",
    targetScore: 6,
    isMatch: true,
  },
};

const CHESS_FILES: readonly string[] = ["a", "b", "c", "d", "e", "f", "g", "h"];
const CHESS_RANKS: readonly number[] = [0, 1, 2];
const SYNTH_WHITE_KEY_INDICES: readonly number[] = Array.from({ length: 14 }, (_, i) => i);
const SYNTH_BLACK_KEY_PCTS: readonly number[] = [1, 2, 4, 5, 6, 8, 9, 11, 12, 13].map(
  (step) => (step / 14) * 100,
);
const SYNTH_KNOB_ANGLES: readonly number[] = [-38, 18, -14, 46];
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
    <svg className="qte-chess-crown" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3.5 17L2.2 7.5L7.6 11.4L12 5L16.4 11.4L21.8 7.5L20.5 17H3.5Z"
        fill="currentColor"
      />
      <rect x="3.5" y="18.2" width="17" height="2.4" rx="1.2" fill="currentColor" />
    </svg>
  );
}

function ChessKnightSvg() {
  return (
    <svg className="qte-chess-knight-svg" viewBox="0 0 40 52" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="qteKnightBody" x1="10" y1="6" x2="31" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fffdf7" />
          <stop offset="55%" stopColor="#efe4cf" />
          <stop offset="100%" stopColor="#cbb592" />
        </linearGradient>
      </defs>
      <path
        d="M9.5 44.5H30.5C31.6 44.5 32.5 45.4 32.5 46.5V48.3C32.5 49.2 31.8 50 30.8 50H9.2C8.2 50 7.5 49.2 7.5 48.3V46.5C7.5 45.4 8.4 44.5 9.5 44.5Z"
        fill="url(#qteKnightBody)"
        stroke="#2c1d12"
        strokeWidth="1.6"
      />
      <path
        d="M12.4 44.5L14.2 37.2C14.6 34.3 16.9 31.6 19.1 28.6C16.2 28.4 13.8 29.2 11.4 30.9C10.3 31.7 8.9 31.3 8.3 30.1L6.7 27.1C6.2 26.1 6.5 24.9 7.5 24.2L13.7 19.6C13.1 18.2 13 16.6 13.5 15.1L12 11.7C11.6 10.8 12.2 9.8 13.2 9.8L16.4 9.9C18 7.4 20.6 5.8 23.6 5.7C28.1 5.5 31.8 9.2 32.6 14.5C33.4 20.7 31.7 28.3 27.7 36.2L28.9 44.5H12.4Z"
        fill="url(#qteKnightBody)"
        stroke="#2c1d12"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="16.4" cy="16.2" r="1.4" fill="#2c1d12" />
    </svg>
  );
}

function PingPongPaddleSvg() {
  return (
    <svg className="qte-pp-paddle-svg" viewBox="0 0 64 84" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="qtePaddleRubber" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#e65347" />
          <stop offset="68%" stopColor="#be3229" />
          <stop offset="100%" stopColor="#851d17" />
        </radialGradient>
        <linearGradient id="qtePaddleHandle" x1="25" y1="50" x2="39" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e5c79e" />
          <stop offset="52%" stopColor="#c59966" />
          <stop offset="100%" stopColor="#8d6237" />
        </linearGradient>
      </defs>
      <ellipse
        cx="32"
        cy="30"
        rx="24"
        ry="25"
        fill="url(#qtePaddleRubber)"
        stroke="#f5ece3"
        strokeWidth="2.4"
      />
      <path
        d="M24.5 52.5H39.5L37.4 77.6C37.2 79.8 35.4 81.5 33.2 81.5H30.8C28.6 81.5 26.8 79.8 26.6 77.6L24.5 52.5Z"
        fill="url(#qtePaddleHandle)"
        stroke="#5d3e1f"
        strokeWidth="1.8"
      />
      <rect x="29.5" y="54" width="5" height="24" rx="2.5" fill="rgba(255,255,255,0.22)" />
    </svg>
  );
}

function ArcadeReticleSvg() {
  return (
    <svg className="qte-arcade-reticle" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <line x1="18" y1="2" x2="18" y2="10" stroke="#7ff5d4" strokeWidth="2" strokeLinecap="round" />
      <line x1="18" y1="26" x2="18" y2="34" stroke="#7ff5d4" strokeWidth="2" strokeLinecap="round" />
      <line x1="2" y1="18" x2="10" y2="18" stroke="#7ff5d4" strokeWidth="2" strokeLinecap="round" />
      <line x1="26" y1="18" x2="34" y2="18" stroke="#7ff5d4" strokeWidth="2" strokeLinecap="round" />
      <circle cx="18" cy="18" r="6" stroke="#eafff8" strokeWidth="2" />
      <circle cx="18" cy="18" r="1.8" fill="#7ff5d4" />
    </svg>
  );
}

function computePingPongBounceHeight(pos: number): number {
  const distFromNet = Math.abs(pos - 0.5);
  if (distFromNet <= 0.34) {
    return Math.cos((distFromNet / 0.34) * (Math.PI / 2));
  }
  return Math.sin(((distFromNet - 0.34) / 0.16) * (Math.PI / 2)) * 0.44;
}

function clampCalloutPct(x: number): number {
  return Math.min(86, Math.max(14, x * 100));
}

export function MiniGameQTE(props: MiniGameQTEProps) {
  const { game, soundEngine, onFinish, onClose } = props;
  const meta = GAME_META[game.kind];
  const rivalLabel = game.opponents.length > 0 ? game.opponents.join(" & ") : "Bot";

  const [playerScore, setPlayerScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lives, setLives] = useState(meta.isMatch ? 5 : 3);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [impact, setImpact] = useState<ImpactPulse | null>(null);
  const [isPressed, setIsPressed] = useState(false);

  const [zoneStart, setZoneStart] = useState(0.36);
  const [zoneWidth, setZoneWidth] = useState(0.26);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const pieceInnerRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const paddleRef = useRef<HTMLDivElement | null>(null);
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
        const arcZ = 14 + h * 54;
        if (pieceInnerRef.current) {
          pieceInnerRef.current.style.transform = `translate3d(0, 0, ${arcZ.toFixed(2)}px) rotateX(-26deg) scale(${(0.94 + h * 0.24).toFixed(3)})`;
        }
        if (shadowRef.current) {
          shadowRef.current.style.transform = `translate3d(${(h * 10).toFixed(2)}px, ${(h * 12).toFixed(2)}px, 1px) scale(${(1.12 - h * 0.44).toFixed(3)})`;
          shadowRef.current.style.opacity = (0.58 - h * 0.34).toFixed(3);
        }
        if (paddleRef.current) {
          const tilt = (p - 0.5) * 18 + dirRef.current * 4;
          paddleRef.current.style.transform = `translate3d(${xPx.toFixed(2)}px, 0, 26px) rotateX(-26deg) rotateZ(${tilt.toFixed(2)}deg)`;
        }
      } else if (game.kind === "chess_table") {
        const sqPhase = (p * 8) % 1;
        const hop = Math.sin(sqPhase * Math.PI);
        if (pieceInnerRef.current) {
          pieceInnerRef.current.style.transform = `translate3d(0, 0, ${(4 + hop * 18).toFixed(2)}px) rotateX(-24deg) rotateZ(${(dirRef.current * 3.5).toFixed(2)}deg)`;
        }
        if (shadowRef.current) {
          shadowRef.current.style.transform = `translate3d(${(hop * 3).toFixed(2)}px, ${(hop * 4).toFixed(2)}px, 1px) scale(${(1.04 - hop * 0.26).toFixed(3)})`;
          shadowRef.current.style.opacity = (0.54 - hop * 0.22).toFixed(3);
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

      let label = perfect ? `Perfect · ${nextStreak}x` : `${nextStreak}x`;
      if (game.kind === "synth_station") {
        soundEngine.playSynthChord(nextStreak);
      } else if (game.kind === "ping_pong") {
        soundEngine.playPingPongRally();
        label = perfect ? "Winner" : "Return";
      } else if (game.kind === "chess_table") {
        soundEngine.playChessMove();
        label = perfect ? "Brilliant" : "Good";
      } else {
        soundEngine.playQteHit(nextStreak);
      }

      setImpact({ id: impactSeqRef.current, tone: pulseTone, x: p, label });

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
      soundEngine.playQteMiss();

      if (meta.isMatch) {
        const nextRival = st.rivalScore + 1;
        st.rivalScore = nextRival;
        setRivalScore(nextRival);
        setImpact({ id: impactSeqRef.current, tone: "miss", x: p, label: `${rivalLabel} +1` });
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
        setImpact({ id: impactSeqRef.current, tone: "miss", x: p, label: "Miss" });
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
  const matchPips = Array.from({ length: meta.targetScore }, (_, idx) => idx);

  const handleStagePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (doneSummary) return;
    e.preventDefault();
    handleTrigger();
  };

  const renderFloatingHud = () => (
    <div className="qte-hud">
      <div className="qte-hud-scorebar">
        {meta.isMatch ? (
          <>
            <span className="qte-hud-name">{game.playerName}</span>
            <span className="qte-pips" aria-hidden="true">
              {matchPips.map((pip) => (
                <span key={pip} className={`qte-pip ${pip < playerScore ? "is-player" : ""}`} />
              ))}
            </span>
            <span className="qte-hud-score">
              {playerScore} – {rivalScore}
            </span>
            <span className="qte-pips" aria-hidden="true">
              {matchPips.map((pip) => (
                <span key={pip} className={`qte-pip ${pip < rivalScore ? "is-rival" : ""}`} />
              ))}
            </span>
            <span className="qte-hud-name is-rival">{rivalLabel}</span>
          </>
        ) : (
          <>
            <span className="qte-hud-score">{playerScore}</span>
            {streak > 1 && <span className="qte-hud-streak">{streak}x</span>}
            <span className="qte-pips" aria-label={`${lives} tries left`}>
              {LIFE_SLOTS.map((slot) => (
                <span key={slot} className={`qte-pip ${slot < lives ? "is-life" : ""}`} />
              ))}
            </span>
          </>
        )}
      </div>

      <button type="button" className="qte-close" onClick={onClose} aria-label="Close">
        <X size={20} />
      </button>
    </div>
  );

  const renderCallout = () =>
    impact && !doneSummary ? (
      <div
        key={`c-${impact.id}`}
        className={`qte-float-callout is-${impact.tone}`}
        style={{ left: `${clampCalloutPct(impact.x)}%` }}
      >
        {impact.label}
      </div>
    ) : null;

  const renderObjectStage = () => {
    if (game.kind === "ping_pong") {
      return (
        <div className="qte-scene qte-pp-scene">
          <div className={`qte-pp-table ${impactClass}`}>
            <div className="qte-pp-apron" aria-hidden="true" />
            <div className="qte-pp-deck-clip" aria-hidden="true">
              <div className="qte-pp-sheen" />
              <div className="qte-pp-border" />
              <div className="qte-pp-centerline" />
              <div className="qte-pp-net-shadow" />
            </div>
            <div className="qte-track qte-pp-track" ref={trackRef}>
              <div
                className="qte-pp-zone"
                style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
              />
              <div className="qte-pp-net-assembly" aria-hidden="true">
                <span className="qte-pp-post is-far" />
                <div className="qte-pp-net-wall">
                  <span className="qte-pp-net-tape" />
                </div>
                <span className="qte-pp-post is-near" />
              </div>
              {impact && (
                <div key={`r-${impact.id}`} className="qte-impact" style={{ left: `${impact.x * 100}%` }}>
                  <span className={`qte-impact-ring is-${impact.tone}`} />
                </div>
              )}
              <div className="qte-cursor" ref={cursorRef}>
                <div className="qte-pp-shadow" ref={shadowRef} />
                <div className="qte-pp-ball" ref={pieceInnerRef} />
              </div>
              <div className="qte-pp-paddle-anchor" ref={paddleRef} aria-hidden="true">
                <div
                  key={impact ? `sw-${impact.id}` : "sw-idle"}
                  className={`qte-pp-paddle-body ${impact ? "is-swinging" : ""}`}
                >
                  <PingPongPaddleSvg />
                </div>
              </div>
            </div>
          </div>
          <div className="qte-floor-shadow qte-pp-floor-shadow" aria-hidden="true" />
        </div>
      );
    }

    if (game.kind === "chess_table") {
      return (
        <div className="qte-scene qte-chess-scene">
          <div className={`qte-chess-slab ${impactClass}`}>
            <div className="qte-chess-edge" aria-hidden="true" />
            <div className="qte-chess-inlay">
              <div className="qte-chess-grid" aria-hidden="true">
                {CHESS_RANKS.map((rank) =>
                  CHESS_FILES.map((file, col) => (
                    <div
                      key={`${rank}-${file}`}
                      className={`qte-chess-sq ${(rank + col) % 2 === 0 ? "is-light" : "is-dark"} ${
                        rank === 1 ? "is-active-rank" : "is-flank-rank"
                      }`}
                    />
                  )),
                )}
              </div>
              <div className="qte-track qte-chess-track" ref={trackRef}>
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
            </div>
            <div className="qte-chess-files" aria-hidden="true">
              {CHESS_FILES.map((file) => (
                <span key={file}>{file}</span>
              ))}
            </div>
          </div>
          <div className="qte-floor-shadow qte-chess-floor-shadow" aria-hidden="true" />
        </div>
      );
    }

    if (game.kind === "synth_station") {
      const pressedX = impact ? impact.x : -1;
      return (
        <div className="qte-scene qte-synth-scene">
          <div className={`qte-synth-deck ${impactClass}`}>
            <div className="qte-synth-cheek is-left" aria-hidden="true" />
            <div className="qte-synth-cheek is-right" aria-hidden="true" />
            <div className="qte-synth-front-lip" aria-hidden="true" />
            <div className="qte-synth-panel" aria-hidden="true">
              <div className="qte-synth-knobs">
                {SYNTH_KNOB_ANGLES.map((angle, idx) => (
                  <span key={idx} className="qte-synth-knob">
                    <span
                      className="qte-synth-knob-tick"
                      style={{ transform: `rotate(${angle}deg)` }}
                    />
                  </span>
                ))}
              </div>
              <div className={`qte-synth-oled ${isPressed ? "is-active" : ""}`}>
                <span className="qte-synth-wave" />
              </div>
            </div>
            <div className="qte-track qte-synth-keybed" ref={trackRef}>
              <div className="qte-synth-whites">
                {SYNTH_WHITE_KEY_INDICES.map((keyIdx) => {
                  const keyPos = (keyIdx + 0.5) / SYNTH_WHITE_KEY_INDICES.length;
                  const isLit = keyPos >= zoneStart && keyPos <= zoneStart + zoneWidth;
                  const isDepressed =
                    isPressed && pressedX >= 0 && Math.abs(keyPos - pressedX) <= 0.095;
                  return (
                    <div
                      key={keyIdx}
                      className={`qte-synth-wkey ${isLit ? "is-lit" : ""} ${
                        isDepressed ? "is-depressed" : ""
                      }`}
                    />
                  );
                })}
              </div>
              <div className="qte-synth-blacks" aria-hidden="true">
                {SYNTH_BLACK_KEY_PCTS.map((pct) => {
                  const isDepressed =
                    isPressed && pressedX >= 0 && Math.abs(pct / 100 - pressedX) <= 0.065;
                  return (
                    <span
                      key={pct}
                      className={`qte-synth-bkey ${isDepressed ? "is-depressed" : ""}`}
                      style={{ left: `${pct}%` }}
                    />
                  );
                })}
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
          <div className="qte-floor-shadow qte-synth-floor-shadow" aria-hidden="true" />
        </div>
      );
    }

    if (game.kind === "arcade") {
      return (
        <div className="qte-scene qte-arcade-scene">
          <div className={`qte-arcade-cabinet ${impactClass}`}>
            <div className="qte-arcade-bezel">
              <div className={`qte-track qte-arcade-crt ${isPressed ? "is-flash" : ""}`} ref={trackRef}>
                <div className="qte-arcade-grid" aria-hidden="true" />
                <div className="qte-arcade-scanlines" aria-hidden="true" />
                <div className="qte-arcade-glass" aria-hidden="true" />
                <div className="qte-arcade-axis" aria-hidden="true" />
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
            <div className="qte-arcade-console" aria-hidden="true">
              <div className="qte-arcade-stick">
                <span className="qte-arcade-stick-base" />
                <span className="qte-arcade-stick-ball" />
              </div>
              <div className={`qte-arcade-fire-btn ${isPressed ? "is-depressed" : ""}`} />
            </div>
          </div>
          <div className="qte-floor-shadow qte-arcade-floor-shadow" aria-hidden="true" />
        </div>
      );
    }

    return (
      <div className="qte-scene qte-duel-scene">
        <div className={`qte-duel-table ${impactClass}`}>
          <div className="qte-duel-apron" aria-hidden="true" />
          <div className="qte-duel-wood-sheen" aria-hidden="true" />
          <div className="qte-duel-inlay-frame">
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
                <div className="qte-duel-puck-shadow" />
                <div className={`qte-duel-puck ${isPressed ? "is-depressed" : ""}`} />
              </div>
            </div>
            <div className="qte-duel-ticks" aria-hidden="true">
              {RULER_LABELS.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
          </div>
        </div>
        <div className="qte-floor-shadow qte-duel-floor-shadow" aria-hidden="true" />
      </div>
    );
  };

  return (
    <div className="qte-overlay qte-prop" role="dialog" aria-label={meta.title}>
      {renderFloatingHud()}
      <div
        className={`qte-hit-surface ${doneSummary ? "is-done" : ""}`}
        onPointerDown={handleStagePointerDown}
      >
        {renderCallout()}
        {renderObjectStage()}
        {doneSummary && (
          <div
            className="qte-done-ribbon"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="qte-done-text">{doneSummary}</span>
            <button type="button" className="qte-done-btn" onClick={onClose}>
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
