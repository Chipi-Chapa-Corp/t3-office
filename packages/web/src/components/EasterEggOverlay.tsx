import { useEffect, useRef } from "react";
import type { EasterEggBanner } from "../lib/world/easterEggs.ts";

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

export function EasterEggOverlay({
  banner,
  matrixActive,
}: {
  readonly banner: EasterEggBanner | null;
  readonly matrixActive: boolean;
}) {
  return (
    <>
      {matrixActive && <MatrixRainCanvas />}
      {banner && banner.kind === "bonfire" && (
        <div
          key={banner.id}
          style={{
            position: "fixed",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
            zIndex: 25,
            background: "radial-gradient(ellipse at center, rgba(16, 10, 4, 0.42) 0%, rgba(16, 10, 4, 0) 62%)",
          }}
        >
          <div
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize: "clamp(2.2rem, 5vw, 4.2rem)",
              letterSpacing: "0.28em",
              color: "#f8d47c",
              textShadow: "0 0 28px rgba(255, 162, 48, 0.85), 0 4px 18px rgba(0, 0, 0, 0.85)",
              fontWeight: 600,
              paddingLeft: "0.28em",
            }}
          >
            {banner.title}
          </div>
          {banner.subtitle && (
            <div
              style={{
                marginTop: 8,
                fontSize: "0.95rem",
                letterSpacing: "0.14em",
                color: "rgba(255, 232, 185, 0.88)",
                textShadow: "0 2px 10px rgba(0, 0, 0, 0.8)",
              }}
            >
              {banner.subtitle}
            </div>
          )}
        </div>
      )}
      {banner && banner.kind === "wasted" && (
        <div
          key={banner.id}
          style={{
            position: "fixed",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
            zIndex: 25,
          }}
        >
          <div
            style={{
              width: "100%",
              padding: "24px 0",
              background: "linear-gradient(90deg, rgba(10,10,14,0) 0%, rgba(10,10,14,0.72) 22%, rgba(10,10,14,0.72) 78%, rgba(10,10,14,0) 100%)",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontFamily: "Impact, 'Arial Black', sans-serif",
                fontSize: "clamp(2.8rem, 6vw, 5rem)",
                letterSpacing: "0.14em",
                color: "#e64545",
                textShadow: "0 4px 24px rgba(0, 0, 0, 0.9), 0 0 32px rgba(230, 69, 69, 0.55)",
              }}
            >
              {banner.title}
            </div>
            {banner.subtitle && (
              <div style={{ marginTop: 4, fontSize: "0.95rem", color: "rgba(240, 240, 245, 0.85)", letterSpacing: "0.06em" }}>
                {banner.subtitle}
              </div>
            )}
          </div>
        </div>
      )}
      {banner && (banner.kind === "toast" || banner.kind === "cheat") && (
        <div
          key={banner.id}
          style={{
            position: "fixed",
            top: 76,
            left: "50%",
            transform: "translateX(-50%)",
            pointerEvents: "none",
            zIndex: 25,
            padding: "12px 22px",
            borderRadius: 16,
            background: banner.kind === "cheat" ? "rgba(24, 14, 42, 0.82)" : "rgba(18, 20, 26, 0.76)",
            backdropFilter: "blur(14px)",
            boxShadow: banner.kind === "cheat"
              ? "0 12px 40px rgba(168, 85, 247, 0.4), 0 4px 16px rgba(0, 0, 0, 0.45)"
              : "0 12px 36px rgba(0, 0, 0, 0.36)",
            textAlign: "center",
            maxWidth: "min(92vw, 520px)",
          }}
        >
          <div
            style={{
              fontSize: banner.kind === "cheat" ? "1.12rem" : "0.98rem",
              fontWeight: 700,
              letterSpacing: banner.kind === "cheat" ? "0.16em" : "0.04em",
              color: banner.kind === "cheat" ? "#facc15" : "#f8fafc",
            }}
          >
            {banner.title}
          </div>
          {banner.subtitle && (
            <div style={{ marginTop: 3, fontSize: "0.86rem", color: "rgba(226, 232, 240, 0.86)" }}>
              {banner.subtitle}
            </div>
          )}
        </div>
      )}
    </>
  );
}
