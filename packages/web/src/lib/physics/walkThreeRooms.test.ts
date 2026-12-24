import { createMap } from "./testing/officeMap.ts";
import { testWalk } from "./testing/testWalk.ts";

testWalk("three rooms", { ...createMap(3, 3), quarters: [] });
