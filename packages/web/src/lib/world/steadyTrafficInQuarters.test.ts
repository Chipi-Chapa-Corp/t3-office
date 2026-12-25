import { QuarterNameSchema } from "@t3-office/protocol";
import { testSteadyTraffic } from "./testing/steadyTraffic.ts";

testSteadyTraffic("with every quarter open", QuarterNameSchema.options, 0.03);
