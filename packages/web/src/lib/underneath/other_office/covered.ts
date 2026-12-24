import { FurnitureKindSchema, MODEL_SOLIDS, type SolidModel, type SolidShape } from "@t3-office/protocol";

export const HEM = 0.16;
const SHEET = "sheet_";

export const MODELS_UNDER = ["desk", "ergo-chair", ...FurnitureKindSchema.options.map((kind) => `furniture/${kind}` as const)] satisfies readonly SolidModel[];
export type Covered = (typeof MODELS_UNDER)[number];

export const sheetOver = (model: Covered): string => SHEET + model.replace("furniture/", "").replace("-", "_");
export const SHEET_SOLIDS: Readonly<Record<string, readonly SolidShape[]>> = Object.fromEntries(MODELS_UNDER.map((model) => [sheetOver(model), MODEL_SOLIDS[model].map((shape: SolidShape) => ({ ...shape, round: shape.round + HEM }))]));
