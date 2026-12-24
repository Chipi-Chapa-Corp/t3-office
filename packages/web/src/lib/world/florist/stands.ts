import { standAt } from "../../things/uses.ts";
import type { Placement } from "../plan.ts";
import type { Bucket } from "./buckets.ts";

type Stand = readonly (readonly (Bucket | "wet_ring" | null)[])[];

const [STEP_UP, STEP_BACK, FIRST_STEP, BETWEEN] = [[0.26, 0.6, 0.98], 0.17, 0.2, 0.31] as const;

const STANDS: readonly Stand[] = [
  [["bucket_ranunculus", "bucket_daisies", "bucket_dark_tulips", "bucket_buttons"], ["bucket_pale_roses", "bucket_yellow_tulips", "bucket_asters", "bucket_red_roses"], ["bucket_larkspur", "bucket_gypsophila", "bucket_white_larkspur", "bucket_eucalyptus"]],
  [["bucket_red_roses", "bucket_red_roses", "bucket_pale_roses", "bucket_ranunculus"], ["bucket_dark_tulips", "bucket_buttons", "bucket_daisies", "bucket_yellow_tulips"], ["bucket_eucalyptus", "bucket_white_larkspur", "bucket_larkspur", "bucket_larkspur"]],
  [["bucket_asters", null, "wet_ring", null], ["bucket_yellow_tulips", "bucket_yellow_tulips", null, "bucket_pale_roses"], ["bucket_gypsophila", "bucket_eucalyptus", null, "bucket_white_larkspur"]],
  [["bucket_yellow_tulips", "bucket_buttons", "bucket_ranunculus", "bucket_daisies"], ["bucket_daisies", "bucket_asters", "bucket_ranunculus", "bucket_dark_tulips"], ["bucket_white_larkspur", "bucket_larkspur", "bucket_eucalyptus", "bucket_gypsophila"]],
  [["bucket_buttons", "bucket_pale_roses", "bucket_daisies", "bucket_asters"], ["bucket_ranunculus", "bucket_dark_tulips", "bucket_red_roses", "bucket_buttons"], ["bucket_eucalyptus", "bucket_gypsophila", "bucket_larkspur", null]],
];

export const ON_THE_STEPS: ReadonlySet<string> = new Set(STANDS.flat(2).flatMap((asset) => asset ?? []));

export function bucketsOn(stand: Placement, nth: number): Placement[] {
  if (stand.asset !== "flower_steps") return [];
  return STANDS[nth % STANDS.length]!.flatMap((row, level) =>
    row.flatMap((asset, i) => (asset ? [{ ...standAt(stand, [(i - 1.5) * BETWEEN, STEP_UP[level]!, FIRST_STEP - level * STEP_BACK]), asset, scale: 1 }] : [])),
  );
}
