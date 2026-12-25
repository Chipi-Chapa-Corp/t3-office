import { createMap } from "./testing/officeMap.ts";
import { testWalk } from "./testing/testWalk.ts";

testWalk({ "a new office": { ...createMap(0, 0), quarters: [] }, "eight rooms": { ...createMap(8, 7), quarters: [] } });
