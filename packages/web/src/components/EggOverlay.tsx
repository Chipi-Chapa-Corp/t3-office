import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { Banner, BannerKind, Hud } from "../lib/eggs/egg.ts";
import { pressKey } from "./ThingHintLabel.tsx";

const MATRIX_GLYPHS = "01アイウエオカキクケコサシスセソタチツテトT3";

function MatrixRainCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const fontSize = 18;
    let drops = Array.from({ length: Math.ceil(canvas.width / fontSize) }, () => Math.random() * -40);
    let raf = 0;
    let last = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 45) return;
      last = now;
      const cols = Math.ceil(canvas.width / fontSize);
      if (drops.length !== cols) drops = Array.from({ length: cols }, () => Math.random() * -30);
      ctx.fillStyle = "rgba(0, 12, 4, 0.16)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = `700 ${fontSize}px monospace`;
      for (let i = 0; i < drops.length; i += 1) {
        const y = drops[i]! * fontSize;
        const ch = MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)]!;
        ctx.fillStyle = Math.random() > 0.9 ? "#dcffe8" : "#30ff72";
        ctx.fillText(ch, i * fontSize, y);
        drops[i] = y > canvas.height && Math.random() > 0.96 ? 0 : drops[i]! + 1;
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: 18,
        opacity: 0.34,
        mixBlendMode: "screen",
      }}
    />
  );
}

const CARD: CSSProperties = { background: "var(--glass)", backdropFilter: "blur(0.875rem)", color: "var(--text)", borderRadius: "1.125rem", boxShadow: "0 0.75rem 2.25rem rgba(0, 0, 0, 0.36)" };
const WHOLE: CSSProperties = { position: "fixed", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: "none", zIndex: 25, textAlign: "center" };

const CENTRED: Readonly<Record<Extract<BannerKind, "bonfire" | "wasted">, { readonly band: CSSProperties; readonly title: CSSProperties; readonly subtitle: CSSProperties }>> = {
  bonfire: {
    band: { width: "100%", padding: "4rem 0", background: "radial-gradient(ellipse at center, rgba(16, 10, 4, 0.5) 0%, rgba(16, 10, 4, 0) 62%)" },
    title: { fontFamily: "Georgia, 'Times New Roman', serif", fontSize: "clamp(2.2rem, 5vw, 4.2rem)", letterSpacing: "0.28em", paddingLeft: "0.28em", fontWeight: 600, color: "#f8d47c", textShadow: "0 0 1.75rem rgba(255, 162, 48, 0.85), 0 0.25rem 1.125rem rgba(0, 0, 0, 0.85)" },
    subtitle: { letterSpacing: "0.14em", color: "rgba(255, 232, 185, 0.88)" },
  },
  wasted: {
    band: { width: "100%", padding: "1.5rem 0", background: "linear-gradient(90deg, rgba(10, 10, 14, 0) 0%, rgba(10, 10, 14, 0.72) 22%, rgba(10, 10, 14, 0.72) 78%, rgba(10, 10, 14, 0) 100%)" },
    title: { fontFamily: "Impact, 'Arial Black', sans-serif", fontSize: "clamp(2.8rem, 6vw, 5rem)", letterSpacing: "0.14em", color: "#e64545", textShadow: "0 0.25rem 1.5rem rgba(0, 0, 0, 0.9), 0 0 2rem rgba(230, 69, 69, 0.55)" },
    subtitle: { letterSpacing: "0.06em", color: "rgba(240, 240, 245, 0.85)" },
  },
};

function BannerView({ kind, title, subtitle }: Banner) {
  if (kind === "bonfire" || kind === "wasted") {
    const look = CENTRED[kind];
    return (
      <div style={WHOLE}>
        <div style={look.band}>
          <div style={look.title}>{title}</div>
          <div style={{ marginTop: "0.5rem", fontSize: "0.95rem", textShadow: "0 0.125rem 0.625rem rgba(0, 0, 0, 0.8)", ...look.subtitle }}>{subtitle}</div>
        </div>
      </div>
    );
  }
  const isCheat = kind === "cheat";
  return (
    <div style={{ ...CARD, position: "fixed", top: "4.75rem", left: "50%", transform: "translateX(-50%)", pointerEvents: "none", zIndex: 25, padding: "0.75rem 1.375rem", textAlign: "center", maxWidth: "min(92vw, 32.5rem)" }}>
      <div style={{ fontSize: isCheat ? "1.125rem" : "1rem", fontWeight: 800, letterSpacing: isCheat ? "0.16em" : "0.04em", color: isCheat ? "#facc15" : undefined }}>{title}</div>
      <div style={{ marginTop: "0.1875rem", fontSize: "0.875rem", opacity: 0.86 }}>{subtitle}</div>
    </div>
  );
}

