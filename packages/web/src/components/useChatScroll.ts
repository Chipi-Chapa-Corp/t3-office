import { useLayoutEffect, useRef, type UIEvent } from "react";

export function useChatScroll(zoneId: string | undefined, messageCount: number, activity: string | number) {
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useLayoutEffect(() => {
    const stream = ref.current;
    if (!stream) return;
    pinned.current = true;
    stream.style.overflowAnchor = "none";
    const observer = new ResizeObserver(() => {
      if (pinned.current) stream.scrollTop = stream.scrollHeight;
    });
    observer.observe(stream);
    return () => observer.disconnect();
  }, [zoneId]);

  useLayoutEffect(() => {
    const stream = ref.current;
    if (stream && pinned.current) stream.scrollTop = stream.scrollHeight;
  }, [zoneId, messageCount, activity]);

  function onScroll({ currentTarget }: UIEvent<HTMLDivElement>) {
    pinned.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 88;
    currentTarget.style.overflowAnchor = pinned.current ? "none" : "auto";
  }

  return { ref, onScroll };
}
