import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Trophy, Users, X } from "lucide-react";
import type { FurnitureKind } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../lib/soundEngine.ts";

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
  const [feedbackTone, setFeedbackTone] = useState<"idle" | "perfect" | "good" | "miss">("idle");
  const [doneSummary, setDoneSummary] = useState<string | null>(null);

  const [zoneStart, setZoneStart] = useState(0.36);
  const [zoneWidth, setZoneWidth] = useState(0.26);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef(0.08);
  const dirRef = useRef(1);
  const levelRef = useRef(1);
  const zoneStartRef = useRef(0.36);
  const zoneWidthRef = useRef(0.26);
  const finishedRef = useRef(false);
  const stateRef = useRef({
    playerScore: 0,
    rivalScore: 0,
    streak: 0,
    bestStreak: 0,
    lives: meta.isMatch ? 5 : 3,
  });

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
        if (cursorRef.current) {
          cursorRef.current.style.left = `${(posRef.current * 100).toFixed(2)}%`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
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
    const p = posRef.current;
    const z0 = zoneStartRef.current;
    const zw = zoneWidthRef.current;
    const center = z0 + zw / 2;
    const hit = p >= z0 && p <= z0 + zw;
    const perfect = Math.abs(p - center) <= zw * 0.24;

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
  }, [conclude, game.kind, game.playerName, meta.isMatch, meta.targetScore, meta.title, randomizeZone, rivalLabel, soundEngine]);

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

  return (
    <div className="qte-overlay" role="dialog" aria-label={meta.title}>
      <div className="qte-header">
        <div className="qte-title-group">
          <div className="qte-title-row">
            <span className="qte-title">{meta.title}</span>
            <span className="qte-speed-chip">LVL {level} · {speedLabel}</span>
          </div>
          <div className="qte-subtitle">{meta.subtitle}</div>
        </div>
        <button type="button" className="qte-close" onClick={onClose} aria-label="Close game">
          <X size={15} />
        </button>
      </div>

      <div className="qte-scoreboard">
        <div className="qte-player-pill">
          <span className="qte-player-name">{game.playerName}</span>
          <span className="qte-player-score">{playerScore}</span>
        </div>
        {meta.isMatch ? (
          <>
            <span className="qte-vs">vs</span>
            <div className="qte-player-pill is-rival">
              {hasRealPlayers ? <Users size={13} /> : <Bot size={13} />}
              <span className="qte-player-name">{rivalLabel}</span>
              <span className="qte-player-score">{rivalScore}</span>
            </div>
          </>
        ) : (
          <div className="qte-stats-row">
            <span className="qte-stat">Streak {streak}x</span>
            <span className="qte-stat">Best {bestStreak}x</span>
            <span className="qte-stat">Tries {lives}</span>
          </div>
        )}
      </div>

      <div className="qte-track">
        <div
          className="qte-zone"
          style={{ left: `${zoneStart * 100}%`, width: `${zoneWidth * 100}%` }}
        >
          <div className="qte-bullseye" />
        </div>
        <div className="qte-cursor" ref={cursorRef} />
      </div>

      <div className={`qte-feedback is-${feedbackTone}`}>
        {doneSummary ? (
          <span className="qte-done-line">
            <Trophy size={14} /> {doneSummary}
          </span>
        ) : (
          feedback
        )}
      </div>

      <div className="qte-actions">
        {doneSummary ? (
          <button type="button" className="qte-strike-btn" onClick={onClose}>
            Done (Space / Esc)
          </button>
        ) : (
          <button type="button" className="qte-strike-btn" onClick={handleTrigger}>
            {meta.actionLabel} <span className="qte-kbd">Space</span>
          </button>
        )}
      </div>
    </div>
  );
}
