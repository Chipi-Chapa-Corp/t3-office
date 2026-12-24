import { packSheet } from "../src/lib/world/patterns/patternPack.ts";
import { paintPatterns } from "../src/lib/world/patterns/patterns.ts";
import { packOf, SHEET_NAMES, SHEETS, TEXTURE_PACK, TEXTURES } from "../src/lib/world/patterns/sheet.ts";
import { paintTextures } from "../src/lib/world/patterns/textures.ts";

export function bakePatterns(): readonly (readonly [fileName: string, pack: Uint8Array])[] {
  const painted = paintPatterns();
  return [...SHEET_NAMES.map((name) => [packOf(name), packSheet(SHEETS[name], painted[name])] as const), [TEXTURE_PACK, packSheet(TEXTURES, paintTextures())]];
}
