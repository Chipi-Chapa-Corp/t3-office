import { packSheet } from "../src/lib/world/patterns/patternPack.ts";
import { paintPatterns } from "../src/lib/world/patterns/patterns.ts";
import { SHEET_NAMES, SHEETS, type SheetName, TEXTURES } from "../src/lib/world/patterns/sheet.ts";
import { paintTextures } from "../src/lib/world/patterns/textures.ts";

export function bakePatterns(): readonly (readonly [SheetName | "textures", Uint8Array])[] {
  const painted = paintPatterns();
  return [...SHEET_NAMES.map((name) => [name, packSheet(SHEETS[name], painted[name])] as const), ["textures", packSheet(TEXTURES, paintTextures())]];
}
