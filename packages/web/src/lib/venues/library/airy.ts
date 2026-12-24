import { airy, stating } from "../../underneath/solids.ts";
import type { Recipes } from "../venue.ts";

export const allAiry = <Models extends Recipes>(models: Models): Models => stating(models, airy(...Object.keys(models)) as Parameters<typeof stating<Models>>[1]);
