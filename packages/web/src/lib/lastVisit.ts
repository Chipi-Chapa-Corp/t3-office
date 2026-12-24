import { OfficeLayoutSchema, PlacedFurnitureSchema, type OfficeLayout, type PlacedFurniture } from "@t3-office/protocol";
import { layoutShapeKey } from "./layoutKeys.ts";

const STORAGE_KEY = "t3-office:last-visit";
const FurnitureSchema = PlacedFurnitureSchema.array();

export interface OfficeVisit {
  readonly layout: OfficeLayout;
  readonly layoutKey: string;
  readonly furniture: PlacedFurniture[];
}

export function rememberVisit({ layout, furniture }: OfficeVisit): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ layout, furniture }));
}

export function recallVisit(): OfficeVisit | null {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, unknown>;
  const layout = OfficeLayoutSchema.safeParse(saved.layout);
  const furniture = FurnitureSchema.safeParse(saved.furniture);
  if (!layout.success || !furniture.success) return null;
  return { layout: layout.data, layoutKey: layoutShapeKey(layout.data), furniture: furniture.data };
}
