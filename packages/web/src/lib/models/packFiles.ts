import type { SheetName } from "../world/patterns/sheet.ts";
import type { PackName } from "./modelKeys.ts";

type PackedFile = PackName | SheetName | "textures" | "cat";

declare const __PACK_FILES__: Readonly<Record<PackedFile, string>>;

export function packFile(name: PackedFile): string {
  return __PACK_FILES__[name];
}
