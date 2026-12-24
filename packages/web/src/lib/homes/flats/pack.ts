import type { Recipes } from "../../venues/venue.ts";
import type { Answer } from "../../world/register.ts";
import { HOME_PROPS } from "../props/common.ts";
import { HOME_ANSWERS } from "./answers.ts";

export function sharedModels(...names: readonly string[]): { readonly models: Recipes; readonly answers: Readonly<Record<string, Answer>> } {
  const only = <T>(all: Readonly<Record<string, T>>) => Object.fromEntries(names.map((name) => [name, all[name]!]));
  return { models: only(HOME_PROPS), answers: only(HOME_ANSWERS) };
}
