import { airy, type Carvings, stating } from "../../underneath/solids.ts";

export const allAiry = <Models extends Carvings>(models: Models): Models => stating(models, airy(...Object.keys(models)) as Parameters<typeof stating<Models>>[1]);
