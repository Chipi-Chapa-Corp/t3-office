import { createMap } from "./testing/officeMap.ts";
import { testWalk } from "./testing/testWalk.ts";

testWalk("eight rooms", { ...createMap(8, 7), quarters: [] });