function Chart({ prices }: { readonly prices: readonly number[] }) {
  const [least, most] = [Math.min(...prices), Math.max(...prices)];
  const points = prices.map((price, i) => `${(i / (prices.length - 1)) * 100},${38 - ((price - least) / (most - least)) * 34}`).join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" style={{ width: "100%", height: "4.5rem", display: "block" }}>
      <polyline points={points} fill="none" stroke={prices.at(-1)! >= prices[0]! ? "#2fd668" : "#e2574c"} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Lane({ beats }: { readonly beats: readonly number[] }) {
  return (
    <div style={{ position: "relative", height: "2.25rem", borderRadius: "999px", background: "rgba(255, 255, 255, 0.08)", overflow: "hidden" }}>
      <div style={{ position: "absolute", left: "1rem", top: "50%", width: "1.75rem", height: "1.75rem", transform: "translate(-50%, -50%)", borderRadius: "50%", background: "rgba(255, 255, 255, 0.28)" }} />
      {beats.map((away, i) => (
        <div key={i} style={{ position: "absolute", left: `calc(1rem + ${away} * (100% - 2rem))`, top: "50%", width: "1rem", height: "1rem", transform: "translate(-50%, -50%)", borderRadius: "50%", background: "#facc15" }} />
      ))}
    </div>
  );
}

function HudView({ read }: { readonly read: () => Hud | null }) {
  const [hud, setHud] = useState(read);
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      setHud(latest.current());
      frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!hud) return null;
  const { title, lines = [], bars = [], beats, chart } = hud;
  return (
    <div style={{ ...CARD, position: "fixed", bottom: "7.5rem", left: "50%", transform: "translateX(-50%)", zIndex: 24, display: "grid", gap: "0.625rem", width: "min(92vw, 25rem)", boxSizing: "border-box", padding: "0.9375rem 1.25rem 1.0625rem", pointerEvents: "none" }}>
      <div style={{ fontSize: "1.0625rem", fontWeight: 800 }}>{title}</div>
      {chart && <Chart prices={chart} />}
      {beats && <Lane beats={beats} />}
      {lines.map(({ key, text, isDone = false }) => (
        <div key={text} onPointerDown={key ? () => pressKey(key) : undefined} style={{ display: "flex", alignItems: "center", gap: "0.625rem", fontSize: "0.9375rem", opacity: isDone ? 0.55 : 0.94, textDecoration: isDone ? "line-through" : undefined, pointerEvents: key ? "auto" : "none", cursor: key ? "pointer" : undefined }}>
          {key && <kbd style={{ display: "grid", placeItems: "center", flexShrink: 0, minWidth: "1.5rem", height: "1.5rem", padding: "0 0.375rem", boxSizing: "border-box", borderRadius: "0.5rem", background: "var(--text)", color: "rgb(15 16 20)", font: "inherit", fontSize: "0.8125rem", fontWeight: 800 }}>{key}</kbd>}
          <span>{text}</span>
        </div>
      ))}
      {bars.map(({ label, share, color }) => (
        <div key={color} style={{ display: "grid", gap: "0.3125rem" }}>
          <span style={{ fontSize: "0.875rem", opacity: 0.8 }}>{label}</span>
          <div style={{ height: "0.5rem", borderRadius: "999px", background: "rgba(255, 255, 255, 0.12)", overflow: "hidden" }}>
            <div style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%`, height: "100%", borderRadius: "999px", background: color }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EggOverlay({ banner, isInMatrix, readHud }: { readonly banner: Banner | null; readonly isInMatrix: boolean; readonly readHud: (() => Hud | null) | null }) {
  return (
    <>
      {isInMatrix && <MatrixRainCanvas />}
      {banner && <BannerView key={banner.id} {...banner} />}
      {readHud && <HudView read={readHud} />}
    </>
  );
}
