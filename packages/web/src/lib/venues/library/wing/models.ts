import { airy, stating } from "../../../underneath/solids.ts";
import { allAiry } from "../airy.ts";
import { MOOD_MODELS } from "./moodModels.ts";
import { WING_MODELS } from "./wingModels.ts";

export const MODELS = { ...stating(WING_MODELS, airy("wing_floor", "wing_crown", "wing_upper", "wing_books", "wing_more_books", "wing_lamp")), ...allAiry(MOOD_MODELS) };
