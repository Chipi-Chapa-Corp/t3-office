import { expect, it } from "vitest";
import { resolveMediaSrc } from "./ChatMarkdown.tsx";

it.each([
  ["file:///tmp/my%20shot.png", "/tmp/my shot.png"],
  ["file:///tmp/100%.png", "/tmp/100%.png"],
])("asks the host for the file behind %s", (link, mediaPath) => {
  const { searchParams } = new URL(resolveMediaSrc(link, "host", "thread"), "http://office.local");
  expect(searchParams.get("mediaPath")).toBe(mediaPath);
});
