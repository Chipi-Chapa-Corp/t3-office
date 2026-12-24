import { Package } from "../venues/venuePackage.ts";
import type { Elsewhere } from "./elsewhere.ts";

const PLACES = import.meta.glob<{ readonly default: Elsewhere }>(["../underneath/*/place.ts", "../venues/*/*/place.ts"]);
const PACKS = import.meta.glob<string>(["../underneath/*/models.ts", "../venues/*/*/models.ts"], { query: "?pack", import: "default", eager: true });

const folderOf = (file: string): string => file.slice(0, file.lastIndexOf("/"));
const FOLDERS = new Map(Object.keys(PLACES).map((file) => [folderOf(file).split("/").at(-1)!, folderOf(file)]));

export function orderPlace(name: string): Package<Elsewhere> {
  const folder = FOLDERS.get(name)!;
  return new Package(PLACES[`${folder}/place.ts`]!, PACKS[`${folder}/models.ts`]!);
}
