import { createMap } from "./testing/officeMap.ts";
import { testWalk } from "./testing/testWalk.ts";

testWalk({ "The Mile": { ...createMap(0, 0), quarters: ["the-mile"] } });
