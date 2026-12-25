export const TOMB = { width: 0.98, length: 1.9, height: 0.52, wall: 0.11, fromStone: 1.22 } as const;
export const LID = { width: 1.08, length: 2, height: 0.12, slide: 0.94 } as const;
export const LETTER_GAP = 0.22;
export const letterModel = (letter: string): string => `engraved_${letter}`;
