import { memo, useMemo, useState, type CSSProperties } from "react";
import { Check, Trash2 } from "lucide-react";
import type { FurnitureKind } from "@t3-office/protocol";
import {
  FURNITURE_CATALOG,
  FURNITURE_THUMB_ATLAS_COLS,
  FURNITURE_THUMB_ATLAS_ROWS,
  getFurnitureThumbAtlasUrl,
  getFurnitureThumbPosition,
  type FurnitureCategory,
} from "../lib/furniture3d.ts";

type BuildCategoryFilter = "all" | FurnitureCategory;

const BUILD_CATEGORIES: readonly { readonly id: BuildCategoryFilter; readonly label: string }[] = [
  { id: "all", label: "All" },
  { id: "seat", label: "Seat" },
  { id: "light", label: "Light" },
  { id: "play", label: "Play" },
  { id: "studio", label: "Studio" },
];

const THUMB_POSITIONS: ReadonlyMap<FurnitureKind, string> = new Map(
  FURNITURE_CATALOG.map((item) => {
    const pos = getFurnitureThumbPosition(item.kind);
    return [item.kind, `${pos.xPct}% ${pos.yPct}%`];
  }),
);

export interface BuildDockProps {
  readonly buildTool: FurnitureKind | "delete";
  readonly onSelectTool: (tool: FurnitureKind | "delete") => void;
  readonly onToggleDelete: () => void;
  readonly onDone: () => void;
}

export const BuildDock = memo(function BuildDock({
  buildTool,
  onSelectTool,
  onToggleDelete,
  onDone,
}: BuildDockProps) {
  const [buildCategory, setBuildCategory] = useState<BuildCategoryFilter>("all");

  const filteredFurniture = useMemo(() => {
    if (buildCategory === "all") return FURNITURE_CATALOG;
    return FURNITURE_CATALOG.filter((item) => item.category === buildCategory);
  }, [buildCategory]);

  const atlasStyle = useMemo(
    () =>
      ({
        "--thumb-atlas": `url("${getFurnitureThumbAtlasUrl()}")`,
        "--thumb-atlas-size": `${FURNITURE_THUMB_ATLAS_COLS * 100}% ${FURNITURE_THUMB_ATLAS_ROWS * 100}%`,
      }) as CSSProperties,
    [],
  );

  return (
    <div className="build-dock">
      <div className="build-dock-header">
        <div className="build-cats">
          {BUILD_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`build-cat-tab ${buildCategory === cat.id ? "is-active" : ""}`}
              aria-pressed={buildCategory === cat.id}
              onClick={() => setBuildCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="build-dock-actions">
          <span className="build-shortcut-hint">Scroll rotate · RMB remove</span>
          <button
            type="button"
            className={`build-delete-btn ${buildTool === "delete" ? "is-active" : ""}`}
            onClick={onToggleDelete}
            title="Click furniture to remove"
          >
            <Trash2 size={17} />
            <span>Delete</span>
          </button>
          <button type="button" className="build-done-btn" onClick={onDone}>
            <Check size={18} />
            <span>Done</span>
          </button>
        </div>
      </div>

      <div className="build-items" style={atlasStyle}>
        {filteredFurniture.map((item) => (
          <button
            key={item.kind}
            type="button"
            className={`build-card ${buildTool === item.kind ? "is-active" : ""}`}
            aria-pressed={buildTool === item.kind}
            onClick={() => onSelectTool(item.kind)}
          >
            <span className="build-thumb-wrap">
              <span
                className="build-thumb"
                aria-hidden="true"
                style={{ backgroundPosition: THUMB_POSITIONS.get(item.kind) }}
              />
            </span>
            <span className="build-card-label">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
});
