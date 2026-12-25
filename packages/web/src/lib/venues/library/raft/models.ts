import { airy, stating } from "../../../underneath/solids.ts";
import { allAiry } from "../airy.ts";
import { RAFT_MODELS } from "./raftModels.ts";
import { RIVER_MODELS } from "./riverModels.ts";

export const MODELS = { ...stating(RAFT_MODELS, airy("raft_logs", "raft_oar", "raft_rod", "raft_float", "raft_fish", "raft_boot", "raft_bottle")), ...allAiry(RIVER_MODELS) };
