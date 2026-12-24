const listeners = new Set<() => void>();
let progress = 0;

export function getFirstFrameProgress(): number {
  return progress;
}

export function onFirstFrameProgress(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportFirstFrame(ready: number, needed: number): void {
  const share = ready / needed;
  if (share <= progress) return;
  progress = share;
  for (const listener of listeners) listener();
}
