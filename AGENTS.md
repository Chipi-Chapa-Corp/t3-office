# T3 Office Guidelines

## UI & Visual Craft
- **No AI-slop UI**: Do not introduce tiny unreadable text, acid/neon single-color borders, gaudy highlight boxes, or foreign popups that clash with T3 Office's native interface.
- Every new popup, popover, HUD element, and panel must match the existing T3 Office design system:
  - Calm dark frosted glass (`rgba(12, 13, 17, 0.76)`, `backdrop-filter: blur(28px) saturate(150%)`) with subtle neutral borders (`rgba(255, 255, 255, 0.12)`).
  - Readable typography (`14px`–`16px` primary labels, clean hierarchy, no cramped micro-hints or redundant keybind sub-text clutter).
  - Calm neutral hover and active states (`rgba(255, 255, 255, 0.08–0.14)` fill, `rgba(255, 255, 255, 0.24)` active border) instead of flashy colored borders or rainbow chips.
- Prefer visual verification of 3D geometry, animations, and popups before shipping.
