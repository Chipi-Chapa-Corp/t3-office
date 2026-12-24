const PROBE_MS = 1_000;

function canDraw(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")!.loseContext();
  return gl !== null;
}

export function watchGraphics(canvas: HTMLCanvasElement, onLost: () => void, onReturned: () => void): () => void {
  let probe = 0;
  const waitForReturn = () => {
    onLost();
    probe = window.setInterval(() => {
      if (!canDraw()) return;
      window.clearInterval(probe);
      onReturned();
    }, PROBE_MS);
  };
  canvas.addEventListener("webglcontextlost", waitForReturn, { once: true });
  return () => {
    canvas.removeEventListener("webglcontextlost", waitForReturn);
    window.clearInterval(probe);
  };
}
