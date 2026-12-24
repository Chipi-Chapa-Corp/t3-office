const TICKS = 60;

export function waitAwake(ms: number): AbortSignal {
  const controller = new AbortController();
  let left = TICKS;
  const timer = setInterval(() => {
    left -= 1;
    if (left > 0) return;
    clearInterval(timer);
    controller.abort(new DOMException("No answer in time", "TimeoutError"));
  }, ms / TICKS);
  return controller.signal;
}
