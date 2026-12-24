import { useEffect, useState } from "react";
import type { ArtstyleExperiment } from "./OfficeScene3D.tsx";

const STORAGE_KEY = "t3-office:experimental-artstyle";

export interface ArtstyleChoice {
  readonly isChosen: boolean;
  readonly isPending: boolean;
  readonly experiment: ArtstyleExperiment | null;
  choose(isChosen: boolean): void;
}

export function useArtstyleExperiment(): ArtstyleChoice {
  const [isChosen, setIsChosen] = useState(() => localStorage.getItem(STORAGE_KEY) === "1");
  const [loaded, setLoaded] = useState<ArtstyleExperiment | null>(null);
  useEffect(() => {
    if (isChosen) void import("../lib/world/experiment.ts").then(setLoaded);
  }, [isChosen]);
  return {
    isChosen,
    isPending: isChosen && loaded === null,
    experiment: isChosen ? loaded : null,
    choose(next) {
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      setIsChosen(next);
    },
  };
}

export function ArtstyleSwitch({ choice }: { readonly choice: ArtstyleChoice }) {
  return (
    <label
      className="artstyle-switch"
      style={{
        position: "absolute",
        right: "var(--edge)",
        zIndex: 11,
        display: "inline-flex",
        alignItems: "center",
        gap: "0.5rem",
        padding: "0.5rem 0.875rem",
        borderRadius: "999px",
        background: "var(--glass)",
        color: "var(--text-muted)",
        fontSize: "0.8125rem",
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      <input
        type="checkbox"
        checked={choice.isChosen}
        onChange={({ target }) => {
          target.blur();
          choice.choose(target.checked);
        }}
      />
      Experimental artstyle WIP
    </label>
  );
}
